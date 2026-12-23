import { Router, Request, Response } from "express";
import jwt from "jsonwebtoken";
import prisma from "../lib/prisma";
import { sendBookingConfirmation as sendStayEmail, sendDDBookingConfirmation as sendDDEmail } from "../lib/emailService";
import { encrypt } from "../lib/encryption";
import { auditLog } from "../lib/logger";
import {
    createHdfcSession,
    generateAmountHmac,
    generateHdfcOrderId,
    generateReceiptToken,
    getHdfcConfig,
    getHdfcOrderStatus,
    isHdfcResponseKeyMasked,
    mapHdfcNonChargedStatus,
    normalizeIndianPhone,
    parseHdfcAmountPaise,
    verifyAmountHmac,
    verifyHdfcReturnSignature,
    verifyHdfcWebhookBasicAuth,
    verifyReceiptToken,
} from "../lib/hdfc";
import {
    findOrCreateStayUser,
    fulfillPendingStayOrder,
    parseStayDateLocal,
    validateStayOrderBeforeSession,
} from "../lib/stayBookingService";

const router = Router();

// Server-side allowed test amounts (whitelist prevents proxy parameter tampering)
const ALLOWED_TEST_AMOUNTS: { id: string; amount: number; label: string }[] = [
    { id: "1", amount: 1.00, label: "₹1.00" },
    { id: "2", amount: 2.00, label: "₹2.00" },
    { id: "3", amount: 5.00, label: "₹5.00" },
    { id: "4", amount: 10.00, label: "₹10.00" },
    { id: "5", amount: 50.00, label: "₹50.00" },
    { id: "6", amount: 100.00, label: "₹100.00" },
    { id: "7", amount: 500.00, label: "₹500.00" },
    { id: "8", amount: 1000.00, label: "₹1,000.00" },
    { id: "9", amount: 2500.00, label: "₹2,500.00" },
    { id: "10", amount: 5000.00, label: "₹5,000.00" },
];

// ── Test Ref Helpers (preserving existing GLX- / DD- behavior) ──

function getIstDateStr(): string {
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(Date.now() + istOffset);
    return istNow.toISOString().slice(0, 10).replace(/-/g, "");
}

async function generateStayRefTest(): Promise<string> {
    const dateStr = getIstDateStr();
    const prefix = `GLX-${dateStr}-`;
    const rows = await prisma.staycationBooking.findMany({
        where: { bookingRef: { startsWith: prefix } },
        select: { bookingRef: true },
    });
    let maxNum = 0;
    for (const r of rows) {
        const num = parseInt(r.bookingRef.slice(prefix.length), 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
    }
    return `${prefix}${String(maxNum + 1).padStart(3, "0")}`;
}

async function generateDdRefTest(): Promise<string> {
    const dateStr = getIstDateStr();
    const prefix = `DD-${dateStr}-`;
    const rows = await prisma.ddBooking.findMany({
        where: { bookingRef: { startsWith: prefix } },
        select: { bookingRef: true },
    });
    let maxNum = 0;
    for (const r of rows) {
        const num = parseInt(r.bookingRef.slice(prefix.length), 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
    }
    return `${prefix}${String(maxNum + 1).padStart(3, "0")}`;
}

async function processHdfcTestBooking(testRecord: any, hdfcTxnId: string): Promise<string> {
    if (testRecord.createdBookingRef) return testRecord.createdBookingRef;

    const details = testRecord.bookingDetails || {};
    const moduleType = details.moduleType || "staycation";

    const user = await findOrCreateStayUser(prisma, {
        customerName: testRecord.customerName,
        customerPhone: testRecord.customerPhone,
        customerEmail: testRecord.customerEmail,
    });

    const encryptedPhone = encrypt(testRecord.customerPhone || "");
    const encryptedEmail = testRecord.customerEmail ? encrypt(testRecord.customerEmail) : null;

    if (moduleType === "staycation") {
        const bookingRef = await generateStayRefTest();
        const ciDate = details.checkInDate ? parseStayDateLocal(details.checkInDate) : new Date();
        const coDate = details.checkOutDate ? parseStayDateLocal(details.checkOutDate) : new Date(Date.now() + 86400000);
        const numNights = Math.max(1, Math.ceil((coDate.getTime() - ciDate.getTime()) / (1000 * 3600 * 24)));
        const nightlyRate = details.price ? parseInt(details.price, 10) : 5000;
        const totalAmount = nightlyRate * numNights;
        const paidInr = testRecord.amount ? testRecord.amount / 100 : 1;

        const created = await prisma.staycationBooking.create({
            data: {
                bookingRef,
                userId: user?.id || null,
                propertyId: parseInt(details.propertyId || "1", 10),
                subPropertyId: details.subPropertyId ? parseInt(details.subPropertyId, 10) : null,
                customerName: testRecord.customerName,
                customerPhone: encryptedPhone,
                customerEmail: encryptedEmail,
                numGuests: parseInt(details.numGuests || "2", 10),
                numNights,
                checkInDate: ciDate,
                checkOutDate: coDate,
                nightlyRate,
                basePrice: totalAmount,
                totalAmount,
                advanceAmount: paidInr,
                balanceAmount: Math.max(0, totalAmount - paidInr),
                advancePaid: true,
                advanceMethod: `HDFC SmartGateway (Test): ${hdfcTxnId}`,
                advancePaidAt: new Date(),
                status: "confirmed",
                source: "website_testpayment",
            },
            include: { property: true, subProperty: true },
        });

        sendStayEmail({
            ...created,
            customerPhone: testRecord.customerPhone,
            customerEmail: testRecord.customerEmail,
        }).catch((e) => console.error("[HDFC Test] Stay email error:", e));

        return bookingRef;
    }

    const bookingRef = await generateDdRefTest();
    const bDate = details.bookingDate ? new Date(`${details.bookingDate}T12:00:00`) : new Date();
    const price = details.price ? parseInt(details.price, 10) : 2500;
    const paidInr = testRecord.amount ? testRecord.amount / 100 : 1;

    const created = await prisma.ddBooking.create({
        data: {
            bookingRef,
            userId: user?.id || null,
            screenId: parseInt(details.screenId || "1", 10),
            packageId: parseInt(details.packageId || "1", 10),
            bookingDate: bDate,
            startHour: parseInt(details.startHour || "14", 10),
            durationHours: parseInt(details.durationHours || "2", 10),
            customerName: testRecord.customerName,
            customerPhone: encryptedPhone,
            customerEmail: encryptedEmail,
            numGuests: parseInt(details.numGuests || "2", 10),
            basePrice: price,
            totalAmount: price,
            amountPaid: paidInr,
            amountToCollect: Math.max(0, price - paidInr),
            paymentMethod: "online",
            paymentDetails: `HDFC SmartGateway (Test): ${hdfcTxnId}`,
            paymentStatus: "partial",
            status: "confirmed",
            source: "website_testpayment",
        },
        include: { screen: true, package: true, addons: true },
    });

    sendDDEmail({
        ...created,
        customerPhone: testRecord.customerPhone,
        customerEmail: testRecord.customerEmail,
    }).catch((e) => console.error("[HDFC Test] DD email error:", e));

    return bookingRef;
}

/** Atomically claim and fulfill a CHARGED TestPayment record across return URL or webhook. */
async function fulfillTestPaymentRecord(testRecord: any, txnId: string): Promise<any> {
    if (testRecord.verified) {
        return testRecord;
    }

    const claimed = await prisma.testPayment.updateMany({
        where: { id: testRecord.id, verified: false, status: { in: ["pending", "failed"] } },
        data: { status: "processing" },
    });

    if (claimed.count === 0) {
        // Concurrent request won claim — wait briefly then return updated record
        for (let attempt = 0; attempt < 5; attempt++) {
            await new Promise((r) => setTimeout(r, 400));
            const latest = await prisma.testPayment.findUnique({ where: { id: testRecord.id } });
            if (latest && (latest.verified || latest.status !== "processing")) {
                return latest;
            }
        }
        return prisma.testPayment.findUnique({ where: { id: testRecord.id } });
    }

    try {
        const createdBookingRef = await processHdfcTestBooking(testRecord, txnId);
        return await prisma.testPayment.update({
            where: { id: testRecord.id },
            data: {
                verified: true,
                status: "success",
                razorpayPaymentId: txnId,
                createdBookingRef: createdBookingRef || testRecord.createdBookingRef,
            },
        });
    } catch (err) {
        await prisma.testPayment.updateMany({
            where: { id: testRecord.id, status: "processing", verified: false },
            data: { status: "pending" },
        }).catch(() => {});
        throw err;
    }
}

// ══════════════════════════════════════════════════════════════════════
// ISOLATED /testpayment ROUTES (HDFC SmartGateway ONLY — zero Razorpay)
// ══════════════════════════════════════════════════════════════════════

router.get("/hdfc-test/options", async (_req: Request, res: Response) => {
    try {
        const properties = await prisma.property.findMany({
            where: { isActive: true },
            select: {
                id: true,
                name: true,
                slug: true,
                maxPersons: true,
                subProperties: {
                    where: { isActive: true },
                    select: { id: true, name: true, slug: true },
                    orderBy: { displayOrder: "asc" },
                },
            },
            orderBy: { displayOrder: "asc" },
        });
        const screens = await prisma.ddScreen.findMany({
            where: { isActive: true },
            select: { id: true, name: true, slug: true },
            orderBy: { displayOrder: "asc" },
        });
        return res.json({ properties, screens });
    } catch (error: any) {
        return res.status(500).json({ error: error.message || "Failed to fetch options" });
    }
});

router.get("/hdfc-test/allowed-amounts", (_req: Request, res: Response) => {
    return res.json({
        amounts: ALLOWED_TEST_AMOUNTS.map((a) => ({ id: a.id, label: a.label })),
    });
});

router.get("/hdfc-test/status/:paymentId", async (req: Request, res: Response) => {
    try {
        const paymentId = String(req.params.paymentId || "");
        const record = await prisma.testPayment.findUnique({ where: { paymentId } });
        if (!record) {
            return res.status(404).json({ error: "Test payment record not found" });
        }
        return res.json({
            paymentId: record.paymentId,
            verified: record.verified,
            status: record.status,
            customerName: record.customerName,
            customerEmail: record.customerEmail,
            txnId: record.razorpayPaymentId,
            createdBookingRef: record.createdBookingRef,
            createdAt: record.createdAt,
            updatedAt: record.updatedAt,
        });
    } catch (error: any) {
        return res.status(500).json({ error: error.message || "Failed to check status" });
    }
});

router.post("/hdfc-test/create-order", async (req: Request, res: Response) => {
    try {
        const { customerName, customerEmail, customerPhone, bookingDetails, testAmountId } = req.body;
        if (!customerName || !customerEmail || !customerPhone) {
            return res.status(400).json({ error: "Name, email, and phone are required for test payment" });
        }

        const selectedAmount = ALLOWED_TEST_AMOUNTS.find((a) => a.id === String(testAmountId || "1"));
        if (!selectedAmount) {
            return res.status(400).json({ error: "Invalid test amount selection." });
        }

        const cfg = getHdfcConfig();
        const amountStr = selectedAmount.amount.toFixed(2);
        const amountPaise = Math.round(selectedAmount.amount * 100);
        const hdfcOrderId = generateHdfcOrderId("GX");
        const paymentId = `hdfc_test_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const cleanPhone = normalizeIndianPhone(customerPhone);
        const amountHmac = generateAmountHmac(hdfcOrderId, amountPaise);

        const createdTest = await prisma.testPayment.create({
            data: {
                paymentId,
                razorpayOrderId: hdfcOrderId,
                amount: amountPaise,
                customerName: String(customerName).trim(),
                customerEmail: String(customerEmail).trim(),
                customerPhone: cleanPhone || String(customerPhone).trim(),
                bookingDetails: {
                    ...(bookingDetails || {}),
                    _amountHmac: amountHmac,
                    _expectedAmountPaise: amountPaise,
                },
                status: "pending",
                verified: false,
            },
        });

        try {
            const sessionData = await createHdfcSession({
                orderId: hdfcOrderId,
                amountInrStr: amountStr,
                customerId: paymentId,
                customerName,
                customerEmail,
                customerPhone: cleanPhone,
                returnUrl: cfg.testReturnUrl,
                description: `Galaxia Test Payment - ${bookingDetails?.moduleType === "dd" ? "Digital Diaries" : "Staycation"}`,
                udf1: paymentId,
            });

            return res.json({
                orderId: sessionData.order_id || hdfcOrderId,
                hdfcOrderId,
                paymentId,
                amount: amountPaise,
                currency: "INR",
                paymentUrl: sessionData.payment_links.web,
            });
        } catch (sessionErr: any) {
            await prisma.testPayment.update({
                where: { id: createdTest.id },
                data: { status: "failed" },
            }).catch(() => {});
            return res.status(502).json({ error: sessionErr?.message || "HDFC SmartGateway session creation failed" });
        }
    } catch (error: any) {
        console.error("[HDFC Test] Create order error:", error);
        return res.status(500).json({ error: error.message || "Failed to create HDFC test payment order" });
    }
});

router.post("/hdfc-test/verify-return", async (req: Request, res: Response) => {
    try {
        const params = req.body || {};
        const orderId = String(params.order_id || "").trim();
        if (!orderId) {
            return res.status(400).json({ error: "Missing order_id" });
        }

        const signatureValid = verifyHdfcReturnSignature(params);
        if (!signatureValid) {
            if (isHdfcResponseKeyMasked()) {
                console.warn(`[HDFC Test] Return signature skipped for ${orderId} (HDFC_RESPONSE_KEY is masked/unset); verifying via authoritative S2S GET /orders`);
            } else {
                console.warn(`[HDFC Test] Return HMAC mismatch for ${orderId}; verifying via authoritative S2S GET /orders`);
            }
        }

        const testRecord = await prisma.testPayment.findFirst({ where: { razorpayOrderId: orderId } });
        if (!testRecord) {
            return res.status(404).json({ error: "Test payment record not found for this order" });
        }

        const orderData = await getHdfcOrderStatus(orderId, "test_verify");
        const hdfcStatus = orderData.status;
        const txnId = orderData.txn_id || orderData.txn_uuid || orderId;
        const hdfcAmountPaise = parseHdfcAmountPaise(orderData);
        const storedDetails: any = testRecord.bookingDetails || {};

        if (hdfcAmountPaise !== null && hdfcAmountPaise !== testRecord.amount) {
            console.error(`🚨 [HDFC Test] AMOUNT MISMATCH for ${orderId}: expected ${testRecord.amount}, got ${hdfcAmountPaise}`);
            await prisma.testPayment.update({ where: { id: testRecord.id }, data: { status: "failed" } });
            return res.status(403).json({
                verified: false,
                status: "failed",
                error: "Amount integrity check failed.",
                hdfcStatus,
                paymentId: testRecord.paymentId,
                signatureValid,
            });
        }

        if (storedDetails._amountHmac && !verifyAmountHmac(orderId, testRecord.amount, storedDetails._amountHmac)) {
            console.error(`🚨 [HDFC Test] _amountHmac MISMATCH for ${orderId}`);
            await prisma.testPayment.update({ where: { id: testRecord.id }, data: { status: "failed" } });
            return res.status(403).json({
                verified: false,
                status: "failed",
                error: "Order integrity check failed.",
                hdfcStatus,
                paymentId: testRecord.paymentId,
                signatureValid,
            });
        }

        if (hdfcStatus === "CHARGED") {
            const finalRecord = await fulfillTestPaymentRecord(testRecord, txnId);
            return res.json({
                verified: Boolean(finalRecord?.verified),
                status: finalRecord?.verified ? "success" : (finalRecord?.status || "processing"),
                hdfcStatus,
                txnId: finalRecord?.razorpayPaymentId || txnId,
                paymentId: testRecord.paymentId,
                createdBookingRef: finalRecord?.createdBookingRef || null,
                signatureValid,
            });
        }

        const nonCharged = mapHdfcNonChargedStatus(hdfcStatus);
        await prisma.testPayment.updateMany({
            where: { id: testRecord.id, verified: false },
            data: { status: nonCharged },
        });

        return res.json({
            verified: false,
            status: nonCharged,
            hdfcStatus,
            paymentId: testRecord.paymentId,
            signatureValid,
        });
    } catch (error: any) {
        console.error("[HDFC Test] Verify return error:", error);
        return res.status(500).json({ error: error.message || "Payment verification failed" });
    }
});

// ══════════════════════════════════════════════════════════════════════
// PRODUCTION STAYCATION HDFC ROUTES (/api/payments/hdfc-stay/*)
// ══════════════════════════════════════════════════════════════════════

function extractCustomerUserId(req: Request): number | null {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
    try {
        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET || "fallback-secret") as any;
        if (decoded?.type === "customer" && decoded?.id) {
            return Number(decoded.id);
        }
    } catch {
        // Invalid or expired token — guest flows still link by email/phone cleanly
    }
    return null;
}

router.post("/hdfc-stay/create-order", async (req: Request, res: Response) => {
    try {
        const { amount, bookingPayload } = req.body;
        const parsedAmount = Number(amount);

        if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
            return res.status(400).json({ error: "Valid payment amount is required" });
        }
        if (!bookingPayload || typeof bookingPayload !== "object") {
            return res.status(400).json({ error: "Booking payload is required" });
        }

        const customerName = String(bookingPayload.customerName || "").trim();
        const cleanPhone = normalizeIndianPhone(bookingPayload.customerPhone);
        const customerEmail = bookingPayload.customerEmail ? String(bookingPayload.customerEmail).trim() : null;

        if (!customerName || cleanPhone.length < 10) {
            return res.status(400).json({ error: "Customer name and valid 10-digit phone number are required" });
        }

        // Pre-payment validation: active flags, cumulative availability + blocks, 1-day eligibility, coupon check, +15m hold lock
        try {
            await validateStayOrderBeforeSession(bookingPayload);
        } catch (valErr: any) {
            const msg = String(valErr?.message || "");
            if (msg === "DATE_CONFLICT") {
                return res.status(409).json({ error: "Selected dates or villa capacity are no longer available. Please choose different dates or units." });
            }
            if (msg === "PROPERTY_INACTIVE") {
                return res.status(403).json({ error: "Selected property is currently under maintenance." });
            }
            if (msg === "INVALID_DATES" || msg === "INVALID_PROPERTY" || msg === "EMPTY_ORDER") {
                return res.status(400).json({ error: "Invalid property or check-in/check-out dates." });
            }
            if (msg.startsWith("ONE_DAY_STAY_INELIGIBLE:")) {
                return res.status(400).json({ error: msg.slice("ONE_DAY_STAY_INELIGIBLE:".length) });
            }
            if (msg.startsWith("COUPON_INVALID:")) {
                return res.status(400).json({ error: msg.slice("COUPON_INVALID:".length) });
            }
            throw valErr;
        }

        const cfg = getHdfcConfig();
        const hdfcOrderId = generateHdfcOrderId("ST");
        const amountPaise = Math.round(parsedAmount * 100);
        const amountInrStr = (amountPaise / 100).toFixed(2);
        const amountHmac = generateAmountHmac(hdfcOrderId, amountPaise);
        const receiptToken = generateReceiptToken(hdfcOrderId);
        const loggedInUserId = extractCustomerUserId(req);

        const storedPayload = {
            ...bookingPayload,
            customerName,
            customerPhone: cleanPhone,
            customerEmail,
            ...(loggedInUserId ? { userId: loggedInUserId } : {}),
            _amountHmac: amountHmac,
            _expectedAmountPaise: amountPaise,
            _receiptToken: receiptToken,
        };

        const pendingRecord = await prisma.pendingDdPayment.create({
            data: {
                razorpayOrderId: hdfcOrderId,
                amount: amountPaise,
                bookingPayload: storedPayload,
                customerName,
                customerPhone: cleanPhone,
                customerEmail,
                status: "pending",
                module: "stay",
            },
        });

        try {
            const propLabel = bookingPayload.propertyName || (bookingPayload.isMulti ? "Galaxia Staycation (Multi-Villa)" : "Galaxia Staycation");
            const sessionData = await createHdfcSession({
                orderId: hdfcOrderId,
                amountInrStr,
                customerId: `stay_${loggedInUserId || cleanPhone}`,
                customerName,
                customerEmail,
                customerPhone: cleanPhone,
                returnUrl: cfg.stayReturnUrl,
                description: `Galaxia Booking - ${String(propLabel).slice(0, 60)}`,
                udf1: String(pendingRecord.id),
                udf2: bookingPayload.quoteId ? String(bookingPayload.quoteId) : "stay_web",
            });

            return res.json({
                orderId: sessionData.order_id || hdfcOrderId,
                hdfcOrderId,
                amount: amountPaise,
                currency: "INR",
                paymentUrl: sessionData.payment_links.web,
                receiptToken,
            });
        } catch (sessionErr: any) {
            await prisma.pendingDdPayment.update({
                where: { id: pendingRecord.id },
                data: { status: "failed" },
            }).catch(() => {});
            console.error("[HDFC Stay] Session error:", sessionErr);
            return res.status(502).json({ error: sessionErr?.message || "Failed to initiate HDFC payment session" });
        }
    } catch (error: any) {
        console.error("[HDFC Stay] Create order error:", error);
        return res.status(500).json({ error: error.message || "Failed to create Staycation payment order" });
    }
});

/** Wait briefly if a concurrent frontend/webhook worker is actively fulfilling this order. */
async function waitForInFlightFulfillment(orderId: string): Promise<any> {
    for (let i = 0; i < 6; i++) {
        await new Promise((r) => setTimeout(r, 450));
        const refreshed = await prisma.pendingDdPayment.findFirst({
            where: { razorpayOrderId: orderId, module: "stay" },
        });
        if (!refreshed) return null;
        if (refreshed.status === "fulfilled" || refreshed.status === "webhook_fulfilled" || refreshed.status === "conflict_refund_needed") {
            return refreshed;
        }
        if (refreshed.status !== "frontend_processing" && refreshed.status !== "webhook_processing") {
            return refreshed;
        }
    }
    return prisma.pendingDdPayment.findFirst({ where: { razorpayOrderId: orderId, module: "stay" } });
}

/** Shared fulfillment + amount check for Staycation CHARGED orders (return URL, poll, or webhook). */
async function processChargedStayOrder(
    pendingRecord: any,
    orderData: any,
    claimedBy: "frontend" | "webhook"
): Promise<{
    verified: boolean;
    status: string;
    txnId: string;
    bookingRefs?: string[];
    successData?: any;
    error?: string;
    httpStatus?: number;
}> {
    const orderId = pendingRecord.razorpayOrderId;
    const txnId = orderData.txn_id || orderData.txn_uuid || orderId;
    const p: any = pendingRecord.bookingPayload || {};

    const hdfcAmountPaise = parseHdfcAmountPaise(orderData);
    if (hdfcAmountPaise !== null && hdfcAmountPaise !== pendingRecord.amount) {
        console.error(`🚨 [HDFC Stay] AMOUNT MISMATCH for ${orderId}: expected ${pendingRecord.amount}, got ${hdfcAmountPaise}`);
        await prisma.pendingDdPayment.update({ where: { id: pendingRecord.id }, data: { status: "failed" } });
        return { verified: false, status: "failed", txnId, error: "Amount integrity check failed.", httpStatus: 403 };
    }

    if (p._amountHmac && !verifyAmountHmac(orderId, pendingRecord.amount, p._amountHmac)) {
        console.error(`🚨 [HDFC Stay] _amountHmac MISMATCH for ${orderId}`);
        await prisma.pendingDdPayment.update({ where: { id: pendingRecord.id }, data: { status: "failed" } });
        return { verified: false, status: "failed", txnId, error: "Order integrity check failed.", httpStatus: 403 };
    }

    if (pendingRecord.status === "fulfilled" || pendingRecord.status === "webhook_fulfilled") {
        const fulfilled = await fulfillPendingStayOrder(pendingRecord, pendingRecord.razorpayPaymentId || txnId, "Online (HDFC)", claimedBy);
        return {
            verified: true,
            status: "success",
            txnId: pendingRecord.razorpayPaymentId || txnId,
            bookingRefs: fulfilled.bookingRefs,
            successData: fulfilled.successData,
        };
    }

    const processingState = claimedBy === "webhook" ? "webhook_processing" : "frontend_processing";
    const claim = await prisma.pendingDdPayment.updateMany({
        where: { id: pendingRecord.id, module: "stay", status: { in: ["pending", "failed"] } },
        data: { status: processingState },
    });

    if (claim.count === 0) {
        const resolved = await waitForInFlightFulfillment(orderId);
        const rp: any = resolved?.bookingPayload || {};
        if (resolved && (resolved.status === "fulfilled" || resolved.status === "webhook_fulfilled")) {
            const fulfilled = await fulfillPendingStayOrder(resolved, resolved.razorpayPaymentId || txnId, "Online (HDFC)", claimedBy);
            return {
                verified: true,
                status: "success",
                txnId: resolved.razorpayPaymentId || txnId,
                bookingRefs: fulfilled.bookingRefs,
                successData: fulfilled.successData,
            };
        }
        if (resolved?.status === "conflict_refund_needed") {
            return {
                verified: false,
                status: "conflict_refund_needed",
                txnId,
                error: `Dates became unavailable during checkout. Payment ref ${txnId} has been flagged for immediate refund.`,
                httpStatus: 409,
            };
        }
        return { verified: false, status: rp._processing ? "processing" : (resolved?.status || "processing"), txnId };
    }

    try {
        const fulfilled = await fulfillPendingStayOrder(pendingRecord, txnId, "Online (HDFC)", claimedBy);
        return {
            verified: true,
            status: "success",
            txnId,
            bookingRefs: fulfilled.bookingRefs,
            successData: fulfilled.successData,
        };
    } catch (err: any) {
        const msg = String(err?.message || "");
        if (msg === "DATE_CONFLICT" || msg === "PROPERTY_INACTIVE" || msg.startsWith("ONE_DAY_STAY_INELIGIBLE:")) {
            console.error(`🚨 CRITICAL [HDFC Stay] CHARGED order ${orderId} (${txnId}) hit ${msg} — flagging conflict_refund_needed`);
            await prisma.pendingDdPayment.update({
                where: { id: pendingRecord.id },
                data: { status: "conflict_refund_needed", razorpayPaymentId: txnId },
            }).catch(() => {});
            auditLog({
                action: "payment_conflict_refund_needed",
                entityType: "pending_dd_payment",
                entityId: pendingRecord.id,
                details: { orderId, txnId, reason: msg },
            });
            return {
                verified: false,
                status: "conflict_refund_needed",
                txnId,
                error: `Selected rooms were booked by another guest while payment was completing. Please share payment ID ${txnId} with support for an automatic refund.`,
                httpStatus: 409,
            };
        }

        // Transient error — revert from processing back to pending so webhook/retry can recover
        await prisma.pendingDdPayment.updateMany({
            where: { id: pendingRecord.id, status: processingState },
            data: { status: "pending" },
        }).catch(() => {});
        throw err;
    }
}

router.post("/hdfc-stay/verify-return", async (req: Request, res: Response) => {
    try {
        const params = req.body || {};
        const orderId = String(params.order_id || "").trim();
        if (!orderId) {
            return res.status(400).json({ error: "Missing order_id" });
        }

        const signatureValid = verifyHdfcReturnSignature(params);
        if (!signatureValid) {
            if (isHdfcResponseKeyMasked()) {
                console.warn(`[HDFC Stay] Return signature skipped for ${orderId} (HDFC_RESPONSE_KEY is masked/unset); verifying via authoritative S2S GET /orders`);
            } else {
                console.warn(`[HDFC Stay] Return HMAC mismatch for ${orderId}; verifying via authoritative S2S GET /orders`);
            }
        }

        const pendingRecord = await prisma.pendingDdPayment.findFirst({
            where: { razorpayOrderId: orderId, module: "stay" },
        });
        if (!pendingRecord) {
            return res.status(404).json({ error: "Pending Staycation order not found" });
        }

        const p: any = pendingRecord.bookingPayload || {};
        const receiptToken = p._receiptToken || generateReceiptToken(orderId);

        const orderData = await getHdfcOrderStatus(orderId, "stay_verify");
        const hdfcStatus = orderData.status;

        if (hdfcStatus === "CHARGED") {
            const outcome = await processChargedStayOrder(pendingRecord, orderData, "frontend");
            if (outcome.httpStatus && outcome.httpStatus !== 200) {
                return res.status(outcome.httpStatus).json({ ...outcome, hdfcStatus, signatureValid });
            }
            return res.json({
                ...outcome,
                hdfcStatus,
                orderId,
                receiptToken,
                signatureValid,
            });
        }

        const mappedStatus = mapHdfcNonChargedStatus(hdfcStatus);
        if (pendingRecord.status === "pending") {
            await prisma.pendingDdPayment.updateMany({
                where: { id: pendingRecord.id, status: "pending" },
                data: { status: mappedStatus },
            });
        }

        return res.json({
            verified: false,
            status: mappedStatus,
            hdfcStatus,
            orderId,
            error: orderData.bank_error_message || orderData.error_message || undefined,
            signatureValid,
        });
    } catch (error: any) {
        console.error("[HDFC Stay] Verify return error:", error);
        return res.status(500).json({ error: error.message || "Payment verification failed" });
    }
});

router.get("/hdfc-stay/order-status/:orderId", async (req: Request, res: Response) => {
    try {
        const orderId = String(req.params.orderId || "").trim();
        const rt = typeof req.query.rt === "string" ? req.query.rt : "";
        const authUserId = extractCustomerUserId(req);

        const pendingRecord = await prisma.pendingDdPayment.findFirst({
            where: { razorpayOrderId: orderId, module: "stay" },
        });
        if (!pendingRecord) {
            return res.status(404).json({ error: "Staycation payment order not found" });
        }

        const p: any = pendingRecord.bookingPayload || {};
        const authorizedForDetails =
            verifyReceiptToken(orderId, rt) ||
            (authUserId !== null && p.userId && Number(p.userId) === authUserId);

        // If already fulfilled, return immediately
        if (pendingRecord.status === "fulfilled" || pendingRecord.status === "webhook_fulfilled") {
            const fulfilled = await fulfillPendingStayOrder(
                pendingRecord,
                pendingRecord.razorpayPaymentId || orderId,
                "Online (HDFC)",
                "frontend"
            );
            return res.json({
                verified: true,
                status: "success",
                hdfcStatus: "CHARGED",
                orderId,
                txnId: pendingRecord.razorpayPaymentId || orderId,
                bookingRefs: fulfilled.bookingRefs,
                ...(authorizedForDetails ? { successData: fulfilled.successData } : {}),
            });
        }

        // Otherwise check HDFC S2S (supports PENDING_VBV polling recovery)
        const orderData = await getHdfcOrderStatus(orderId, "stay_poll");
        const hdfcStatus = orderData.status;

        if (hdfcStatus === "CHARGED") {
            const outcome = await processChargedStayOrder(pendingRecord, orderData, "frontend");
            if (outcome.httpStatus && outcome.httpStatus !== 200) {
                return res.status(outcome.httpStatus).json({ ...outcome, hdfcStatus });
            }
            return res.json({
                verified: outcome.verified,
                status: outcome.status,
                hdfcStatus,
                orderId,
                txnId: outcome.txnId,
                bookingRefs: outcome.bookingRefs,
                ...(authorizedForDetails ? { successData: outcome.successData } : {}),
            });
        }

        const mappedStatus = mapHdfcNonChargedStatus(hdfcStatus);
        if (pendingRecord.status === "pending" && mappedStatus === "failed") {
            await prisma.pendingDdPayment.updateMany({
                where: { id: pendingRecord.id, status: "pending" },
                data: { status: "failed" },
            });
        }

        return res.json({
            verified: false,
            status: pendingRecord.status === "conflict_refund_needed" ? "conflict_refund_needed" : mappedStatus,
            hdfcStatus,
            orderId,
            error: orderData.bank_error_message || orderData.error_message || undefined,
        });
    } catch (error: any) {
        console.error("[HDFC Stay] Order status error:", error);
        return res.status(500).json({ error: error.message || "Failed to fetch payment order status" });
    }
});

// ══════════════════════════════════════════════════════════════════════
// SHARED PRODUCTION WEBHOOK HANDLER (/webhook/hdfc-stay & /webhook/hdfc-test)
// Routes events safely by DB record (Staycation PendingDdPayment vs TestPayment)
// ══════════════════════════════════════════════════════════════════════

async function handleHdfcWebhook(req: Request, res: Response) {
    try {
        if (!verifyHdfcWebhookBasicAuth(req.headers["authorization"])) {
            console.warn("[HDFC Webhook] Unauthorized request (invalid/missing Basic Auth)");
            return res.status(401).json({ error: "Unauthorized" });
        }

        const eventName = String(req.body?.event_name || "");
        const orderContent = req.body?.content?.order;
        const orderId = String(orderContent?.order_id || "").trim();

        console.log(`[HDFC Webhook] Event=${eventName} Order=${orderId || "(none)"}`);

        if (!orderId) {
            return res.json({ status: "ok", note: "No order_id in payload" });
        }

        const pendingStay = await prisma.pendingDdPayment.findFirst({
            where: { razorpayOrderId: orderId, module: "stay" },
        });
        const testRecord = !pendingStay
            ? await prisma.testPayment.findFirst({ where: { razorpayOrderId: orderId } })
            : null;

        if (!pendingStay && !testRecord) {
            console.warn(`[HDFC Webhook] Order ${orderId} not found in Staycation or Test records`);
            return res.json({ status: "ok", note: "Order not found" });
        }

        const isSuccessEvent =
            eventName === "ORDER_SUCCEEDED" ||
            eventName === "TXN_CHARGED" ||
            orderContent?.status === "CHARGED";

        const isFailureEvent =
            eventName === "ORDER_FAILED" ||
            eventName === "TXN_FAILED";

        const isRefundEvent =
            eventName === "ORDER_REFUNDED" ||
            eventName === "AUTO_REFUND_SUCCEEDED";

        if (isSuccessEvent) {
            // Mandatory server-to-server GET /orders/{orderId} verification — fail closed on API failure
            const orderData = await getHdfcOrderStatus(orderId, "webhook_verify");
            const verifiedStatus = orderData.status;
            const txnId = orderData.txn_id || orderData.txn_uuid || orderId;

            if (verifiedStatus !== "CHARGED") {
                console.warn(`[HDFC Webhook] Order ${orderId} S2S status=${verifiedStatus} (not CHARGED yet)`);
                if (pendingStay && pendingStay.status === "pending") {
                    await prisma.pendingDdPayment.updateMany({
                        where: { id: pendingStay.id, status: "pending" },
                        data: { status: mapHdfcNonChargedStatus(verifiedStatus) },
                    });
                } else if (testRecord && !testRecord.verified) {
                    await prisma.testPayment.updateMany({
                        where: { id: testRecord.id, verified: false },
                        data: { status: mapHdfcNonChargedStatus(verifiedStatus) },
                    });
                }
                return res.json({ status: "ok", hdfcStatus: verifiedStatus });
            }

            if (pendingStay) {
                const outcome = await processChargedStayOrder(pendingStay, orderData, "webhook");
                if (outcome.verified) {
                    console.log(`✅ [HDFC Webhook] Staycation order ${orderId} fulfilled: ${outcome.bookingRefs?.join(", ")}`);
                }
                return res.json({ status: "ok", bookingRefs: outcome.bookingRefs });
            }

            if (testRecord) {
                const hdfcAmountPaise = parseHdfcAmountPaise(orderData);
                const details: any = testRecord.bookingDetails || {};
                if (
                    (hdfcAmountPaise !== null && hdfcAmountPaise !== testRecord.amount) ||
                    (details._amountHmac && !verifyAmountHmac(orderId, testRecord.amount, details._amountHmac))
                ) {
                    console.error(`🚨 [HDFC Webhook] TestPayment ${orderId} integrity mismatch!`);
                    await prisma.testPayment.update({ where: { id: testRecord.id }, data: { status: "failed" } });
                    return res.json({ status: "ok", note: "Amount mismatch rejected" });
                }
                const updated = await fulfillTestPaymentRecord(testRecord, txnId);
                console.log(`✅ [HDFC Webhook] TestPayment ${testRecord.paymentId} confirmed: ${updated?.createdBookingRef}`);
                return res.json({ status: "ok", createdBookingRef: updated?.createdBookingRef });
            }
        } else if (isFailureEvent) {
            if (pendingStay && (pendingStay.status === "pending" || pendingStay.status === "processing")) {
                await prisma.pendingDdPayment.updateMany({
                    where: { id: pendingStay.id, status: "pending" },
                    data: { status: "failed" },
                });
            } else if (testRecord && !testRecord.verified) {
                await prisma.testPayment.updateMany({
                    where: { id: testRecord.id, verified: false },
                    data: { status: "failed" },
                });
            }
            return res.json({ status: "ok" });
        } else if (isRefundEvent) {
            auditLog({
                action: "payment_refund_webhook",
                entityType: pendingStay ? "pending_dd_payment" : "test_payment",
                entityId: pendingStay ? pendingStay.id : testRecord!.id,
                details: { orderId, eventName, amountRefunded: orderContent?.amount_refunded },
            });
            return res.json({ status: "ok" });
        }

        return res.json({ status: "ok" });
    } catch (error: any) {
        console.error("[HDFC Webhook] Error:", error);
        return res.status(500).json({ error: error.message || "Webhook processing failed" });
    }
}

router.post("/webhook/hdfc-stay", handleHdfcWebhook);
router.post("/webhook/hdfc-test", handleHdfcWebhook);

/**
 * Background safety-net reconciliation: checks recent pending HDFC orders via S2S GET /orders/:id
 * so bookings still fulfill automatically if a webhook is delayed or the guest closes the return tab.
 */
export async function reconcilePendingHdfcOrders(): Promise<void> {
    const now = Date.now();
    const minAge = new Date(now - 45 * 1000);
    const maxAge = new Date(now - 2 * 60 * 60 * 1000);

    const pendingStayOrders = await prisma.pendingDdPayment.findMany({
        where: {
            module: "stay",
            razorpayOrderId: { startsWith: "ST" },
            status: "pending",
            createdAt: { gte: maxAge, lte: minAge },
        },
        take: 10,
        orderBy: { createdAt: "asc" },
    });

    for (const pending of pendingStayOrders) {
        try {
            const orderData = await getHdfcOrderStatus(pending.razorpayOrderId, "reconcile");
            if (orderData.status === "CHARGED") {
                const outcome = await processChargedStayOrder(pending, orderData, "webhook");
                if (outcome.verified) {
                    console.log(`✅ [HDFC Reconcile] Fulfilled stay order ${pending.razorpayOrderId}: ${outcome.bookingRefs?.join(", ")}`);
                }
            } else if (mapHdfcNonChargedStatus(orderData.status) === "failed" && pending.createdAt < new Date(now - 10 * 60 * 1000)) {
                await prisma.pendingDdPayment.updateMany({
                    where: { id: pending.id, status: "pending" },
                    data: { status: "failed" },
                });
            }
        } catch (err: any) {
            console.warn(`[HDFC Reconcile] Stay order ${pending.razorpayOrderId} check error:`, err?.message || err);
        }
    }

    const pendingTestOrders = await prisma.testPayment.findMany({
        where: {
            verified: false,
            status: "pending",
            razorpayOrderId: { startsWith: "GX" },
            createdAt: { gte: maxAge, lte: minAge },
        },
        take: 10,
        orderBy: { createdAt: "asc" },
    });

    for (const testRec of pendingTestOrders) {
        if (!testRec.razorpayOrderId) continue;
        try {
            const orderData = await getHdfcOrderStatus(testRec.razorpayOrderId, "reconcile_test");
            if (orderData.status === "CHARGED") {
                const txnId = orderData.txn_id || orderData.txn_uuid || testRec.razorpayOrderId;
                const hdfcAmountPaise = parseHdfcAmountPaise(orderData);
                const details: any = testRec.bookingDetails || {};
                if (
                    (hdfcAmountPaise !== null && hdfcAmountPaise !== testRec.amount) ||
                    (details._amountHmac && !verifyAmountHmac(testRec.razorpayOrderId, testRec.amount, details._amountHmac))
                ) {
                    await prisma.testPayment.updateMany({
                        where: { id: testRec.id, verified: false },
                        data: { status: "failed" },
                    });
                    continue;
                }
                await fulfillTestPaymentRecord(testRec, txnId);
            } else if (mapHdfcNonChargedStatus(orderData.status) === "failed" && testRec.createdAt < new Date(now - 10 * 60 * 1000)) {
                await prisma.testPayment.updateMany({
                    where: { id: testRec.id, verified: false },
                    data: { status: "failed" },
                });
            }
        } catch (err: any) {
            console.warn(`[HDFC Reconcile] Test order ${testRec.razorpayOrderId} check error:`, err?.message || err);
        }
    }
}

export default router;
