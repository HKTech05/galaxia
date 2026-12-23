import { Router } from "express";
import Razorpay from "razorpay";
import crypto from "crypto";
import prisma from "../lib/prisma";
import { sendDDBookingConfirmation as sendDDEmail, sendOwnerBookingNotification } from "../lib/emailService";
import { encrypt } from "../lib/encryption";
import { generateDDBookingPDF } from "../lib/pdfService";
import { sendDDBookingConfirmation as sendDDWhatsApp } from "../lib/whatsappService";
import { extractStayTypeMeta, validateOneDayStayEligibility } from "../lib/stayDisplayHelpers";
import { fulfillPendingStayOrder } from "../lib/stayBookingService";

const router = Router();

// ── Two Razorpay accounts: Staycation (default) and Digital Diaries ──
const razorpayStay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

const razorpayDD = new Razorpay({
    key_id: process.env.DD_RAZORPAY_KEY_ID!,
    key_secret: process.env.DD_RAZORPAY_KEY_SECRET!,
});

// Helper: select correct Razorpay instance + secret based on type
function getRazorpay(type?: string) {
    if (type === "dd") {
        return {
            instance: razorpayDD,
            secret: process.env.DD_RAZORPAY_KEY_SECRET!,
            keyId: process.env.DD_RAZORPAY_KEY_ID!,
        };
    }
    // Default: Staycation
    return {
        instance: razorpayStay,
        secret: process.env.RAZORPAY_KEY_SECRET!,
        keyId: process.env.RAZORPAY_KEY_ID!,
    };
}

// POST /api/payments/create-order
// Creates a Razorpay order for the given amount (in INR)
router.post("/create-order", async (req, res) => {
    try {
        const { amount, currency = "INR", receipt, notes, type, bookingPayload } = req.body;

        if (!amount || amount <= 0) {
            return res.status(400).json({ error: "Valid amount is required" });
        }

        if (type === "stay" && bookingPayload) {
            const isOneDayOrder =
                bookingPayload.stayType === "one_day" ||
                extractStayTypeMeta(bookingPayload.addons) !== null ||
                (Array.isArray(bookingPayload.items) &&
                    bookingPayload.items.some(
                        (it: any) => it?.stayType === "one_day" || extractStayTypeMeta(it?.addons) !== null
                    ));

            if (isOneDayOrder) {
                if (bookingPayload.isMulti && Array.isArray(bookingPayload.items)) {
                    for (const item of bookingPayload.items) {
                        let propId = item?.propertyId
                            ? parseInt(item.propertyId)
                            : bookingPayload.propertyId
                              ? parseInt(bookingPayload.propertyId)
                              : NaN;

                        if (isNaN(propId)) {
                            const propSlug = String(
                                item?.propertySlug || item?.property || bookingPayload.propertySlug || "ambrose"
                            );
                            const propRow = await prisma.property.findFirst({
                                where: { slug: propSlug },
                                select: { id: true },
                            });
                            if (propRow) propId = propRow.id;
                        }

                        if (isNaN(propId)) {
                            return res.status(400).json({ error: "Invalid property for 1-Day Stay." });
                        }

                        let subId: number | null = item?.subPropertyId ? parseInt(item.subPropertyId) : null;
                        if (subId !== null && isNaN(subId)) subId = null;

                        if (!subId && item?.villaId) {
                            const subRow = await prisma.subProperty.findFirst({
                                where: { propertyId: propId, slug: String(item.villaId) },
                                select: { id: true },
                            });
                            if (subRow) subId = subRow.id;
                        }

                        const itemEligibility = await validateOneDayStayEligibility(
                            prisma,
                            propId,
                            subId,
                            item?.checkInDate || bookingPayload.checkInDate
                        );
                        if (!itemEligibility.valid) {
                            return res.status(400).json({ error: itemEligibility.error });
                        }
                    }
                } else {
                    let propId = bookingPayload.propertyId ? parseInt(bookingPayload.propertyId) : NaN;
                    if (isNaN(propId) && (bookingPayload.propertySlug || bookingPayload.property)) {
                        const propSlug = String(bookingPayload.propertySlug || bookingPayload.property);
                        const propRow = await prisma.property.findFirst({
                            where: { slug: propSlug },
                            select: { id: true },
                        });
                        if (propRow) propId = propRow.id;
                    }

                    if (isNaN(propId)) {
                        return res.status(400).json({ error: "Invalid property for 1-Day Stay." });
                    }

                    let subId: number | null = bookingPayload.subPropertyId
                        ? parseInt(bookingPayload.subPropertyId)
                        : null;
                    if (subId !== null && isNaN(subId)) subId = null;

                    if (!subId && bookingPayload.villaId) {
                        const subRow = await prisma.subProperty.findFirst({
                            where: { propertyId: propId, slug: String(bookingPayload.villaId) },
                            select: { id: true },
                        });
                        if (subRow) subId = subRow.id;
                    }

                    const eligibility = await validateOneDayStayEligibility(
                        prisma,
                        propId,
                        subId,
                        bookingPayload.checkInDate
                    );
                    if (!eligibility.valid) {
                        return res.status(400).json({ error: eligibility.error });
                    }
                }
            }
        }

        const { instance, keyId } = getRazorpay(type);

        const options = {
            amount: Math.round(amount * 100), // Razorpay expects paise
            currency,
            receipt: receipt || `rcpt_${Date.now()}`,
            notes: notes || {},
        };

        const order = await instance.orders.create(options);

        // Store booking intent so webhook can create booking if frontend fails
        if ((type === "dd" || type === "stay") && bookingPayload) {
            try {
                await prisma.pendingDdPayment.create({
                    data: {
                        razorpayOrderId: order.id,
                        amount: Math.round(amount * 100),
                        bookingPayload,
                        customerName: bookingPayload.customerName || "",
                        customerPhone: bookingPayload.customerPhone || "",
                        customerEmail: bookingPayload.customerEmail || null,
                        status: "pending",
                        module: type, // "dd" or "stay"
                    },
                });
                console.log(`[Pending${type.toUpperCase()}] Saved booking intent for order ${order.id}`);
            } catch (pendingErr) {
                // Non-fatal: if saving intent fails, the normal flow still works
                console.error(`[Pending${type.toUpperCase()}] Failed to save booking intent (non-fatal):`, pendingErr);
            }
        }

        return res.json({
            orderId: order.id,
            amount: order.amount,
            currency: order.currency,
            keyId, // Return the correct key_id for frontend to use
        });
    } catch (error: any) {
        console.error("Razorpay create order error:", error);
        return res.status(500).json({ error: error.message || "Failed to create payment order" });
    }
});

// POST /api/payments/verify
// Verifies the Razorpay payment signature
router.post("/verify", async (req, res) => {
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature, type } = req.body;

        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
            return res.status(400).json({ error: "Missing payment verification fields" });
        }

        const { secret } = getRazorpay(type);

        const body = razorpay_order_id + "|" + razorpay_payment_id;
        const expectedSignature = crypto
            .createHmac("sha256", secret)
            .update(body)
            .digest("hex");

        if (expectedSignature === razorpay_signature) {
            // Track payment ID on pending payment for later correlation
            if (type === "dd" || type === "stay") {
                try {
                    await prisma.pendingDdPayment.updateMany({
                        where: { razorpayOrderId: razorpay_order_id, status: "pending" },
                        data: { razorpayPaymentId: razorpay_payment_id },
                    });
                } catch (e) {
                    console.error(`[Pending${(type || '').toUpperCase()}] Failed to update payment ID (non-fatal):`, e);
                }
            }
            return res.json({ verified: true, paymentId: razorpay_payment_id });
        } else {
            return res.status(400).json({ verified: false, error: "Invalid payment signature" });
        }
    } catch (error: any) {
        console.error("Razorpay verify error:", error);
        return res.status(500).json({ error: error.message || "Payment verification failed" });
    }
});

// ── REAL DD BOOKING CREATION FROM WEBHOOK (safety-net) ──
async function generateDdRefWebhook(): Promise<string> {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, "");
    const prefix = `DD-${dateStr}-`;
    const todayRefs = await prisma.ddBooking.findMany({
        where: { bookingRef: { startsWith: prefix } },
        select: { bookingRef: true },
    });
    let maxNum = 0;
    for (const r of todayRefs) {
        const suffix = r.bookingRef.slice(prefix.length);
        const num = parseInt(suffix);
        if (!isNaN(num) && num > maxNum) maxNum = num;
    }
    return `${prefix}${String(maxNum + 1).padStart(3, "0")}`;
}

async function processPendingDdBooking(pendingRecord: any, razorpayPaymentId: string): Promise<string> {
    const p = pendingRecord.bookingPayload || {};

    // Find or create User record
    let user: any = null;
    try {
        if (p.customerEmail) {
            user = await prisma.user.findFirst({ where: { email: p.customerEmail } });
        }
        if (!user && p.customerPhone) {
            user = await prisma.user.findFirst({ where: { phone: p.customerPhone } });
        }
        if (!user && (p.customerEmail || p.customerPhone)) {
            user = await prisma.user.create({
                data: {
                    fullName: p.customerName || "Guest",
                    phone: p.customerPhone || "",
                    email: p.customerEmail || null,
                },
            });
        } else if (user && (!user.phone || user.phone === "") && p.customerPhone) {
            user = await prisma.user.update({
                where: { id: user.id },
                data: { phone: p.customerPhone, fullName: user.fullName === "Guest" ? (p.customerName || user.fullName) : user.fullName },
            });
        }
    } catch (userErr) {
        console.error("[Webhook DD] User lookup/creation error (non-fatal):", userErr);
    }

    const encryptedPhone = encrypt(p.customerPhone || "");
    const encryptedEmail = p.customerEmail ? encrypt(p.customerEmail) : null;

    // Use serializable transaction for slot-conflict safety
    const booking = await prisma.$transaction(async (tx: any) => {
        // Check screen is active
        const screen = await tx.subProperty.findUnique({
            where: { id: parseInt(p.screenId) },
            include: { property: true },
        });
        if (!screen || !screen.isActive || (screen.property && !screen.property.isActive)) {
            throw new Error("PROPERTY_INACTIVE");
        }

        // Slot conflict check
        const existingBookings = await tx.ddBooking.findMany({
            where: {
                screenId: parseInt(p.screenId),
                bookingDate: new Date(p.bookingDate + 'T12:00:00'),
                status: { notIn: ["cancelled", "no_show", "transferred"] },
            },
        });

        const newStart = parseInt(p.startHour);
        const newEnd = newStart + parseInt(p.durationHours || 1);

        for (const existing of existingBookings) {
            const existStart = existing.startHour;
            const existEnd = existStart + existing.durationHours;
            if (newStart < existEnd && newEnd > existStart) {
                throw new Error("SLOT_CONFLICT");
            }
        }

        // Handle coupon
        let couponId = null;
        let discountAmount = 0;
        if (p.couponCode) {
            const coupon = await tx.coupon.findFirst({ where: { code: p.couponCode, isActive: true, expiryDate: { gte: new Date() } }, orderBy: { createdAt: "desc" } });
            if (coupon && coupon.isActive && coupon.currentUses < coupon.maxUses && new Date(coupon.expiryDate) >= new Date() && (coupon.applicableTo === 'all' || coupon.applicableTo === 'digital')) {
                couponId = coupon.id;
                if (coupon.discountType === "percentage") {
                    discountAmount = Math.round(((p.totalAmount || 0) * Number(coupon.discountValue)) / 100);
                } else {
                    discountAmount = Number(coupon.discountValue);
                }
                await tx.coupon.update({
                    where: { id: coupon.id },
                    data: { currentUses: { increment: 1 } },
                });
            }
        }

        const bookingRef = await generateDdRefWebhook();

        const created = await tx.ddBooking.create({
            data: {
                bookingRef,
                userId: user?.id || null,
                screenId: parseInt(p.screenId),
                packageId: parseInt(p.packageId || "1"),
                bookingDate: new Date(p.bookingDate + 'T12:00:00'),
                startHour: newStart,
                durationHours: parseInt(p.durationHours || "1"),
                customerName: p.customerName || "Guest",
                customerPhone: encryptedPhone,
                customerEmail: encryptedEmail,
                occasion: p.occasion || null,
                cakeMessage: p.cakeMessage || null,
                specialRequests: p.specialRequests || null,
                numGuests: p.numGuests || 2,
                basePrice: p.basePrice || 0,
                extraPersonCharge: p.extraPersonCharge || 0,
                gstAmount: p.gstAmount || 0,
                totalAmount: (p.totalAmount || 0) - discountAmount,
                amountPaid: p.amountPaid || 0,
                amountToCollect: p.amountToCollect !== undefined
                    ? p.amountToCollect
                    : Math.max(0, ((p.totalAmount || 0) - discountAmount) - (p.amountPaid || 0)),
                paymentMethod: p.paymentMethod || "online",
                paymentDetails: `Razorpay: ${razorpayPaymentId}`,
                paymentStatus: "partial",
                status: "confirmed",
                source: p.source || "website",
                bookedVia: p.bookedVia || null,
                couponId,
                discountAmount,
            },
            include: { screen: true, package: true, addons: true },
        });

        // Create add-ons
        if (p.addons && Array.isArray(p.addons)) {
            for (const addon of p.addons) {
                await tx.ddBookingAddon.create({
                    data: {
                        bookingId: created.id,
                        addonType: addon.type,
                        addonValue: addon.value || null,
                        price: addon.price || 0,
                        isPaid: true,
                    },
                });
            }
        }

        // Record coupon usage
        if (couponId) {
            await tx.couponUsage.create({
                data: {
                    couponId,
                    bookingRef,
                    customerName: p.customerName || "Guest",
                    discountSaved: discountAmount,
                },
            });
        }

        return created;
    }, { isolationLevel: "Serializable" });

    // Fire-and-forget notifications (same as ddBookings.ts)
    const bookingWithAddons = await prisma.ddBooking.findUnique({
        where: { id: booking.id },
        include: { screen: true, package: true, addons: true },
    });

    // Email
    sendDDEmail({ ...(bookingWithAddons || booking), customerPhone: p.customerPhone, customerEmail: p.customerEmail }).catch(() => {});

    // WhatsApp
    if (p.customerPhone) {
        const baseUrl = process.env.FRONTEND_URL || "https://galaxiaresorts.com";
        const voucherUrl = `${baseUrl}/api/bookings/dd/voucher/${booking.bookingRef}`;
        sendDDWhatsApp(p.customerPhone, booking.bookingRef, voucherUrl).catch(() => {});
    }

    // Owner PDF notification
    const screenName = (booking.screen?.name || "Digital Diaries Screen").replace(/\s*\([^)]*\)/g, "").trim();
    generateDDBookingPDF({ ...(bookingWithAddons || booking), customerPhone: p.customerPhone, customerEmail: p.customerEmail })
        .then((pdfBuffer: Buffer) =>
            sendOwnerBookingNotification({
                bookingRef: booking.bookingRef,
                customerName: booking.customerName,
                module: "digital-diaries",
                propertyName: screenName,
                pdfBuffer,
            })
        )
        .catch((err: any) => console.error("[Webhook DD] Owner PDF/email failed:", err));

    return booking.bookingRef;
}

// Staycation Razorpay safety-net booking fulfillment delegates cleanly to stayBookingService.fulfillPendingStayOrder

// POST /api/payments/webhook/dd
// Razorpay Webhook listener for Digital Diaries account
router.post("/webhook/dd", async (req: any, res) => {
    try {
        const webhookSecret = process.env.DD_RAZORPAY_WEBHOOK_SECRET || "galaxia_dd_webhook_secret_TESTING";
        const signature = req.headers["x-razorpay-signature"] as string;

        if (webhookSecret && signature) {
            const bodyPayload = req.rawBody ? req.rawBody.toString("utf8") : JSON.stringify(req.body);
            const expectedSignature = crypto
                .createHmac("sha256", webhookSecret)
                .update(bodyPayload)
                .digest("hex");

            if (expectedSignature !== signature) {
                console.warn("[Webhook DD] Signature mismatch! Event rejected.");
                return res.status(400).json({ error: "Invalid webhook signature" });
            }
        }

        const event = req.body?.event;
        const payload = req.body?.payload;

        console.log(`[Webhook DD] Received event: ${event}`);

        if (event === "order.paid" || event === "payment.captured") {
            const entity = payload?.payment?.entity || payload?.order?.entity;
            const orderId = entity?.order_id || entity?.id;
            const paymentId = payload?.payment?.entity?.id || entity?.payment_id || "pay_webhook";

            if (orderId) {
                // ── Check real DD pending payments (webhook safety-net) ──
                try {
                    // Atomically claim the pending record (prevents race with frontend)
                    const claimed = await prisma.pendingDdPayment.updateMany({
                        where: { razorpayOrderId: orderId, module: "dd", status: { in: ["pending", "failed"] } },
                        data: { status: "webhook_processing" },
                    });

                    if (claimed.count > 0) {
                        const pendingRecord = await prisma.pendingDdPayment.findFirst({
                            where: { razorpayOrderId: orderId, module: "dd", status: "webhook_processing" },
                        });

                        if (pendingRecord) {
                            console.log(`[Webhook DD] Claimed pending DD payment for order ${orderId}, creating booking...`);
                            try {
                                const bookingRef = await processPendingDdBooking(pendingRecord, paymentId);
                                await prisma.pendingDdPayment.update({
                                    where: { id: pendingRecord.id },
                                    data: {
                                        status: "webhook_fulfilled",
                                        razorpayPaymentId: paymentId,
                                        createdBookingRef: bookingRef,
                                    },
                                });
                                console.log(`✅ [Webhook DD] Real DD booking created via webhook! Ref: ${bookingRef}`);
                            } catch (bookingErr: any) {
                                // If it's a slot conflict, the frontend likely already created the booking
                                if (bookingErr?.message === "SLOT_CONFLICT") {
                                    console.log(`[Webhook DD] Slot conflict for order ${orderId} — booking likely already created by frontend.`);
                                    await prisma.pendingDdPayment.update({
                                        where: { id: pendingRecord.id },
                                        data: { status: "fulfilled", razorpayPaymentId: paymentId },
                                    }).catch(() => {});
                                } else {
                                    console.error("[Webhook DD] Real DD booking creation error:", bookingErr);
                                }
                            }
                        }
                    } else {
                        console.log(`[Webhook DD] Order ${orderId} already claimed by frontend, skipping.`);
                    }
                } catch (pendingErr) {
                    console.error("[Webhook DD] Pending payment lookup error (non-fatal):", pendingErr);
                }
            }
        } else if (event === "payment.failed") {
            const entity = payload?.payment?.entity;
            const orderId = entity?.order_id;

            if (orderId) {
                // Mark pending DD payment as failed
                prisma.pendingDdPayment.updateMany({
                    where: { razorpayOrderId: orderId, status: "pending" },
                    data: { status: "failed" },
                }).catch(e => console.error("[Webhook DD] Failed to mark pending payment as failed:", e));
            }
        }

        return res.json({ status: "ok" });
    } catch (error: any) {
        console.error("Webhook processing error:", error);
        return res.status(500).json({ error: error.message || "Webhook handling failed" });
    }
});

// POST /api/payments/webhook/stay
// Razorpay Webhook listener for Staycation account
router.post("/webhook/stay", async (req: any, res) => {
    try {
        const webhookSecret = process.env.STAY_RAZORPAY_WEBHOOK_SECRET || "";
        const signature = req.headers["x-razorpay-signature"] as string;

        if (webhookSecret && signature) {
            const bodyPayload = req.rawBody ? req.rawBody.toString("utf8") : JSON.stringify(req.body);
            const expectedSignature = crypto
                .createHmac("sha256", webhookSecret)
                .update(bodyPayload)
                .digest("hex");

            if (expectedSignature !== signature) {
                console.warn("[Webhook Stay] Signature mismatch! Event rejected.");
                return res.status(400).json({ error: "Invalid webhook signature" });
            }
        }

        const event = req.body?.event;
        const payload = req.body?.payload;

        console.log(`[Webhook Stay] Received event: ${event}`);

        if (event === "order.paid" || event === "payment.captured") {
            const entity = payload?.payment?.entity || payload?.order?.entity;
            const orderId = entity?.order_id || entity?.id;
            const paymentId = payload?.payment?.entity?.id || entity?.payment_id || "pay_webhook";

            if (orderId) {
                // Check pending staycation payments
                try {
                    // Atomically claim the pending record (prevents race with frontend)
                    const claimed = await prisma.pendingDdPayment.updateMany({
                        where: { razorpayOrderId: orderId, module: "stay", status: { in: ["pending", "failed"] } },
                        data: { status: "webhook_processing" },
                    });

                    if (claimed.count > 0) {
                        const pendingRecord = await prisma.pendingDdPayment.findFirst({
                            where: { razorpayOrderId: orderId, module: "stay", status: "webhook_processing" },
                        });

                        if (pendingRecord) {
                            console.log(`[Webhook Stay] Claimed pending Stay payment for order ${orderId}, creating booking...`);
                            try {
                                const result = await fulfillPendingStayOrder(pendingRecord, paymentId, "Razorpay", "webhook");
                                console.log(`✅ [Webhook Stay] Staycation booking created via webhook! Ref: ${result.bookingRef}`);
                            } catch (bookingErr: any) {
                                if (bookingErr?.message === "DATE_CONFLICT") {
                                    console.log(`[Webhook Stay] Date conflict for order ${orderId} — booking likely already created by frontend.`);
                                    await prisma.pendingDdPayment.update({
                                        where: { id: pendingRecord.id },
                                        data: { status: "fulfilled", razorpayPaymentId: paymentId },
                                    }).catch(() => {});
                                } else {
                                    console.error("[Webhook Stay] Staycation booking creation error:", bookingErr);
                                }
                            }
                        }
                    } else {
                        console.log(`[Webhook Stay] Order ${orderId} already claimed by frontend, skipping.`);
                    }
                } catch (pendingErr) {
                    console.error("[Webhook Stay] Pending payment lookup error (non-fatal):", pendingErr);
                }
            }
        } else if (event === "payment.failed") {
            const entity = payload?.payment?.entity;
            const orderId = entity?.order_id;

            if (orderId) {
                // Mark pending staycation payment as failed
                prisma.pendingDdPayment.updateMany({
                    where: { razorpayOrderId: orderId, status: "pending", module: "stay" },
                    data: { status: "failed" },
                }).catch(e => console.error("[Webhook Stay] Failed to mark pending payment as failed:", e));
            }
        }

        return res.json({ status: "ok" });
    } catch (error: any) {
        console.error("Webhook Stay processing error:", error);
        return res.status(500).json({ error: error.message || "Webhook handling failed" });
    }
});

export default router;


