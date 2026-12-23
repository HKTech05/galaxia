import crypto from "crypto";
import prisma from "./prisma";
import { encrypt } from "./encryption";
import { sendBookingConfirmation, sendOwnerBookingNotification } from "./emailService";
import { generateStaycationBookingPDF } from "./pdfService";
import { sendStaycationWhatsAppForBooking } from "./whatsappService";
import { AMARA_DEPOSIT_PER_ROOM, AMARA_PET_CHARGE, checkAmaraAvailability, isAmaraProperty } from "./amaraFarms";
import {
    extractStayTypeMeta,
    isBamboosaBooking,
    normalizeAddons,
    preserveStayTypeAddons,
    validateOneDayStayEligibility,
} from "./stayDisplayHelpers";
import { attachOrCloneGuestIds } from "../routes/uploads";
import { normalizeIndianPhone } from "./hdfc";

export interface NormalizedStayItemPayload {
    propertyId: number;
    subPropertyId: number | null;
    propertySlug?: string;
    propertyName?: string;
    subPropertyName?: string;
    villaId?: string;
    checkInDate: string;
    checkOutDate: string;
    numGuests: number;
    numKids: number;
    numPets: number;
    numCottages: number;
    nightlyRate: number;
    basePrice: number;
    extraPersonCharge: number;
    extraAdultCharge: number;
    extraKidsCharge: number;
    gstAmount: number;
    totalAmount: number;
    advanceAmount: number;
    balanceAmount: number;
    securityDeposit: number | null;
    couponCode?: string;
    discountAmount: number;
    specialDiscount: number;
    addons: any;
    stayType?: string;
    mealPlan?: string;
    source: string;
    bookedVia: string | null;
    isOneDayRequest: boolean;
}

/** Parse YYYY-MM-DD cleanly into local midnight without mutating existing ISO timestamps. */
export function parseStayDateLocal(dateInput: string | Date): Date {
    if (dateInput instanceof Date) return new Date(dateInput);
    const str = String(dateInput || "").trim();
    const withTime = !str.includes("T") ? `${str}T00:00:00` : str;
    return new Date(withTime);
}

/** Generate transaction-safe Staycation booking ref: ST-YYYYMMDD-NNNxx (17 chars). */
export async function generateStayRef(tx: any): Promise<string> {
    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(now.getTime() + istOffset);
    const dateStr = istNow.toISOString().slice(0, 10).replace(/-/g, "");

    const istDateOnly = new Date(istNow.toISOString().slice(0, 10) + "T00:00:00.000Z");
    const istMidnight = new Date(istDateOnly.getTime() - istOffset);

    const count = await tx.staycationBooking.count({
        where: { bookedAt: { gte: istMidnight } },
    });

    const chars = "0123456789abcdefghijklmnopqrstuvwxyz";
    const rBytes = crypto.randomBytes(2);
    const suffix = chars[rBytes[0] % chars.length] + chars[rBytes[1] % chars.length];
    return `ST-${dateStr}-${String(count + 1).padStart(3, "0")}${suffix}`;
}

/** Capacity-aware and blocked-date availability check inside a Prisma transaction or client. */
export async function checkAvailability(
    tx: any,
    propertyId: number,
    subPropertyId: number | null,
    checkIn: Date,
    checkOut: Date,
    numCottages: number,
    excludeBookingId?: number
): Promise<number | null> {
    if (await isAmaraProperty(tx, propertyId)) {
        return checkAmaraAvailability(tx, propertyId, subPropertyId, checkIn, checkOut, numCottages, excludeBookingId);
    }

    const subProperties = await tx.subProperty.findMany({
        where: { propertyId, isActive: true },
        select: { id: true, unitCount: true },
    });

    const totalCapacity = subProperties.length > 0
        ? subProperties.reduce((sum: number, sp: any) => sum + (sp.unitCount || 1), 0)
        : 1;
    const isMultiUnit = totalCapacity > 1;

    const overlappingBookings = await tx.staycationBooking.findMany({
        where: {
            propertyId,
            status: { notIn: ["cancelled", "no_show", "transferred"] },
            ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
            checkInDate: { lt: checkOut },
            checkOutDate: { gt: checkIn },
        },
        select: { id: true, subPropertyId: true, checkInDate: true, checkOutDate: true, numCottages: true },
    });

    const blockedInRange = await tx.blockedDate.findMany({
        where: {
            propertyId,
            blockedDate: { gte: checkIn, lt: checkOut },
        },
        select: { blockedDate: true, subPropertyId: true, numUnits: true },
    });

    let assignedSubPropertyId: number | null = subPropertyId;

    if (isMultiUnit) {
        if (assignedSubPropertyId) {
            const targetSp = subProperties.find((sp: any) => sp.id === assignedSubPropertyId);
            const targetCapacity = targetSp?.unitCount || 1;

            for (let d = new Date(checkIn); d < checkOut; d.setDate(d.getDate() + 1)) {
                const dayStart = new Date(d);
                const dayEnd = new Date(d);
                dayEnd.setDate(dayEnd.getDate() + 1);
                const dateStr = d.toISOString().split("T")[0];

                const dayBookingsForSub = overlappingBookings
                    .filter((b: any) => {
                        if (b.subPropertyId !== assignedSubPropertyId) return false;
                        const bIn = new Date(b.checkInDate);
                        const bOut = new Date(b.checkOutDate);
                        return bIn < dayEnd && bOut > dayStart;
                    })
                    .reduce((sum: number, b: any) => sum + (b.numCottages || 1), 0);

                const dayBlocksForSub = blockedInRange
                    .filter((bl: any) => {
                        const blDate = bl.blockedDate.toISOString().split("T")[0];
                        return blDate === dateStr && (bl.subPropertyId === assignedSubPropertyId || bl.subPropertyId === null);
                    })
                    .reduce((sum: number, bl: any) => sum + (bl.numUnits || 1), 0);

                if (dayBookingsForSub + dayBlocksForSub + (numCottages || 1) > targetCapacity) {
                    throw new Error("DATE_CONFLICT");
                }
            }
        } else {
            let foundFree = false;
            for (const sp of subProperties) {
                const spCapacity = sp.unitCount || 1;
                let spFreeAllDays = true;

                for (let d = new Date(checkIn); d < checkOut; d.setDate(d.getDate() + 1)) {
                    const dayStart = new Date(d);
                    const dayEnd = new Date(d);
                    dayEnd.setDate(dayEnd.getDate() + 1);
                    const dateStr = d.toISOString().split("T")[0];

                    const dayBookings = overlappingBookings
                        .filter((b: any) => {
                            if (b.subPropertyId !== sp.id) return false;
                            const bIn = new Date(b.checkInDate);
                            const bOut = new Date(b.checkOutDate);
                            return bIn < dayEnd && bOut > dayStart;
                        })
                        .reduce((sum: number, b: any) => sum + (b.numCottages || 1), 0);

                    const dayBlocks = blockedInRange
                        .filter((bl: any) => {
                            const blDate = bl.blockedDate.toISOString().split("T")[0];
                            return blDate === dateStr && (bl.subPropertyId === sp.id || bl.subPropertyId === null);
                        })
                        .reduce((sum: number, bl: any) => sum + (bl.numUnits || 1), 0);

                    if (dayBookings + dayBlocks + (numCottages || 1) > spCapacity) {
                        spFreeAllDays = false;
                        break;
                    }
                }

                if (spFreeAllDays) {
                    assignedSubPropertyId = sp.id;
                    foundFree = true;
                    break;
                }
            }

            if (!foundFree) {
                throw new Error("DATE_CONFLICT");
            }
        }
    } else {
        if (overlappingBookings.length > 0 || blockedInRange.length > 0) {
            throw new Error("DATE_CONFLICT");
        }
    }

    return assignedSubPropertyId;
}

/** Check coupon active status, usage cap, staycation scope, and hours/end-of-day expiry. */
export function isCouponValidNow(coupon: any, scope: "staycation" | "digital" = "staycation"): boolean {
    if (!coupon || !coupon.isActive) return false;
    if (coupon.currentUses >= coupon.maxUses) return false;
    if (coupon.applicableTo !== "all" && coupon.applicableTo !== scope) return false;

    const now = new Date();
    if (coupon.expiryHours) {
        const expiresAt = new Date(new Date(coupon.createdAt).getTime() + coupon.expiryHours * 3600000);
        return expiresAt > now;
    }
    const exp = new Date(coupon.expiryDate);
    exp.setHours(23, 59, 59, 999);
    return exp >= now;
}

/** Find or create customer User matching loggedInUserId, email, or +91/10-digit phone variants. */
export async function findOrCreateStayUser(
    client: any,
    opts: {
        loggedInUserId?: number | null;
        customerName?: string | null;
        customerPhone?: string | null;
        customerEmail?: string | null;
    }
): Promise<any> {
    const rawPhone = String(opts.customerPhone || "").trim();
    const clean10 = normalizeIndianPhone(rawPhone);
    const phoneVariants = Array.from(
        new Set([rawPhone, clean10, clean10.length === 10 ? `+91${clean10}` : ""].filter(Boolean))
    );

    let user: any = null;
    if (opts.loggedInUserId) {
        user = await client.user.findUnique({ where: { id: opts.loggedInUserId } }).catch(() => null);
    }
    if (!user && opts.customerEmail) {
        user = await client.user.findFirst({ where: { email: opts.customerEmail } }).catch(() => null);
    }
    if (!user && phoneVariants.length > 0) {
        user = await client.user.findFirst({ where: { phone: { in: phoneVariants } } }).catch(() => null);
    }

    if (!user) {
        user = await client.user.create({
            data: {
                fullName: opts.customerName || "Guest",
                phone: rawPhone || clean10 || "",
                email: opts.customerEmail || null,
            },
        });
    } else if ((!user.phone || user.phone === "") && (rawPhone || clean10)) {
        user = await client.user.update({
            where: { id: user.id },
            data: {
                phone: rawPhone || clean10,
                fullName: user.fullName === "Guest" && opts.customerName ? opts.customerName : user.fullName,
            },
        });
    }

    return user;
}

/** Dispatch non-blocking customer Email, WhatsApp voucher, and Owner PDF notification. */
export function dispatchStayBookingNotifications(
    booking: any,
    customerPhone?: string | null,
    customerEmail?: string | null
): void {
    const plainBooking = { ...booking, customerPhone: customerPhone || "", customerEmail: customerEmail || null };

    sendBookingConfirmation(plainBooking).catch((err) =>
        console.error(`[Stay Notify] Email failed for ${booking.bookingRef}:`, err)
    );

    sendStaycationWhatsAppForBooking(booking, customerPhone).catch((err) =>
        console.error(`[Stay Notify] WhatsApp failed for ${booking.bookingRef}:`, err)
    );

    const prop = booking.property || {};
    const sub = booking.subProperty;
    const ownerPropertyName = sub ? `${sub.name} — ${prop.name}` : (prop.name || "Galaxia Property");

    generateStaycationBookingPDF(plainBooking)
        .then((pdfBuffer: Buffer) =>
            sendOwnerBookingNotification({
                bookingRef: booking.bookingRef,
                customerName: booking.customerName,
                module: "staycation",
                propertyName: ownerPropertyName,
                pdfBuffer,
            })
        )
        .catch((err: any) => console.error(`[Stay Notify] Owner PDF/email failed for ${booking.bookingRef}:`, err));
}

/** Resolve propertyId & subPropertyId cleanly from numeric IDs or slugs. */
async function resolveItemPropertyAndSubId(
    client: any,
    rawItem: any,
    rootPayload: any
): Promise<{ propertyId: number; subPropertyId: number | null }> {
    let propertyId = rawItem?.propertyId ? parseInt(String(rawItem.propertyId), 10) : NaN;
    if (isNaN(propertyId) && rootPayload?.propertyId) {
        propertyId = parseInt(String(rootPayload.propertyId), 10);
    }

    const propSlugCandidate = String(
        rawItem?.propertySlug || rawItem?.property || rootPayload?.propertySlug || rootPayload?.property || ""
    ).trim();

    if (isNaN(propertyId) && propSlugCandidate) {
        const propRow = await client.property.findFirst({
            where: { slug: propSlugCandidate },
            select: { id: true },
        });
        if (propRow) propertyId = propRow.id;
    }

    if (isNaN(propertyId)) {
        throw new Error("INVALID_PROPERTY");
    }

    let subPropertyId: number | null = rawItem?.subPropertyId ? parseInt(String(rawItem.subPropertyId), 10) : null;
    if (subPropertyId !== null && isNaN(subPropertyId)) subPropertyId = null;

    if (!subPropertyId && rawItem?.villaId) {
        const subRow = await client.subProperty.findFirst({
            where: { propertyId, slug: String(rawItem.villaId) },
            select: { id: true },
        });
        if (subRow) subPropertyId = subRow.id;
    }

    return { propertyId, subPropertyId };
}

/** Expand single or multi-villa/multi-property order payload into normalized booking items. */
export async function normalizeStayOrderItems(client: any, p: any): Promise<NormalizedStayItemPayload[]> {
    const isMulti = Boolean(p?.isMulti && Array.isArray(p?.items) && p.items.length > 0);
    const rawItems: any[] = isMulti ? p.items : [p];

    const rootFallbackSource = extractStayTypeMeta(p?.addons)
        ? p.addons
        : rawItems.find((it: any) => extractStayTypeMeta(it?.addons) !== null)?.addons || null;
    const rootFallbackMeta = extractStayTypeMeta(rootFallbackSource);
    const fallbackAddonObj = rootFallbackMeta
        ? {
              name: rootFallbackMeta.name,
              stayType: rootFallbackMeta.stayType,
              ...(rootFallbackMeta.mealPlan && !rootFallbackMeta.isBamboosa ? { mealPlan: rootFallbackMeta.mealPlan } : {}),
              ...(rootFallbackMeta.checkInTime ? { checkInTime: rootFallbackMeta.checkInTime } : {}),
              ...(rootFallbackMeta.checkOutTime ? { checkOutTime: rootFallbackMeta.checkOutTime } : {}),
          }
        : null;

    const normalized: NormalizedStayItemPayload[] = [];

    for (let idx = 0; idx < rawItems.length; idx++) {
        const item = rawItems[idx] || {};
        const { propertyId, subPropertyId } = await resolveItemPropertyAndSubId(client, item, p);
        const rawAddons = item.addons ?? (isMulti ? null : p.addons) ?? null;
        const stayType = item.stayType ?? p.stayType;
        const mealPlan = item.mealPlan ?? p.mealPlan;
        const mergedAddons = preserveStayTypeAddons(
            rawAddons,
            isMulti ? fallbackAddonObj : null,
            stayType,
            mealPlan,
            isBamboosaBooking(item, item?.villaId || p?.villaId)
        );
        const isOneDayRequest =
            stayType === "one_day" ||
            extractStayTypeMeta(mergedAddons) !== null;

        const isAmara =
            item.propertySlug === "amara-farms" ||
            (!isMulti && p?.propertySlug === "amara-farms");
        const numCottages = Number(item.unitCount ?? item.numCottages ?? (isMulti ? 1 : p?.numCottages) ?? 1) || 1;
        const rawSecDep = item.securityDeposit !== undefined && item.securityDeposit !== null
            ? Number(item.securityDeposit)
            : (!isMulti && p?.securityDeposit !== undefined && p?.securityDeposit !== null ? Number(p.securityDeposit) : null);

        normalized.push({
            propertyId,
            subPropertyId,
            propertySlug: item.propertySlug || p?.propertySlug,
            propertyName: item.propertyName || p?.propertyName,
            subPropertyName: item.subPropertyName || p?.subPropertyName,
            villaId: item.villaId || p?.villaId,
            checkInDate: item.checkInDate || p?.checkInDate,
            checkOutDate: item.checkOutDate || p?.checkOutDate,
            numGuests: Number(item.numGuests ?? p?.numGuests ?? 2) || 2,
            numKids: Number(item.numKids ?? p?.numKids ?? 0) || 0,
            numPets: Number(item.numPets ?? (!isMulti ? p?.numPets : 0) ?? 0) || 0,
            numCottages,
            nightlyRate: Number(item.nightlyRate ?? 0) || 0,
            basePrice: Number(item.basePrice ?? 0) || 0,
            extraPersonCharge: Number(item.extraPersonCharge ?? 0) || 0,
            extraAdultCharge: Number(item.extraAdultCharge ?? 0) || 0,
            extraKidsCharge: Number(item.extraKidsCharge ?? 0) || 0,
            gstAmount: Number(item.gstAmount ?? 0) || 0,
            totalAmount: Number(item.totalAmount ?? 0) || 0,
            advanceAmount: Number(item.advanceAmount ?? 0) || 0,
            balanceAmount: Number(item.balanceAmount ?? 0) || 0,
            securityDeposit: rawSecDep !== null && Number.isFinite(rawSecDep)
                ? rawSecDep
                : (isAmara ? AMARA_DEPOSIT_PER_ROOM * numCottages : null),
            couponCode: idx === 0 ? (item.couponCode ?? p?.couponCode ?? undefined) : item.couponCode,
            discountAmount: idx === 0
                ? (parseInt(String(item.discountAmount ?? p?.discountAmount ?? 0), 10) || 0)
                : (parseInt(String(item.discountAmount ?? 0), 10) || 0),
            specialDiscount: idx === 0
                ? (parseInt(String(item.specialDiscount ?? p?.specialDiscount ?? 0), 10) || 0)
                : (parseInt(String(item.specialDiscount ?? 0), 10) || 0),
            addons: mergedAddons,
            stayType,
            mealPlan,
            source: item.source || p?.source || "website",
            bookedVia: item.bookedVia || p?.bookedVia || null,
            isOneDayRequest,
        });
    }

    return normalized;
}

/**
 * Pre-payment validation BEFORE creating an HDFC SmartGateway session:
 * validates property/sub-property active flags, cumulative capacity/blocks across all items,
 * 1-day stay eligibility, coupon validity, and extends temporary holds through payment.
 */
export async function validateStayOrderBeforeSession(bookingPayload: any): Promise<NormalizedStayItemPayload[]> {
    const items = await normalizeStayOrderItems(prisma, bookingPayload);
    if (items.length === 0) {
        throw new Error("EMPTY_ORDER");
    }

    await prisma.$transaction(async (tx) => {
        const cumulativeUnits = new Map<string, number>();

        for (const item of items) {
            const prop = await tx.property.findUnique({ where: { id: item.propertyId } });
            if (!prop || !prop.isActive) {
                throw new Error("PROPERTY_INACTIVE");
            }
            if (item.subPropertyId) {
                const sub = await tx.subProperty.findUnique({ where: { id: item.subPropertyId } });
                if (!sub || !sub.isActive) {
                    throw new Error("PROPERTY_INACTIVE");
                }
            }

            const checkIn = parseStayDateLocal(item.checkInDate);
            const checkOut = parseStayDateLocal(item.checkOutDate);
            if (isNaN(checkIn.getTime()) || isNaN(checkOut.getTime()) || checkOut <= checkIn) {
                throw new Error("INVALID_DATES");
            }

            // Sum cumulative requested units when multiple cart/quote lines hit the same property pool
            const poolKey = `${item.propertyId}:${item.subPropertyId || 0}:${item.checkInDate}:${item.checkOutDate}`;
            const alreadyRequested = cumulativeUnits.get(poolKey) || 0;
            const cumulativeCount = alreadyRequested + item.numCottages;
            cumulativeUnits.set(poolKey, cumulativeCount);

            const assignedSubId = await checkAvailability(
                tx,
                item.propertyId,
                item.subPropertyId,
                checkIn,
                checkOut,
                cumulativeCount
            );

            if (item.isOneDayRequest && assignedSubId) {
                const eligibility = await validateOneDayStayEligibility(tx, item.propertyId, assignedSubId, item.checkInDate);
                if (!eligibility.valid) {
                    throw new Error(`ONE_DAY_STAY_INELIGIBLE:${eligibility.error || "1-Day Stay is not available on selected date."}`);
                }
            }

            if (item.couponCode) {
                const coupon = await tx.coupon.findFirst({
                    where: { code: String(item.couponCode).trim().toUpperCase(), isActive: true },
                    orderBy: { createdAt: "desc" },
                });
                if (!isCouponValidNow(coupon, "staycation")) {
                    throw new Error(`COUPON_INVALID:Coupon "${item.couponCode}" is invalid, expired, or has reached its usage limit.`);
                }
            }
        }
    });

    // Extend active holds by 15 minutes so redirect + 3DS/UPI cannot lose the customer's hold
    const holdIds = getHoldSessionIds(bookingPayload);
    if (holdIds.length > 0) {
        await prisma.bookingHold.updateMany({
            where: { sessionId: { in: holdIds } },
            data: { expiresAt: new Date(Date.now() + 15 * 60 * 1000) },
        }).catch(() => {});
    }

    return items;
}

function getHoldSessionIds(p: any): string[] {
    const ids: string[] = [];
    if (p?.holdSessionId && typeof p.holdSessionId === "string") ids.push(p.holdSessionId);
    if (Array.isArray(p?.holdSessionIds)) {
        for (const id of p.holdSessionIds) {
            if (id && typeof id === "string" && !ids.includes(id)) ids.push(id);
        }
    }
    return ids;
}

function buildSuccessSummary(createdBookings: any[], p: any, txnId: string): any {
    const bookingRefs = createdBookings.map((b) => b.bookingRef);
    const snap = p?.successSummary || {};
    const first = createdBookings[0];

    const items = Array.isArray(snap.items) && snap.items.length === createdBookings.length
        ? snap.items.map((it: any, idx: number) => ({
              ...it,
              bookingRef: createdBookings[idx]?.bookingRef || it.bookingRef,
          }))
        : createdBookings.map((b: any) => {
              const meta = extractStayTypeMeta(b.addons);
              return {
                  propertyName: b.property?.name || "Galaxia Staycation",
                  subPropertyName: b.subProperty?.name || undefined,
                  unitCount: b.numCottages || 1,
                  numAdults: b.numGuests || 2,
                  numKids: b.numKids || 0,
                  numPets: b.numPets || 0,
                  bookingRef: b.bookingRef,
                  stayType: meta ? "one_day" : "night",
                  mealPlanLabel: meta?.mealPlan
                      ? (meta.mealPlan === "with_lunch" ? "With Lunch" : "Without Food")
                      : undefined,
                  totalAmount: b.totalAmount || 0,
              };
          });

    const addonLabels = Array.isArray(snap.addons)
        ? snap.addons
        : normalizeAddons(first?.addons)
              .filter((a: any) => a?.name && a.name !== "Stay Type" && !a.transferInfo && !a.transferredTo)
              .map((a: any) => (a.foodType ? `${a.name}: ${a.foodType}` : a.name));

    const firstCi = first?.checkInDate ? new Date(first.checkInDate).toISOString().slice(0, 10) : (p?.checkInDate || "");
    const firstCo = first?.checkOutDate ? new Date(first.checkOutDate).toISOString().slice(0, 10) : (p?.checkOutDate || "");
    const firstMeta = extractStayTypeMeta(first?.addons);

    const totalAmount = snap.totalAmount ?? createdBookings.reduce((s, b) => s + (b.totalAmount || 0), 0);
    const paidNow = snap.paidNow ?? createdBookings.reduce((s, b) => s + (b.advanceAmount || 0), 0);

    return {
        bookingRefs,
        propertyName: snap.propertyName || (createdBookings.length > 1 ? first?.property?.name || "Galaxia Staycations" : first?.property?.name || "Galaxia Staycations"),
        subPropertyName: snap.subPropertyName !== undefined ? snap.subPropertyName : (createdBookings.length === 1 ? first?.subProperty?.name || undefined : undefined),
        checkInDate: snap.checkInDate || firstCi,
        checkOutDate: snap.checkOutDate || firstCo,
        nights: snap.nights ?? first?.numNights ?? 1,
        stayType: snap.stayType || (firstMeta ? "one_day" : "night"),
        mealPlanLabel: snap.mealPlanLabel || (firstMeta?.mealPlan ? (firstMeta.mealPlan === "with_lunch" ? "With Lunch" : "Without Food") : undefined),
        guestsSummary: snap.guestsSummary || `${first?.numGuests || 2} Adults`,
        customerName: p?.customerName || first?.customerName || "Guest",
        customerPhone: p?.customerPhone || "",
        customerEmail: p?.customerEmail || undefined,
        items,
        baseAmount: snap.baseAmount,
        extraCharges: snap.extraCharges,
        petCharges: snap.petCharges,
        addonsTotal: snap.addonsTotal,
        gstAmount: snap.gstAmount,
        discountAmount: snap.discountAmount ?? createdBookings[0]?.discountAmount ?? 0,
        couponCode: snap.couponCode || p?.couponCode || first?.coupon?.code || undefined,
        quoteId: snap.quoteId || p?.quoteId || undefined,
        totalAmount,
        paidNow,
        payAtVenue: snap.payAtVenue ?? Math.max(0, totalAmount - paidNow),
        securityDeposit: snap.securityDeposit ?? createdBookings.reduce((s, b) => s + (b.securityDeposit || 0), 0),
        paymentId: txnId,
        addons: addonLabels,
        createdAt: new Date().toISOString(),
    };
}

/**
 * Create 1 or N Staycation bookings inside ONE Serializable transaction from a paid pending order,
 * attach pre-staged Guest ID proofs, delete consumed holds, update PendingDdPayment cleanly
 * (storing multi-refs inside JSON so VarChar(50) never overflows), and trigger notifications.
 */
export async function fulfillPendingStayOrder(
    pendingRecord: any,
    gatewayTxnId: string,
    gatewayLabel: "Online (HDFC)" | "Razorpay",
    claimedBy: "frontend" | "webhook"
): Promise<{ bookingRef: string; bookingRefs: string[]; bookingIds: number[]; successData: any }> {
    const p = (pendingRecord?.bookingPayload || {}) as any;

    // If bookings were already persisted on a prior attempt, return idempotently without duplicating
    if (Array.isArray(p.createdBookingRefs) && p.createdBookingRefs.length > 0 && pendingRecord.createdBookingRef) {
        const existingRows = await prisma.staycationBooking.findMany({
            where: { bookingRef: { in: p.createdBookingRefs } },
            include: { property: { include: { pricing: true } }, subProperty: { include: { pricing: true } }, coupon: true },
        });
        if (existingRows.length > 0) {
            const successData = p.successSummary
                ? { ...p.successSummary, bookingRefs: p.createdBookingRefs, paymentId: p.successSummary.paymentId || gatewayTxnId }
                : buildSuccessSummary(existingRows, p, gatewayTxnId);
            return {
                bookingRef: pendingRecord.createdBookingRef,
                bookingRefs: p.createdBookingRefs,
                bookingIds: existingRows.map((r) => r.id),
                successData,
            };
        }
    }

    const items = await normalizeStayOrderItems(prisma, p);
    if (items.length === 0) {
        throw new Error("Empty booking items in pending stay payload");
    }

    const loggedInUserId = p.userId ? parseInt(String(p.userId), 10) : null;
    const customerName = p.customerName || "Guest";
    const customerPhone = p.customerPhone || "";
    const customerEmail = p.customerEmail || null;

    const user = await findOrCreateStayUser(prisma, {
        loggedInUserId: loggedInUserId && !isNaN(loggedInUserId) ? loggedInUserId : null,
        customerName,
        customerPhone,
        customerEmail,
    });

    const encryptedPhone = encrypt(customerPhone);
    const encryptedEmail = customerEmail ? encrypt(customerEmail) : null;

    // Create all item bookings atomically inside one Serializable transaction
    const createdBookings = await prisma.$transaction(async (tx) => {
        const results: any[] = [];

        for (const item of items) {
            const prop = await tx.property.findUnique({ where: { id: item.propertyId } });
            if (!prop || !prop.isActive) {
                throw new Error("PROPERTY_INACTIVE");
            }
            if (item.subPropertyId) {
                const subProp = await tx.subProperty.findUnique({ where: { id: item.subPropertyId } });
                if (subProp && !subProp.isActive) {
                    throw new Error("PROPERTY_INACTIVE");
                }
            }

            const checkIn = parseStayDateLocal(item.checkInDate);
            const checkOut = parseStayDateLocal(item.checkOutDate);
            const numNights = Math.max(1, Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 3600 * 24)));

            const assignedSubPropertyId = await checkAvailability(
                tx,
                item.propertyId,
                item.subPropertyId,
                checkIn,
                checkOut,
                item.numCottages
            );

            if (item.isOneDayRequest && assignedSubPropertyId) {
                const eligibility = await validateOneDayStayEligibility(tx, item.propertyId, assignedSubPropertyId, item.checkInDate);
                if (!eligibility.valid) {
                    throw new Error(`ONE_DAY_STAY_INELIGIBLE:${eligibility.error || "1-Day Stay not available."}`);
                }
            }

            const isAmara = prop.slug === "amara-farms";
            let couponId: number | null = null;
            let discountAmount = item.discountAmount || 0;

            if (item.couponCode) {
                const coupon = await tx.coupon.findFirst({
                    where: { code: String(item.couponCode).trim().toUpperCase(), isActive: true },
                    orderBy: { createdAt: "desc" },
                });
                if (isCouponValidNow(coupon, "staycation") && coupon) {
                    couponId = coupon.id;
                    // Preserve exact discount locked into paid order if > 0; otherwise compute safely
                    if (!discountAmount) {
                        if (coupon.discountType === "percentage") {
                            const petCharges = (item.numPets || 0) * (isAmara ? AMARA_PET_CHARGE : 600);
                            const subtotal = item.basePrice + item.extraPersonCharge + item.extraAdultCharge + item.extraKidsCharge + petCharges;
                            discountAmount = Math.round(((subtotal + item.gstAmount) * Number(coupon.discountValue)) / 100);
                        } else {
                            discountAmount = Number(coupon.discountValue);
                        }
                    }
                    await tx.coupon.update({
                        where: { id: coupon.id },
                        data: { currentUses: { increment: 1 } },
                    });
                }
            }

            const bookingRef = await generateStayRef(tx);

            const created = await tx.staycationBooking.create({
                data: {
                    bookingRef,
                    userId: user?.id || null,
                    propertyId: item.propertyId,
                    subPropertyId: assignedSubPropertyId,
                    customerName,
                    customerPhone: encryptedPhone,
                    customerEmail: encryptedEmail,
                    numGuests: item.numGuests,
                    numKids: item.numKids,
                    numPets: item.numPets,
                    numCottages: item.numCottages,
                    checkInDate: checkIn,
                    checkOutDate: checkOut,
                    numNights,
                    nightlyRate: item.nightlyRate,
                    basePrice: item.basePrice,
                    extraPersonCharge: item.extraPersonCharge,
                    extraAdultCharge: item.extraAdultCharge,
                    extraKidsCharge: item.extraKidsCharge,
                    gstAmount: item.gstAmount,
                    totalAmount: item.totalAmount,
                    advanceAmount: item.advanceAmount,
                    balanceAmount: item.balanceAmount,
                    securityDeposit: item.securityDeposit !== null
                        ? item.securityDeposit
                        : (isAmara ? AMARA_DEPOSIT_PER_ROOM * item.numCottages : 3000),
                    advancePaid: true,
                    advanceMethod: `${gatewayLabel}: ${gatewayTxnId}`,
                    advancePaidAt: new Date(),
                    source: item.source || "website",
                    bookedVia: item.bookedVia || null,
                    couponId,
                    discountAmount,
                    specialDiscount: item.specialDiscount || 0,
                    addons: item.addons ?? null,
                },
                include: { property: { include: { pricing: true } }, subProperty: { include: { pricing: true } }, coupon: true },
            });

            if (couponId) {
                await tx.couponUsage.create({
                    data: {
                        couponId,
                        bookingRef,
                        customerName,
                        discountSaved: discountAmount,
                    },
                });
            }

            results.push(created);
        }

        return results;
    }, { isolationLevel: "Serializable" });

    const bookingRefs = createdBookings.map((b) => b.bookingRef);
    const bookingIds = createdBookings.map((b) => b.id);
    const primaryRef = bookingRefs[0];
    const successData = buildSuccessSummary(createdBookings, p, gatewayTxnId);

    // Update pending payment status & full multi-ref metadata BEFORE notifications (idempotency guard)
    const updatedPayload = {
        ...p,
        createdBookingRefs: bookingRefs,
        createdBookingIds: bookingIds,
        successSummary: successData,
    };
    await prisma.pendingDdPayment.update({
        where: { id: pendingRecord.id },
        data: {
            status: claimedBy === "webhook" ? "webhook_fulfilled" : "fulfilled",
            razorpayPaymentId: gatewayTxnId,
            createdBookingRef: primaryRef,
            bookingPayload: updatedPayload,
        },
    });

    // Attach pre-staged Guest ID proofs (single or cloned across N bookings)
    if (p.guestIdRecordId || p.guestIdRecordIds) {
        await attachOrCloneGuestIds(p.guestIdRecordIds || p.guestIdRecordId, bookingIds).catch((err) =>
            console.error(`[Stay Fulfill] Guest ID attach error for ${primaryRef}:`, err)
        );
    }

    // Release temporary holds now that confirmed bookings exist
    const holdIds = getHoldSessionIds(p);
    if (holdIds.length > 0) {
        await prisma.bookingHold.deleteMany({ where: { sessionId: { in: holdIds } } }).catch(() => {});
    }

    // Fire-and-forget Email, WhatsApp, Owner PDF notifications
    for (const booking of createdBookings) {
        dispatchStayBookingNotifications(booking, customerPhone, customerEmail);
    }

    return {
        bookingRef: primaryRef,
        bookingRefs,
        bookingIds,
        successData,
    };
}
