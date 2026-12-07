export type StayMode = "night" | "one_day";
export type DayMealPlan = "with_lunch" | "without_food";

export const ONE_DAY_CHECKIN_TIME = "11:00 AM";
export const ONE_DAY_CHECKOUT_TIME = "8:00 PM";
export const ONE_DAY_BANNER_TITLE = "One day stay — 11 am to 8 pm";
export const ONE_DAY_WRITEUP =
    "Full-day private stay from 11:00 AM to 8:00 PM (same-day check-in & check-out). Not available on Saturdays or prime/price-overridden dates.";

export interface StayTypeAddon {
    name: "Stay Type";
    stayType: "one_day";
    mealPlan: DayMealPlan;
    checkInTime: string;
    checkOutTime: string;
    isBamboosa?: boolean;
}

export interface StayBookingMeta {
    isOneDayStay: boolean;
    isBamboosa: boolean;
    mealPlan: DayMealPlan | null;
    foodIncluded: boolean;
    stayTypeBadge: "Night Stay" | "1 Day";
    showFoodBadge: boolean;
    foodBadge: "With Food" | "Without Food" | null;
    checkInTime: string;
    checkOutTime: string;
    checkInYmd: string;
    checkOutYmd: string;
    effectiveCheckOutYmd: string;
}

export interface OneDayLivePricingInput {
    weekday?: number;
    weekend?: number;
    extraAdult?: number;
    kidsPrice?: number;
}

export interface GetOneDayRatesParams {
    propertySlug: string;
    subSlug?: string | null;
    dayOfWeek: number;
    mealPlan: DayMealPlan;
    livePricing?: OneDayLivePricingInput;
}

export interface OneDayRates {
    basePrice: number;
    baseGuests: number;
    extraAdultPrice: number;
    kidsPrice: number;
    includesMeals: boolean;
    isBamboosa: boolean;
}

export interface OneDayGuestsBreakdownParams {
    adults: number;
    kids: number;
    baseGuestsPerUnit: number;
    unitCount: number;
    poolUnitsForBase: boolean;
    extraAdultRate: number;
    kidsRate: number;
}

export interface OneDayGuestsBreakdown {
    adultCharge: number;
    kidsCharge: number;
    includedGuests: number;
}

export interface AmbroseOneDayAllocationParams {
    villas: string[];
    totalAdults: number;
    totalKids: number;
    dayOfWeek: number;
    mealPlan: DayMealPlan;
    liveRatesByVilla?: Record<string, OneDayLivePricingInput>;
    customUnitBasePrice?: number | null;
}

export interface AmbroseOneDayVillaAllocation {
    villaName: string;
    roomTotal: number;
    extraAdultCharge: number;
    extraKidsCharge: number;
    adultsAssigned: number;
    kidsAssigned: number;
    extraAdultsCount: number;
    extraKidsCount: number;
    rates: OneDayRates;
}

export interface AmbroseOneDayAllocationResult {
    perVilla: AmbroseOneDayVillaAllocation[];
    roomTotal: number;
    extraAdultTotal: number;
    extraKidsTotal: number;
}

/**
 * Formats a Date in local calendar time as YYYY-MM-DD.
 */
export function formatYmdLocal(d: Date): string {
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return "";
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

/**
 * Adds a signed day offset to a YYYY-MM-DD string using noon local time to avoid DST/UTC shifts.
 */
export function addDaysToYmd(ymd: string, days: number): string {
    const clean = String(ymd || "").trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
        const dt = new Date(`${clean}T12:00:00`);
        if (Number.isNaN(dt.getTime())) return "";
        dt.setDate(dt.getDate() + days);
        return formatYmdLocal(dt);
    }
    const parsed = new Date(ymd);
    if (Number.isNaN(parsed.getTime())) return "";
    parsed.setDate(parsed.getDate() + days);
    return formatYmdLocal(parsed);
}

/**
 * Returns true if the given YYYY-MM-DD date falls on a Saturday.
 */
export function isSaturdayYmd(ymd: string): boolean {
    const clean = String(ymd || "").trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
    return new Date(`${clean}T12:00:00`).getDay() === 6;
}

/**
 * Checks whether any provided property/villa identifier refers to Bamboosa.
 */
export function isBamboosaIdentifier(...parts: Array<string | null | undefined>): boolean {
    return parts.some((part) => typeof part === "string" && part.toLowerCase().includes("bamboosa"));
}

/**
 * Returns true for properties/villas that allow toggling between "with_lunch" and "without_food" on 1-day stays.
 */
export function supportsDayMealPlanToggle(
    propertySlugOrId: string,
    subSlugOrVillaId?: string | null
): boolean {
    const prop = String(propertySlugOrId || "").trim().toLowerCase();
    const sub = String(subSlugOrVillaId || "").trim().toLowerCase();
    const propNorm = prop.replace(/\s+/g, "-");

    if (propNorm === "amstel-nest" || prop.includes("amstel")) {
        return true;
    }

    if (propNorm === "ambrose" || prop.includes("ambrose")) {
        return !isBamboosaIdentifier(prop, sub);
    }

    return false;
}

/**
 * Safely normalizes booking addons across null, JSON strings, single objects, and nested transfer arrays.
 */
export function normalizeAddonsList(addons: unknown): any[] {
    if (addons === null || addons === undefined) return [];

    if (typeof addons === "string") {
        const trimmed = addons.trim();
        if (!trimmed) return [];
        try {
            const parsed: unknown = JSON.parse(trimmed);
            return normalizeAddonsList(parsed);
        } catch {
            return [];
        }
    }

    if (Array.isArray(addons)) {
        const result: any[] = [];
        for (const item of addons) {
            if (item === null || item === undefined) continue;
            if (Array.isArray(item)) {
                result.push(...normalizeAddonsList(item));
            } else if (typeof item === "string") {
                const t = item.trim();
                if (!t) continue;
                if (t.startsWith("[") || t.startsWith("{")) {
                    result.push(...normalizeAddonsList(t));
                } else {
                    result.push(item);
                }
            } else if (typeof item === "object") {
                result.push(item);
            }
        }
        return result;
    }

    if (typeof addons === "object") {
        return [addons];
    }

    return [];
}

/**
 * Builds the canonical Stay Type addon stored on 1-day stay bookings (without any price key).
 */
export function buildStayTypeAddon(mealPlan: DayMealPlan, isBamboosa = false): StayTypeAddon {
    return {
        name: "Stay Type" as const,
        stayType: "one_day" as const,
        mealPlan: (isBamboosa ? "with_lunch" : mealPlan) as DayMealPlan,
        checkInTime: ONE_DAY_CHECKIN_TIME,
        checkOutTime: ONE_DAY_CHECKOUT_TIME,
        ...(isBamboosa ? { isBamboosa: true } : {}),
    };
}

function toYmd(dateInput: unknown): string {
    if (!dateInput) return "";
    if (dateInput instanceof Date) {
        return formatYmdLocal(dateInput);
    }
    if (typeof dateInput === "string") {
        const trimmed = dateInput.trim();
        if (!trimmed) return "";
        if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
            return trimmed.slice(0, 10);
        }
        const dmyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
        if (dmyMatch) {
            const [, dd, mm, yyyy] = dmyMatch;
            return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
        }
        const parsed = new Date(trimmed);
        if (!Number.isNaN(parsed.getTime())) {
            return formatYmdLocal(parsed);
        }
    }
    return "";
}

/**
 * Extracts normalized 1-day vs Night Stay metadata, badge flags, timings, and dates from any booking shape.
 */
export function getStayMetaFromBooking(booking: any, contextName?: string): StayBookingMeta {
    const raw = booking?.rawBooking ?? booking ?? {};
    const addons = normalizeAddonsList(booking?.addons ?? raw?.addons);
    const stayDisplay = booking?.stayDisplay ?? raw?.stayDisplay ?? null;

    const stayTypeAddon = [...addons]
        .reverse()
        .find((a: any) => a && (a.name === "Stay Type" || typeof a.stayType === "string"));

    const checkInYmd = toYmd(
        booking?.rawCheckInDate ??
            booking?.checkInRaw ??
            booking?.checkInDate ??
            raw?.checkInDate ??
            stayDisplay?.checkInYmd
    );
    const checkOutYmd = toYmd(
        booking?.rawCheckOutDate ??
            booking?.checkOutRaw ??
            booking?.checkOutDate ??
            raw?.checkOutDate ??
            stayDisplay?.checkOutYmd ??
            stayDisplay?.effectiveCheckOutYmd
    );

    const sameDayDates = Boolean(checkInYmd && checkOutYmd && checkInYmd === checkOutYmd);
    const addonSaysOneDay =
        stayTypeAddon?.stayType === "one_day" || stayTypeAddon?.stayMode === "one_day";
    const stayDisplaySaysOneDay =
        stayDisplay?.isOneDayStay === true ||
        stayDisplay?.stayType === "one_day" ||
        stayDisplay?.stayMode === "one_day" ||
        stayDisplay?.stayTypeBadge === "1 Day";
    const directSaysOneDay =
        booking?.isOneDayStay === true ||
        booking?.stayType === "one_day" ||
        raw?.isOneDayStay === true ||
        raw?.stayType === "one_day";

    const isOneDayStay = Boolean(
        addonSaysOneDay || stayDisplaySaysOneDay || directSaysOneDay || sameDayDates
    );

    const propObj = booking?.property && typeof booking.property === "object" ? booking.property : raw?.property;
    const subObj =
        booking?.subProperty && typeof booking.subProperty === "object" ? booking.subProperty : raw?.subProperty;

    const isBamboosa = Boolean(
        stayTypeAddon?.isBamboosa === true ||
            stayDisplay?.isBamboosa === true ||
            isBamboosaIdentifier(
                subObj?.slug,
                subObj?.name,
                typeof booking?.subProperty === "string" ? booking.subProperty : null,
                propObj?.slug,
                propObj?.name,
                typeof booking?.property === "string" ? booking.property : null,
                booking?.parentProperty,
                booking?.assignedUnit,
                raw?.assignedUnit,
                booking?.villaName,
                raw?.villaName,
                booking?.subPropertyName,
                booking?.roomType,
                booking?.location,
                raw?.location,
                contextName,
                stayTypeAddon?.villaName,
                stayTypeAddon?.subSlug
            )
    );

    const propHint = String(
        propObj?.slug ??
            propObj?.name ??
            (typeof booking?.property === "string" ? booking.property : "") ??
            booking?.parentProperty ??
            booking?.location ??
            contextName ??
            ""
    );
    const subHint = String(
        subObj?.slug ??
            subObj?.name ??
            (typeof booking?.subProperty === "string" ? booking.subProperty : "") ??
            booking?.subPropertyName ??
            booking?.villaName ??
            booking?.assignedUnit ??
            booking?.roomType ??
            ""
    );

    const defaultNightCheckInTime =
        propObj?.checkInTime || stayDisplay?.checkInTime || "1:00 PM";
    const defaultNightCheckOutTime =
        propObj?.checkOutTime || stayDisplay?.checkOutTime || "10:00 AM";

    if (!isOneDayStay) {
        const foodIncluded = Boolean(
            stayDisplay?.foodIncluded ?? propObj?.foodIncluded ?? false
        );
        return {
            isOneDayStay: false,
            isBamboosa,
            mealPlan: null,
            foodIncluded,
            stayTypeBadge: "Night Stay",
            showFoodBadge: false,
            foodBadge: null,
            checkInTime: defaultNightCheckInTime,
            checkOutTime: defaultNightCheckOutTime,
            checkInYmd,
            checkOutYmd,
            effectiveCheckOutYmd: checkOutYmd,
        };
    }

    if (isBamboosa) {
        return {
            isOneDayStay: true,
            isBamboosa: true,
            mealPlan: "with_lunch",
            foodIncluded: true,
            stayTypeBadge: "1 Day",
            showFoodBadge: false,
            foodBadge: null,
            checkInTime: ONE_DAY_CHECKIN_TIME,
            checkOutTime: ONE_DAY_CHECKOUT_TIME,
            checkInYmd,
            checkOutYmd,
            effectiveCheckOutYmd: checkInYmd,
        };
    }

    let resolvedMealPlan: DayMealPlan;
    if (stayTypeAddon?.mealPlan === "with_lunch" || stayTypeAddon?.mealPlan === "without_food") {
        resolvedMealPlan = stayTypeAddon.mealPlan;
    } else if (typeof stayTypeAddon?.foodIncluded === "boolean") {
        resolvedMealPlan = stayTypeAddon.foodIncluded ? "with_lunch" : "without_food";
    } else if (typeof stayTypeAddon?.includesMeals === "boolean") {
        resolvedMealPlan = stayTypeAddon.includesMeals ? "with_lunch" : "without_food";
    } else if (stayDisplay?.mealPlan === "with_lunch" || stayDisplay?.mealPlan === "without_food") {
        resolvedMealPlan = stayDisplay.mealPlan;
    } else if (typeof stayDisplay?.foodIncluded === "boolean") {
        resolvedMealPlan = stayDisplay.foodIncluded ? "with_lunch" : "without_food";
    } else if (stayDisplay?.foodBadge === "With Food") {
        resolvedMealPlan = "with_lunch";
    } else if (stayDisplay?.foodBadge === "Without Food") {
        resolvedMealPlan = "without_food";
    } else if (supportsDayMealPlanToggle(propHint, subHint)) {
        const hasFoodPref = addons.some(
            (a: any) =>
                a &&
                a.name === "Food Preference" &&
                (a.count === undefined || Number(a.count) > 0)
        );
        resolvedMealPlan = hasFoodPref ? "with_lunch" : "without_food";
    } else {
        resolvedMealPlan = "without_food";
    }

    const foodIncluded = resolvedMealPlan === "with_lunch";

    return {
        isOneDayStay: true,
        isBamboosa: false,
        mealPlan: resolvedMealPlan,
        foodIncluded,
        stayTypeBadge: "1 Day",
        showFoodBadge: true,
        foodBadge: foodIncluded ? "With Food" : "Without Food",
        checkInTime: ONE_DAY_CHECKIN_TIME,
        checkOutTime: ONE_DAY_CHECKOUT_TIME,
        checkInYmd,
        checkOutYmd,
        effectiveCheckOutYmd: checkInYmd,
    };
}

/**
 * Returns exact 1-day stay base & extra guest rates for a property/sub-property, day of week, and meal plan.
 */
export function getOneDayRates({
    propertySlug,
    subSlug,
    dayOfWeek,
    mealPlan,
    livePricing,
}: GetOneDayRatesParams): OneDayRates {
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 5 || dayOfWeek === 6;
    const withFood = mealPlan === "with_lunch";
    const prop = String(propertySlug || "").trim().toLowerCase().replace(/\s+/g, "-");
    const sub = String(subSlug || "").trim().toLowerCase().replace(/\s+/g, "-");

    if (prop === "amstel-nest" || prop.includes("amstel")) {
        if (sub.includes("family")) {
            return {
                basePrice: isWeekend ? (withFood ? 9000 : 7000) : withFood ? 8000 : 6000,
                baseGuests: 4,
                extraAdultPrice: withFood ? 1500 : 1200,
                kidsPrice: 500,
                includesMeals: withFood,
                isBamboosa: false,
            };
        }
        return {
            basePrice: isWeekend ? (withFood ? 5000 : 4000) : withFood ? 4000 : 3000,
            baseGuests: 2,
            extraAdultPrice: withFood ? 1500 : 1200,
            kidsPrice: 500,
            includesMeals: withFood,
            isBamboosa: false,
        };
    }

    if (prop === "ambrose" || prop.includes("ambrose")) {
        if (isBamboosaIdentifier(sub)) {
            return {
                basePrice: isWeekend
                    ? livePricing?.weekend || 11500
                    : livePricing?.weekday || 10500,
                baseGuests: 4,
                extraAdultPrice: livePricing?.extraAdult || 2000,
                kidsPrice: livePricing?.kidsPrice || 1000,
                includesMeals: true,
                isBamboosa: true,
            };
        }
        return {
            basePrice: isWeekend ? (withFood ? 5500 : 4500) : withFood ? 4500 : 3500,
            baseGuests: 2,
            extraAdultPrice: withFood ? 1500 : 1200,
            kidsPrice: 500,
            includesMeals: withFood,
            isBamboosa: false,
        };
    }

    if (prop === "la-paraiso" || prop.includes("paraiso")) {
        return {
            basePrice: isWeekend ? 5500 : 4000,
            baseGuests: 2,
            extraAdultPrice: 1000,
            kidsPrice: 500,
            includesMeals: false,
            isBamboosa: false,
        };
    }

    if (prop === "heavenly-villa" || prop.includes("heavenly")) {
        return {
            basePrice: isWeekend
                ? livePricing?.weekend || 4950
                : livePricing?.weekday || 3950,
            baseGuests: 2,
            extraAdultPrice: livePricing?.extraAdult || 800,
            kidsPrice: livePricing?.kidsPrice || 500,
            includesMeals: false,
            isBamboosa: false,
        };
    }

    if (prop === "mount-view" || prop.includes("mount")) {
        return {
            basePrice: isWeekend
                ? livePricing?.weekend || 4000
                : livePricing?.weekday || 3000,
            baseGuests: 2,
            extraAdultPrice: livePricing?.extraAdult || 800,
            kidsPrice: livePricing?.kidsPrice || 500,
            includesMeals: false,
            isBamboosa: false,
        };
    }

    if (prop === "hill-view" || prop.includes("hill")) {
        return {
            basePrice: isWeekend
                ? livePricing?.weekend || 3000
                : livePricing?.weekday || 2000,
            baseGuests: 2,
            extraAdultPrice: livePricing?.extraAdult || 600,
            kidsPrice: livePricing?.kidsPrice || 400,
            includesMeals: false,
            isBamboosa: false,
        };
    }

    return {
        basePrice: isWeekend ? livePricing?.weekend || 0 : livePricing?.weekday || 0,
        baseGuests: 2,
        extraAdultPrice: livePricing?.extraAdult || 0,
        kidsPrice: livePricing?.kidsPrice || 0,
        includesMeals: false,
        isBamboosa: false,
    };
}

/**
 * Computes extra adult/kids charges for 1-day stays with optional pooling of base guest slots across units.
 */
export function calculateOneDayGuestsBreakdown({
    adults,
    kids,
    baseGuestsPerUnit,
    unitCount,
    poolUnitsForBase,
    extraAdultRate,
    kidsRate,
}: OneDayGuestsBreakdownParams): OneDayGuestsBreakdown {
    const safeAdults = Math.max(0, adults || 0);
    const safeKids = Math.max(0, kids || 0);
    const safeBase = Math.max(0, baseGuestsPerUnit || 0);
    const units = Math.max(1, Math.floor(unitCount || 1));

    if (poolUnitsForBase) {
        const included = safeBase * units;
        const extraAdults = Math.max(0, safeAdults - included);
        const freeKidsSlots = Math.max(0, included - safeAdults);
        const extraKids = Math.max(0, safeKids - freeKidsSlots);
        return {
            adultCharge: extraAdults * extraAdultRate,
            kidsCharge: extraKids * kidsRate,
            includedGuests: included,
        };
    }

    const extraAdultsPerUnit = Math.max(0, safeAdults - safeBase);
    const freeKidsSlotsPerUnit = Math.max(0, safeBase - safeAdults);
    const extraKidsPerUnit = Math.max(0, safeKids - freeKidsSlotsPerUnit);

    return {
        adultCharge: extraAdultsPerUnit * extraAdultRate * units,
        kidsCharge: extraKidsPerUnit * kidsRate * units,
        includedGuests: safeBase * units,
    };
}

function findLiveRatesForVilla(
    liveRatesByVilla: Record<string, OneDayLivePricingInput> | undefined,
    villaName: string
): OneDayLivePricingInput | undefined {
    if (!liveRatesByVilla) return undefined;
    if (liveRatesByVilla[villaName]) return liveRatesByVilla[villaName];
    const lower = villaName.toLowerCase();
    const upper = villaName.toUpperCase();
    if (liveRatesByVilla[lower]) return liveRatesByVilla[lower];
    if (liveRatesByVilla[upper]) return liveRatesByVilla[upper];
    if (liveRatesByVilla[`Ambrose/${upper}`]) return liveRatesByVilla[`Ambrose/${upper}`];

    for (const [key, val] of Object.entries(liveRatesByVilla)) {
        const kLower = key.toLowerCase();
        if (kLower === lower || kLower.endsWith(`/${lower}`)) {
            return val;
        }
    }
    return undefined;
}

/**
 * Deterministically allocates adults & kids across multiple Ambrose villas for 1-day stays.
 */
export function allocateAmbroseOneDayGuests({
    villas,
    totalAdults,
    totalKids,
    dayOfWeek,
    mealPlan,
    liveRatesByVilla,
    customUnitBasePrice,
}: AmbroseOneDayAllocationParams): AmbroseOneDayAllocationResult {
    if (!Array.isArray(villas) || villas.length === 0) {
        return {
            perVilla: [],
            roomTotal: 0,
            extraAdultTotal: 0,
            extraKidsTotal: 0,
        };
    }

    const hasCustomBase =
        typeof customUnitBasePrice === "number" && Number.isFinite(customUnitBasePrice);

    const entries = villas.map((villaName, idx) => {
        const rates = getOneDayRates({
            propertySlug: "ambrose",
            subSlug: villaName,
            dayOfWeek,
            mealPlan,
            livePricing: findLiveRatesForVilla(liveRatesByVilla, villaName),
        });
        return {
            idx,
            villaName,
            rates,
            roomTotal: hasCustomBase ? (customUnitBasePrice as number) : rates.basePrice,
            adultsAssigned: 0,
            kidsAssigned: 0,
        };
    });

    // 1. Distribute 1 adult per villa per round up to each villa's base guests (4 Bamboosa, 2 others)
    let remainingAdults = Math.max(0, Math.floor(totalAdults || 0));
    while (remainingAdults > 0) {
        let addedInPass = false;
        for (const entry of entries) {
            if (remainingAdults <= 0) break;
            if (entry.adultsAssigned < entry.rates.baseGuests) {
                entry.adultsAssigned += 1;
                remainingAdults -= 1;
                addedInPass = true;
            }
        }
        if (!addedInPass) break;
    }

    // 2. Distribute extra adults sorted by extraAdultPrice ascending (round-robin across tied cheapest villas)
    if (remainingAdults > 0) {
        const sortedByAdult = [...entries].sort(
            (a, b) => a.rates.extraAdultPrice - b.rates.extraAdultPrice || a.idx - b.idx
        );
        const minAdultRate = sortedByAdult[0].rates.extraAdultPrice;
        const cheapestAdultVillas = sortedByAdult.filter(
            (e) => e.rates.extraAdultPrice === minAdultRate
        );
        let cursor = 0;
        while (remainingAdults > 0) {
            cheapestAdultVillas[cursor % cheapestAdultVillas.length].adultsAssigned += 1;
            remainingAdults -= 1;
            cursor += 1;
        }
    }

    // 3. Fill each villa's unused base slots with kids
    let remainingKids = Math.max(0, Math.floor(totalKids || 0));
    for (const entry of entries) {
        if (remainingKids <= 0) break;
        const unusedBaseSlots = Math.max(0, entry.rates.baseGuests - entry.adultsAssigned);
        if (unusedBaseSlots > 0) {
            const kidsHere = Math.min(remainingKids, unusedBaseSlots);
            entry.kidsAssigned += kidsHere;
            remainingKids -= kidsHere;
        }
    }

    // 4. Distribute remaining kids sorted by kidsPrice ascending (round-robin across tied cheapest villas)
    if (remainingKids > 0) {
        const sortedByKids = [...entries].sort(
            (a, b) => a.rates.kidsPrice - b.rates.kidsPrice || a.idx - b.idx
        );
        const minKidsRate = sortedByKids[0].rates.kidsPrice;
        const cheapestKidsVillas = sortedByKids.filter(
            (e) => e.rates.kidsPrice === minKidsRate
        );
        let cursor = 0;
        while (remainingKids > 0) {
            cheapestKidsVillas[cursor % cheapestKidsVillas.length].kidsAssigned += 1;
            remainingKids -= 1;
            cursor += 1;
        }
    }

    let roomTotal = 0;
    let extraAdultTotal = 0;
    let extraKidsTotal = 0;

    const perVilla: AmbroseOneDayVillaAllocation[] = entries.map((entry) => {
        const extraAdultsCount = Math.max(0, entry.adultsAssigned - entry.rates.baseGuests);
        const freeKidsSlots = Math.max(0, entry.rates.baseGuests - entry.adultsAssigned);
        const extraKidsCount = Math.max(0, entry.kidsAssigned - freeKidsSlots);
        const extraAdultCharge = extraAdultsCount * entry.rates.extraAdultPrice;
        const extraKidsCharge = extraKidsCount * entry.rates.kidsPrice;

        roomTotal += entry.roomTotal;
        extraAdultTotal += extraAdultCharge;
        extraKidsTotal += extraKidsCharge;

        return {
            villaName: entry.villaName,
            roomTotal: entry.roomTotal,
            extraAdultCharge,
            extraKidsCharge,
            adultsAssigned: entry.adultsAssigned,
            kidsAssigned: entry.kidsAssigned,
            extraAdultsCount,
            extraKidsCount,
            rates: entry.rates,
        };
    });

    return {
        perVilla,
        roomTotal,
        extraAdultTotal,
        extraKidsTotal,
    };
}
