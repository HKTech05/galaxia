import prisma from "./prisma";

export const AMARA_PROPERTY_SLUG = "amara-farms";
export const AMARA_COUPLE_SLUG = "amaracouple";
export const AMARA_FAMILY_SLUG = "amarafamily";

export const AMARA_PET_CHARGE = 500;
export const AMARA_DEPOSIT_PER_ROOM = 2000;
export const AMARA_DEFAULT_WEEKDAY_PP = 1200;
export const AMARA_DEFAULT_WEEKEND_PP = 1800;
export const AMARA_DEFAULT_KID_PP = 800;
export const AMARA_GST_RATE = 0.05;

export interface AmaraRoomLimits {
    minTotalPerRoom: number;
    maxAdultsPerRoom: number;
    maxKidsPerRoom: number;
    maxTotalPerRoom: number;
    label: string;
}

export function getAmaraRoomLimits(subSlug?: string | null): AmaraRoomLimits {
    if ((subSlug || "").toLowerCase() === AMARA_FAMILY_SLUG) {
        return {
            minTotalPerRoom: 4,
            maxAdultsPerRoom: 6,
            maxKidsPerRoom: 4,
            maxTotalPerRoom: 7,
            label: "Family Room",
        };
    }
    return {
        minTotalPerRoom: 2,
        maxAdultsPerRoom: 3,
        maxKidsPerRoom: 3,
        maxTotalPerRoom: 4,
        label: "Couple Room",
    };
}

export function formatAmaraYmd(d: Date): string {
    if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
        return d.toISOString().slice(0, 10);
    }
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function stepYmdDates(checkInYmd: string, checkOutYmd: string): string[] {
    const dates: string[] = [];
    const cur = new Date(checkInYmd + "T12:00:00Z");
    const end = new Date(checkOutYmd + "T12:00:00Z");
    while (cur < end) {
        dates.push(cur.toISOString().slice(0, 10));
        cur.setUTCDate(cur.getUTCDate() + 1);
    }
    return dates.length > 0 ? dates : [checkInYmd];
}

export async function isAmaraProperty(txOrPrisma: any, propertyId?: number | null): Promise<boolean> {
    if (!propertyId || isNaN(propertyId)) return false;
    const prop = await txOrPrisma.property.findUnique({
        where: { id: propertyId },
        select: { slug: true },
    });
    return prop?.slug === AMARA_PROPERTY_SLUG;
}

export function getAmaraBillableCounts(adults: number, kids: number, minBaseGuests: number) {
    const safeAdults = Math.max(0, adults || 0);
    const safeKids = Math.max(0, kids || 0);
    const billableAdults = Math.max(minBaseGuests, safeAdults);
    const freeKidSlots = Math.max(0, minBaseGuests - safeAdults);
    const billableKids = Math.max(0, safeKids - freeKidSlots);
    return { billableAdults, freeKidSlots, billableKids };
}

export function validateAmaraGuestCapacity(
    subSlug: string | null | undefined,
    adults: number,
    kids: number,
    numRooms: number
): { valid: boolean; error?: string } {
    const rooms = Math.max(1, numRooms || 1);
    const limits = getAmaraRoomLimits(subSlug);
    const totalGuests = adults + kids;

    if (adults < 1) {
        return { valid: false, error: `At least 1 adult is required for ${limits.label}.` };
    }
    if (adults > limits.maxAdultsPerRoom * rooms) {
        return { valid: false, error: `Maximum ${limits.maxAdultsPerRoom * rooms} adults allowed for ${rooms} ${limits.label}${rooms > 1 ? "s" : ""}.` };
    }
    if (kids > limits.maxKidsPerRoom * rooms) {
        return { valid: false, error: `Maximum ${limits.maxKidsPerRoom * rooms} kids allowed for ${rooms} ${limits.label}${rooms > 1 ? "s" : ""}.` };
    }
    if (totalGuests > limits.maxTotalPerRoom * rooms) {
        return { valid: false, error: `Maximum ${limits.maxTotalPerRoom * rooms} total guests allowed for ${rooms} ${limits.label}${rooms > 1 ? "s" : ""}.` };
    }
    return { valid: true };
}

export function getAmaraNightRates(
    pricingRows: any[],
    dateYmd: string,
    subPropertyId?: number | null,
    subSlug?: string | null
): { adultRate: number; kidRate: number; minRoomRate: number; dayType: "weekday" | "weekend" } {
    const dow = new Date(dateYmd + "T12:00:00Z").getUTCDay();
    // Weekend = Fri (5), Sat (6), Sun (0); Weekdays = Mon-Thu (no separate Saturday tier)
    const dayType: "weekday" | "weekend" = (dow === 5 || dow === 6 || dow === 0) ? "weekend" : "weekday";
    const limits = getAmaraRoomLimits(subSlug);
    const defaultAdult = dayType === "weekend" ? AMARA_DEFAULT_WEEKEND_PP : AMARA_DEFAULT_WEEKDAY_PP;

    const activeRows = (pricingRows || []).filter((r: any) => r.isActive !== false);
    const subOverride = activeRows.find((r: any) =>
        r.overrideDate && new Date(r.overrideDate).toISOString().slice(0, 10) === dateYmd &&
        (subPropertyId ? r.subPropertyId === subPropertyId : false)
    );
    const parentOverride = activeRows.find((r: any) =>
        r.overrideDate && new Date(r.overrideDate).toISOString().slice(0, 10) === dateYmd &&
        r.subPropertyId === null
    );
    const override = subOverride || parentOverride;
    if (override) {
        const adultRate = override.extraAdultPrice > 0
            ? override.extraAdultPrice
            : Math.round((override.basePrice || defaultAdult * limits.minTotalPerRoom) / limits.minTotalPerRoom);
        const kidRate = override.kidsPrice > 0 ? override.kidsPrice : AMARA_DEFAULT_KID_PP;
        const minRoomRate = override.basePrice > 0 ? override.basePrice : adultRate * limits.minTotalPerRoom;
        return { adultRate, kidRate, minRoomRate, dayType };
    }

    const subBase = activeRows.find((r: any) => !r.overrideDate && r.dayType === dayType && (subPropertyId ? r.subPropertyId === subPropertyId : false));
    const parentBase = activeRows.find((r: any) => !r.overrideDate && r.dayType === dayType && r.subPropertyId === null);
    const row = subBase || parentBase;

    const adultRate = row?.extraAdultPrice > 0 ? row.extraAdultPrice : defaultAdult;
    const kidRate = row?.kidsPrice > 0 ? row.kidsPrice : AMARA_DEFAULT_KID_PP;
    const minRoomRate = row?.basePrice > 0 ? row.basePrice : adultRate * limits.minTotalPerRoom;
    return { adultRate, kidRate, minRoomRate, dayType };
}

export function calculateAmaraSubtotal(params: {
    pricingRows: any[];
    subPropertyId?: number | null;
    subSlug?: string | null;
    checkInYmd: string;
    checkOutYmd: string;
    numGuests: number;
    numKids: number;
    numPets: number;
    numCottages?: number;
    addonsTotal?: number;
}) {
    const nights = stepYmdDates(params.checkInYmd, params.checkOutYmd);
    const limits = getAmaraRoomLimits(params.subSlug);
    const minBase = limits.minTotalPerRoom * Math.max(1, params.numCottages || 1);
    const { billableAdults, billableKids } = getAmaraBillableCounts(params.numGuests || 0, params.numKids || 0, minBase);
    let adultTotal = 0;
    let kidsTotal = 0;
    for (const dateStr of nights) {
        const { adultRate, kidRate } = getAmaraNightRates(params.pricingRows, dateStr, params.subPropertyId, params.subSlug);
        adultTotal += billableAdults * adultRate;
        kidsTotal += billableKids * kidRate;
    }
    const petCharges = (params.numPets || 0) * AMARA_PET_CHARGE;
    const addonsTotal = params.addonsTotal || 0;
    const preDiscountSubtotal = adultTotal + kidsTotal + petCharges + addonsTotal;
    const numNights = nights.length;
    const nightlyRate = numNights > 0 ? Math.round(adultTotal / numNights) : adultTotal;
    return {
        numNights,
        adultTotal,
        kidsTotal,
        petCharges,
        addonsTotal,
        preDiscountSubtotal,
        nightlyRate,
    };
}

/**
 * Capacity-aware availability & block check for Amara Farms.
 * Supports multi-room selection (1 or 2 rooms) and respects BlockedDate.numUnits.
 */
export async function checkAmaraAvailability(
    tx: any,
    propertyId: number,
    subPropertyId: number | null,
    checkIn: Date,
    checkOut: Date,
    numRooms: number,
    excludeBookingId?: number
): Promise<number> {
    const subProperties = await tx.subProperty.findMany({
        where: { propertyId, isActive: true },
        orderBy: { displayOrder: "asc" },
        select: { id: true, unitCount: true, slug: true },
    });

    if (subProperties.length === 0) {
        throw new Error("PROPERTY_INACTIVE");
    }

    const ciYmd = formatAmaraYmd(checkIn);
    const coYmd = formatAmaraYmd(checkOut);
    const nights = stepYmdDates(ciYmd, coYmd);
    const requestedRooms = Math.max(1, numRooms || 1);

    const ciQuery = new Date(ciYmd + "T00:00:00.000Z");
    const coQuery = new Date(coYmd + "T00:00:00.000Z");

    const overlappingBookings = await tx.staycationBooking.findMany({
        where: {
            propertyId,
            status: { notIn: ["cancelled", "no_show", "transferred"] },
            ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
            checkInDate: { lt: coQuery },
            checkOutDate: { gt: ciQuery },
        },
        select: { id: true, subPropertyId: true, checkInDate: true, checkOutDate: true, numCottages: true },
    });

    const blockedInRange = await tx.blockedDate.findMany({
        where: {
            propertyId,
            blockedDate: { gte: ciQuery, lt: coQuery },
        },
        select: { blockedDate: true, subPropertyId: true, numUnits: true },
    });

    const candidates = subPropertyId
        ? subProperties.filter((sp: any) => sp.id === subPropertyId)
        : subProperties;

    if (subPropertyId && candidates.length === 0) {
        throw new Error("PROPERTY_INACTIVE");
    }

    for (const sp of candidates) {
        const spCapacity = sp.unitCount || 2;
        let allDaysFree = true;

        for (const dateStr of nights) {
            const bookedRooms = overlappingBookings
                .filter((b: any) => {
                    if (b.subPropertyId !== sp.id) return false;
                    const bIn = b.checkInDate.toISOString().slice(0, 10);
                    const bOut = b.checkOutDate.toISOString().slice(0, 10);
                    return bIn <= dateStr && dateStr < bOut;
                })
                .reduce((sum: number, b: any) => sum + (b.numCottages || 1), 0);

            const blockedRooms = blockedInRange
                .filter((bl: any) => bl.blockedDate.toISOString().slice(0, 10) === dateStr && (bl.subPropertyId === sp.id || bl.subPropertyId === null))
                .reduce((sum: number, bl: any) => sum + (bl.subPropertyId === null ? spCapacity : (bl.numUnits || 1)), 0);

            if (bookedRooms + blockedRooms + requestedRooms > spCapacity) {
                allDaysFree = false;
                break;
            }
        }

        if (allDaysFree) {
            return sp.id;
        }
    }

    throw new Error("DATE_CONFLICT");
}

export async function getAmaraBookedDates(
    propertyId: number,
    subPropertyId: number | null,
    start: Date,
    end: Date
) {
    const subProperties = await prisma.subProperty.findMany({
        where: { propertyId, isActive: true },
        select: { id: true, unitCount: true },
    });
    const totalCapacity = subProperties.reduce((sum, sp) => sum + (sp.unitCount || 2), 0) || 4;
    const targetCapacity = subPropertyId
        ? (subProperties.find((sp) => sp.id === subPropertyId)?.unitCount || 2)
        : totalCapacity;

    const bookings = await prisma.staycationBooking.findMany({
        where: {
            propertyId,
            ...(subPropertyId ? { subPropertyId } : {}),
            status: { notIn: ["cancelled", "no_show", "transferred"] },
            checkInDate: { lte: end },
            checkOutDate: { gte: start },
        },
        select: { checkInDate: true, checkOutDate: true, subPropertyId: true, numCottages: true },
    });

    const blockedEntries = await prisma.blockedDate.findMany({
        where: {
            propertyId,
            blockedDate: { gte: start, lte: end },
            ...(subPropertyId ? { OR: [{ subPropertyId }, { subPropertyId: null }] } : {}),
        },
        select: { blockedDate: true, subPropertyId: true, numUnits: true },
    });

    const dateCounts: Record<string, number> = {};
    for (const b of bookings) {
        const bStart = b.checkInDate.toISOString().slice(0, 10);
        const bEnd = b.checkOutDate.toISOString().slice(0, 10);
        for (const dateStr of stepYmdDates(bStart, bEnd)) {
            dateCounts[dateStr] = (dateCounts[dateStr] || 0) + (b.numCottages || 1);
        }
    }

    for (const bl of blockedEntries) {
        const dateStr = bl.blockedDate.toISOString().slice(0, 10);
        if (bl.subPropertyId === null) {
            dateCounts[dateStr] = (dateCounts[dateStr] || 0) + targetCapacity;
        } else {
            dateCounts[dateStr] = (dateCounts[dateStr] || 0) + (bl.numUnits || 1);
        }
    }

    const fullyBookedDates: string[] = [];
    for (const [dateStr, count] of Object.entries(dateCounts)) {
        if (count >= targetCapacity) {
            fullyBookedDates.push(dateStr);
        }
    }

    return { dates: fullyBookedDates, capacity: targetCapacity, dateCounts };
}

export async function createAmaraHold(
    propertyId: number,
    subPropertyId: number | null,
    checkIn: Date,
    checkOut: Date,
    requestedUnits: number
) {
    const ciYmd = formatAmaraYmd(checkIn);
    const coYmd = formatAmaraYmd(checkOut);
    const nights = stepYmdDates(ciYmd, coYmd);
    const unitsNeeded = Math.max(1, requestedUnits || 1);

    await prisma.bookingHold.deleteMany({
        where: { expiresAt: { lt: new Date() } },
    });

    const subProperties = await prisma.subProperty.findMany({
        where: { propertyId, isActive: true },
        select: { id: true, unitCount: true },
    });
    const totalCapacity = subProperties.reduce((sum, sp) => sum + (sp.unitCount || 2), 0) || 4;
    const targetCapacity = subPropertyId
        ? (subProperties.find((sp) => sp.id === subPropertyId)?.unitCount || 2)
        : totalCapacity;

    const ciQuery = new Date(ciYmd + "T00:00:00.000Z");
    const coQuery = new Date(coYmd + "T00:00:00.000Z");

    const bookings = await prisma.staycationBooking.findMany({
        where: {
            propertyId,
            ...(subPropertyId ? { subPropertyId } : {}),
            status: { notIn: ["cancelled", "no_show", "transferred"] },
            checkInDate: { lt: coQuery },
            checkOutDate: { gt: ciQuery },
        },
        select: { checkInDate: true, checkOutDate: true, numCottages: true },
    });

    const blocks = await prisma.blockedDate.findMany({
        where: {
            propertyId,
            blockedDate: { gte: ciQuery, lt: coQuery },
            ...(subPropertyId ? { OR: [{ subPropertyId }, { subPropertyId: null }] } : {}),
        },
        select: { blockedDate: true, subPropertyId: true, numUnits: true },
    });

    const holds = await prisma.bookingHold.findMany({
        where: {
            holdType: "staycation",
            propertyId,
            ...(subPropertyId ? { subPropertyId } : {}),
            checkIn: { lt: coQuery },
            checkOut: { gt: ciQuery },
            expiresAt: { gt: new Date() },
        },
        select: { checkIn: true, checkOut: true },
    });

    for (const dateStr of nights) {
        const bookedUnits = bookings
            .filter((b) => b.checkInDate.toISOString().slice(0, 10) <= dateStr && dateStr < b.checkOutDate.toISOString().slice(0, 10))
            .reduce((sum, b) => sum + (b.numCottages || 1), 0);

        const blockedUnits = blocks
            .filter((bl) => bl.blockedDate.toISOString().slice(0, 10) === dateStr)
            .reduce((sum, bl) => sum + (bl.subPropertyId === null ? targetCapacity : (bl.numUnits || 1)), 0);

        const heldUnits = holds
            .filter((h) => h.checkIn && h.checkOut && h.checkIn.toISOString().slice(0, 10) <= dateStr && dateStr < h.checkOut.toISOString().slice(0, 10))
            .length;

        if (bookedUnits + blockedUnits + heldUnits + unitsNeeded > targetCapacity) {
            return { conflict: true as const };
        }
    }

    const sessionId = `sh-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const expiresAt = new Date(Date.now() + 7 * 60 * 1000);
    const hold = await prisma.bookingHold.create({
        data: {
            holdType: "staycation",
            sessionId,
            propertyId,
            subPropertyId,
            checkIn: ciQuery,
            checkOut: coQuery,
            expiresAt,
        },
    });

    return { conflict: false as const, sessionId: hold.sessionId, expiresAt: hold.expiresAt };
}

export async function getAmaraPropertyAvailability(property: any, startDate: Date, endDate: Date) {
    const amaraSubs = await prisma.subProperty.findMany({
        where: { propertyId: property.id, isActive: true },
        orderBy: { displayOrder: "asc" },
        select: { id: true, isActive: true, name: true, slug: true, unitCount: true, maxPersons: true },
    });

    const bookings = await prisma.staycationBooking.findMany({
        where: {
            propertyId: property.id,
            status: { notIn: ["cancelled", "no_show", "transferred"] },
            checkInDate: { lte: endDate },
            checkOutDate: { gte: startDate },
        },
        select: { checkInDate: true, checkOutDate: true, subPropertyId: true, numCottages: true },
    });

    const blocked = await prisma.blockedDate.findMany({
        where: {
            propertyId: property.id,
            blockedDate: { gte: startDate, lte: endDate },
        },
    });

    const parentPricing = (property.pricing || []).filter((p: any) => !p.overrideDate);
    const weekdayPricing = parentPricing.find((p: any) => p.dayType === "weekday");
    const weekendPricing = parentPricing.find((p: any) => p.dayType === "weekend");

    const overrideRows = (property.pricing || []).filter((p: any) => p.overrideDate);
    const dateOverrides: Record<string, number> = {};
    const dateOverrideDetails: Record<string, any> = {};
    for (const o of overrideRows) {
        if (o.overrideDate) {
            const key = o.overrideDate.toISOString().split("T")[0];
            dateOverrides[key] = o.basePrice;
            dateOverrideDetails[key] = {
                price: o.basePrice,
                extraAdult: o.extraAdultPrice,
                kidsPrice: o.kidsPrice,
                personsLabel: o.personsLabel,
            };
        }
    }

    const subPropertyPricing: Record<number, any> = {};
    if (amaraSubs.length > 0) {
        const subIds = amaraSubs.map((sp) => sp.id);
        const subPricing = await prisma.propertyPricing.findMany({
            where: { subPropertyId: { in: subIds }, isActive: true },
        });
        for (const sp of amaraSubs) {
            const spPricing = subPricing.filter((p) => p.subPropertyId === sp.id);
            const spBase = spPricing.filter((p) => !p.overrideDate);
            const spOverrides = spPricing.filter((p) => p.overrideDate);
            const spWd = spBase.find((p) => p.dayType === "weekday");
            const spWe = spBase.find((p) => p.dayType === "weekend");
            const spDateOverrides: Record<string, number> = {};
            const spDateOverrideDetails: Record<string, any> = {};
            for (const o of spOverrides) {
                if (o.overrideDate) {
                    const key = o.overrideDate.toISOString().split("T")[0];
                    spDateOverrides[key] = o.basePrice;
                    spDateOverrideDetails[key] = {
                        price: o.basePrice,
                        extraAdult: o.extraAdultPrice,
                        kidsPrice: o.kidsPrice,
                        personsLabel: o.personsLabel,
                    };
                }
            }
            subPropertyPricing[sp.id] = {
                weekday: spWd ? { price: spWd.basePrice.toString(), extraAdult: spWd.extraAdultPrice, kidsPrice: spWd.kidsPrice, personsLabel: spWd.personsLabel } : null,
                weekend: spWe ? { price: spWe.basePrice.toString(), extraAdult: spWe.extraAdultPrice, kidsPrice: spWe.kidsPrice, personsLabel: spWe.personsLabel } : null,
                saturday: null,
                dateOverrides: spDateOverrides,
                dateOverrideDetails: spDateOverrideDetails,
            };
        }
    }

    return {
        isActive: property.isActive,
        isPerPerson: true,
        pricing: {
            weekday: weekdayPricing ? { price: weekdayPricing.basePrice.toString(), extraAdult: weekdayPricing.extraAdultPrice, kidsPrice: weekdayPricing.kidsPrice, personsLabel: weekdayPricing.personsLabel } : null,
            weekend: weekendPricing ? { price: weekendPricing.basePrice.toString(), extraAdult: weekendPricing.extraAdultPrice, kidsPrice: weekendPricing.kidsPrice, personsLabel: weekendPricing.personsLabel } : null,
            saturday: null,
            all: parentPricing,
            dateOverrides,
            dateOverrideDetails,
        },
        subPropertyPricing,
        subProperties: amaraSubs,
        bookings,
        blocked,
        configuration: property.configuration || {},
    };
}
