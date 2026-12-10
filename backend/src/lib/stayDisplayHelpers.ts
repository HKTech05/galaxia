/**
 * Single backend source of truth for Night Stay vs 1-Day Stay parsing,
 * display formatting, eligibility validation, and webhook addon preservation.
 */

export interface StayTypeAddonMeta {
    name: "Stay Type";
    stayType: "one_day";
    mealPlan?: "with_lunch" | "without_food";
    checkInTime?: string;
    checkOutTime?: string;
    isBamboosa?: boolean;
}

export interface StayDisplayInfo {
    isOneDayStay: boolean;
    isDayStay: boolean;
    stayType: "1 Day Stay" | "Night Stay";
    stayTypeBadge: "1 Day" | "Night Stay";
    isBamboosa: boolean;
    isAmara: boolean;
    isAmstel: boolean;
    isAmbrose: boolean;
    mealPlan: "with_lunch" | "without_food" | null;
    foodIncluded: boolean;
    showFoodBadge: boolean;
    foodBadge: "With Food" | "Without Food" | null;
    checkInTime: string;
    pdfCheckOutTime: string;
    portalCheckOutTime: string;
    effectiveCheckOutDate: Date | string;
    durationLabel: string;
    foodPreferenceDisplay: string | null;
    mealsBox: { title: string; body: string } | null;
    tcCheckInOutText: string;
    tcMealsItems: string[];
}

export interface OneDayEligibilityResult {
    valid: boolean;
    error?: string;
}

const IST_TIMEZONE = "Asia/Kolkata";
const ALWAYS_WITHOUT_FOOD_SLUGS = [
    "la-paraiso",
    "hill-view",
    "mount-view",
    "heavenly-villa",
];
const ALWAYS_WITHOUT_FOOD_NAMES = [
    "la paraiso",
    "hill view",
    "mount view",
    "heavenly villa",
];
const AMBROSE_SUB_KEYWORDS = [
    "take-1",
    "take 1",
    "alta",
    "santorini",
    "bamboosa",
    "cypress",
];

function isValidYmd(ymd: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
    const [year, month, day] = ymd.split("-").map(Number);
    const dt = new Date(Date.UTC(year, month - 1, day));
    return (
        !isNaN(dt.getTime()) &&
        dt.getUTCFullYear() === year &&
        dt.getUTCMonth() === month - 1 &&
        dt.getUTCDate() === day
    );
}

function isStayTypeEntry(entry: unknown): entry is Record<string, unknown> {
    if (!entry || typeof entry !== "object") return false;
    const a = entry as Record<string, unknown>;
    const stayType = String(a.stayType || "").trim().toLowerCase();
    if (
        stayType === "night" ||
        stayType === "night_stay" ||
        stayType === "overnight" ||
        a.isOneDayStay === false
    ) {
        return false;
    }
    return (
        String(a.name || "").trim().toLowerCase() === "stay type" ||
        stayType === "one_day" ||
        stayType === "1_day" ||
        stayType === "day_stay" ||
        stayType === "1 day stay" ||
        stayType === "one-day" ||
        stayType === "1-day" ||
        a.isOneDayStay === true ||
        a.isDayStay === true
    );
}

function normalizeMealPlanValue(raw: unknown): "with_lunch" | "without_food" | undefined {
    if (typeof raw !== "string") return undefined;
    const val = raw.trim().toLowerCase();
    if (val === "with_lunch" || val === "with_food" || val === "lunch") {
        return "with_lunch";
    }
    if (val === "without_food" || val === "no_food" || val === "without_meal") {
        return "without_food";
    }
    return undefined;
}

/**
 * Safely normalize raw booking addons from DB JSON, strings, single objects,
 * or nested transfer arrays ([origAddons, { transferInfo }]) into a flat array of objects.
 */
export function normalizeAddons(rawAddons: unknown): any[] {
    if (rawAddons === null || rawAddons === undefined || rawAddons === "") {
        return [];
    }

    let parsed: unknown = rawAddons;
    if (typeof parsed === "string") {
        const trimmed = parsed.trim();
        if (!trimmed) return [];
        try {
            parsed = JSON.parse(trimmed);
        } catch {
            return [];
        }
    }

    if (!parsed) return [];

    if (Array.isArray(parsed)) {
        const result: any[] = [];
        for (const item of parsed) {
            if (item === null || item === undefined || item === false || item === "") {
                continue;
            }
            if (Array.isArray(item) || typeof item === "string") {
                result.push(...normalizeAddons(item));
            } else if (typeof item === "object") {
                result.push(item);
            }
        }
        return result;
    }

    if (typeof parsed === "object") {
        return [parsed];
    }

    return [];
}

/**
 * Format a Date or string into YYYY-MM-DD reliably for both UTC-midnight Prisma @db.Date
 * values and local/IST Date instances.
 */
export function formatYmdFromInput(d: Date | string | null | undefined): string | null {
    if (d === null || d === undefined || d === "") return null;

    if (typeof d === "string") {
        const trimmed = d.trim();
        if (!trimmed) return null;
        if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
            const candidate = trimmed.slice(0, 10);
            return isValidYmd(candidate) ? candidate : null;
        }
        const parsed = new Date(trimmed);
        if (isNaN(parsed.getTime())) return null;
        return formatYmdFromInput(parsed);
    }

    if (d instanceof Date) {
        if (isNaN(d.getTime())) return null;
        if (
            d.getUTCHours() === 0 &&
            d.getUTCMinutes() === 0 &&
            d.getUTCSeconds() === 0 &&
            d.getUTCMilliseconds() === 0
        ) {
            const y = d.getUTCFullYear();
            const m = String(d.getUTCMonth() + 1).padStart(2, "0");
            const day = String(d.getUTCDate()).padStart(2, "0");
            return `${y}-${m}-${day}`;
        }
        const ymd = d.toLocaleDateString("en-CA", { timeZone: IST_TIMEZONE });
        return isValidYmd(ymd) ? ymd : null;
    }

    return null;
}

/**
 * Format a booking date or timestamp in Asia/Kolkata ("en-IN"),
 * preventing UTC-midnight shifting for @db.Date / YYYY-MM-DD inputs.
 */
export function formatDateIST(d: Date | string, style: "long" | "short" = "long"): string {
    const formatOptions: Intl.DateTimeFormatOptions =
        style === "short"
            ? { day: "2-digit", month: "short", year: "numeric", timeZone: IST_TIMEZONE }
            : { weekday: "long", day: "2-digit", month: "long", year: "numeric", timeZone: IST_TIMEZONE };

    if (d instanceof Date) {
        if (isNaN(d.getTime())) return "";
        if (
            d.getUTCHours() === 0 &&
            d.getUTCMinutes() === 0 &&
            d.getUTCSeconds() === 0 &&
            d.getUTCMilliseconds() === 0
        ) {
            const ymd = formatYmdFromInput(d);
            if (ymd) {
                return new Date(`${ymd}T12:00:00+05:30`).toLocaleDateString("en-IN", formatOptions);
            }
        }
        return d.toLocaleDateString("en-IN", formatOptions);
    }

    if (typeof d === "string") {
        const trimmed = d.trim();
        if (!trimmed) return "";

        const isPureOrMidnightDate =
            /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ||
            /^\d{4}-\d{2}-\d{2}[T ]00:00:00(?:\.0+)?(?:Z|[+-]\d{2}:?\d{2})?$/i.test(trimmed);

        if (isPureOrMidnightDate) {
            const ymd = trimmed.slice(0, 10);
            if (isValidYmd(ymd)) {
                return new Date(`${ymd}T12:00:00+05:30`).toLocaleDateString("en-IN", formatOptions);
            }
        }

        if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(trimmed)) {
            const hasExplicitTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
            if (hasExplicitTz) {
                const instant = new Date(trimmed);
                if (!isNaN(instant.getTime())) {
                    return instant.toLocaleDateString("en-IN", formatOptions);
                }
            } else {
                const ymd = trimmed.slice(0, 10);
                if (isValidYmd(ymd)) {
                    return new Date(`${ymd}T12:00:00+05:30`).toLocaleDateString("en-IN", formatOptions);
                }
            }
        }

        const fallback = new Date(trimmed);
        if (!isNaN(fallback.getTime())) {
            return fallback.toLocaleDateString("en-IN", formatOptions);
        }
        return trimmed;
    }

    return "";
}

/**
 * Detect whether a booking belongs to Ambrose's Bamboosa villa across all available signals.
 */
export function isBamboosaBooking(booking: any, contextName?: string): boolean {
    if (!booking && !contextName) return false;

    const addons = normalizeAddons(booking?.addons);
    if (addons.some((a) => a && a.isBamboosa === true)) {
        return true;
    }

    const candidates: unknown[] = [
        booking?.subProperty?.slug,
        booking?.subProperty?.name,
        booking?.subPropertySlug,
        booking?.subPropertyName,
        booking?.assignedUnit,
        booking?.villaName,
        booking?.property?.name,
        booking?.property?.slug,
        booking?.propertyName,
        booking?.location,
        contextName,
    ];

    return candidates.some(
        (val) => typeof val === "string" && val.toLowerCase().includes("bamboosa")
    );
}

/**
 * Extract normalized 1-Day Stay metadata from addons, falling back to same-day checkIn/checkOut.
 */
export function extractStayTypeMeta(
    addons: unknown,
    checkInDate?: Date | string,
    checkOutDate?: Date | string
): StayTypeAddonMeta | null {
    const normalized = normalizeAddons(addons);
    const matched = normalized.find((a) => isStayTypeEntry(a)) as Record<string, unknown> | undefined;

    if (matched) {
        let mealPlan = normalizeMealPlanValue(matched.mealPlan);
        if (!mealPlan) {
            if (matched.foodIncluded === true || matched.withLunch === true) {
                mealPlan = "with_lunch";
            } else if (matched.foodIncluded === false || matched.withoutFood === true) {
                mealPlan = "without_food";
            }
        }

        const checkInTime =
            typeof matched.checkInTime === "string" && matched.checkInTime.trim()
                ? matched.checkInTime.trim()
                : undefined;
        const checkOutTime =
            typeof matched.checkOutTime === "string" && matched.checkOutTime.trim()
                ? matched.checkOutTime.trim()
                : undefined;
        const isBamboosa =
            typeof matched.isBamboosa === "boolean" ? matched.isBamboosa : undefined;

        return {
            name: "Stay Type",
            stayType: "one_day",
            ...(mealPlan ? { mealPlan } : {}),
            ...(checkInTime ? { checkInTime } : {}),
            ...(checkOutTime ? { checkOutTime } : {}),
            ...(isBamboosa !== undefined ? { isBamboosa } : {}),
        };
    }

    const ciYmd = formatYmdFromInput(checkInDate);
    const coYmd = formatYmdFromInput(checkOutDate);
    if (ciYmd && coYmd && ciYmd === coYmd) {
        return {
            name: "Stay Type",
            stayType: "one_day",
        };
    }

    return null;
}

function extractFoodPreferenceDisplay(addons: any[]): string | null {
    const foodPrefs: string[] = [];
    for (const a of addons) {
        if (a && a.name === "Food Preference" && a.foodType) {
            if (a.count !== undefined && a.count !== null && Number(a.count) > 0) {
                foodPrefs.push(`${a.foodType} Veg: ${a.count}`);
            } else {
                foodPrefs.push(String(a.foodType));
            }
        }
    }
    return foodPrefs.length > 0 ? foodPrefs.join(", ") : null;
}

function computeNightCount(booking: any): number {
    const rawNights = Number(booking?.numNights);
    if (Number.isFinite(rawNights) && rawNights > 0) {
        return Math.round(rawNights);
    }
    const ciYmd = formatYmdFromInput(booking?.checkInDate);
    const coYmd = formatYmdFromInput(booking?.checkOutDate);
    if (ciYmd && coYmd) {
        const diffDays = Math.round(
            (new Date(`${coYmd}T00:00:00Z`).getTime() -
                new Date(`${ciYmd}T00:00:00Z`).getTime()) /
                86400000
        );
        return Math.max(1, diffDays);
    }
    return 1;
}

/**
 * Resolve all display labels, timings, meal plans, badges, and T&C text for any staycation booking.
 */
export function getStayDisplayInfo(booking: any, contextName?: string): StayDisplayInfo {
    const prop = booking?.property || {};
    const sub = booking?.subProperty || {};
    const addons = normalizeAddons(booking?.addons);
    const meta = extractStayTypeMeta(addons, booking?.checkInDate, booking?.checkOutDate);
    const isOneDayStay = meta !== null;

    const propSlug = String(prop?.slug || booking?.propertySlug || "").toLowerCase();
    const propName = String(
        prop?.name || booking?.propertyName || contextName || ""
    ).toLowerCase();
    const subSlug = String(sub?.slug || booking?.subPropertySlug || "").toLowerCase();
    const subName = String(sub?.name || booking?.subPropertyName || "").toLowerCase();

    const isBamboosa = isBamboosaBooking(booking, contextName);
    const isAmara =
        propSlug === "amara-farms" ||
        propSlug.includes("amara") ||
        propName.includes("amara");
    const isAmstel =
        propSlug === "amstel-nest" ||
        propSlug.includes("amstel") ||
        propName.includes("amstel");
    const isAmbrose =
        propSlug === "ambrose" ||
        propSlug.includes("ambrose") ||
        propName.includes("ambrose") ||
        isBamboosa ||
        AMBROSE_SUB_KEYWORDS.some((kw) => subSlug.includes(kw) || subName.includes(kw));

    const rawFoodPreferenceDisplay = extractFoodPreferenceDisplay(addons);

    if (!isOneDayStay) {
        const nights = computeNightCount(booking);
        const nightMealsBox = prop?.foodIncluded
            ? {
                  title: "MEALS INCLUDED",
                  body: prop?.foodDetails || "Complimentary meals included.",
              }
            : null;

        const nightCheckInOut = isAmara
            ? "Standard check-in (1:00 PM) and check-out (10:00 AM) timings apply."
            : "Standard check-in and check-out timings apply.";

        const nightMealsItems = isAmara
            ? [
                  "All stay rates are without food.",
                  "Both Veg and Non-Veg freshly prepared à la carte food can be ordered at the venue (3 hrs advance order required; once placed, orders cannot be cancelled).",
              ]
            : [
                  "Freshly prepared meals will be served during your stay.",
                  "On the final day of your stay, the menu will be decided by our chef based on the availability of fresh ingredients.",
              ];

        return {
            isOneDayStay: false,
            isDayStay: false,
            stayType: "Night Stay",
            stayTypeBadge: "Night Stay",
            isBamboosa,
            isAmara,
            isAmstel,
            isAmbrose,
            mealPlan: null,
            foodIncluded: Boolean(prop?.foodIncluded),
            showFoodBadge: false,
            foodBadge: null,
            checkInTime: prop?.checkInTime || "1:00 PM",
            pdfCheckOutTime: prop?.checkOutTime || "11:00 AM",
            portalCheckOutTime: prop?.checkOutTime || "10:00 AM",
            effectiveCheckOutDate: booking?.checkOutDate ?? "",
            durationLabel: `${nights} Night${nights > 1 ? "s" : ""}`,
            foodPreferenceDisplay: rawFoodPreferenceDisplay,
            mealsBox: nightMealsBox,
            tcCheckInOutText: nightCheckInOut,
            tcMealsItems: nightMealsItems,
        };
    }

    const isAlwaysWithoutFood =
        isAmara ||
        ALWAYS_WITHOUT_FOOD_SLUGS.some((s) => propSlug.includes(s)) ||
        ALWAYS_WITHOUT_FOOD_NAMES.some((n) => propName.includes(n));

    let mealPlan: "with_lunch" | "without_food";
    let foodIncluded: boolean;
    let showFoodBadge: boolean;
    let foodBadge: "With Food" | "Without Food" | null;
    let mealsBox: { title: string; body: string } | null;

    if (isBamboosa) {
        mealPlan = "with_lunch";
        foodIncluded = true;
        showFoodBadge = false;
        foodBadge = null;
        mealsBox = {
            title: "MEALS INCLUDED",
            body: "Meals Included — Only Lunch Included (Veg).",
        };
    } else if (isAlwaysWithoutFood) {
        mealPlan = "without_food";
        foodIncluded = false;
        showFoodBadge = true;
        foodBadge = "Without Food";
        mealsBox = isAmara
            ? {
                  title: "DINING · VEG & NON-VEG À LA CARTE",
                  body: "All stay rates are without food. Both Veg and Non-Veg à la carte food can be ordered at the venue (3 hrs advance order required).",
              }
            : {
                  title: "MEALS & DINING",
                  body: "Without Food — No meals are included with this 1-Day Stay booking.",
              };
    } else {
        const hasFoodPrefAddon = rawFoodPreferenceDisplay !== null;
        if (meta.mealPlan === "without_food") {
            mealPlan = "without_food";
        } else if (meta.mealPlan === "with_lunch") {
            mealPlan = "with_lunch";
        } else {
            mealPlan = hasFoodPrefAddon ? "with_lunch" : "without_food";
        }
        foodIncluded = mealPlan === "with_lunch";
        showFoodBadge = true;
        foodBadge = foodIncluded ? "With Food" : "Without Food";
        mealsBox = foodIncluded
            ? {
                  title: "MEALS INCLUDED",
                  body: "Meals Included — Only Lunch Included (Veg).",
              }
            : {
                  title: "MEALS & DINING",
                  body: "Without Food — No meals are included with this 1-Day Stay booking.",
              };
    }

    const checkInTime = meta.checkInTime || "11:00 AM";
    const checkOutTime = meta.checkOutTime || "8:00 PM";

    const tcMealsItems = foodIncluded
        ? [
              "Only freshly prepared Lunch (Veg) is included with your 1-Day Stay.",
              "The lunch menu will be curated by our chef based on the availability of fresh ingredients.",
          ]
        : isAmara
          ? [
                "All stay rates are without food.",
                "Both Veg and Non-Veg freshly prepared à la carte food can be ordered at the venue (3 hrs advance order required; once placed, orders cannot be cancelled).",
            ]
          : [
                "This booking is Without Food — no meals are included in your 1-Day Stay.",
                "Meals and refreshments are not part of the stay package.",
            ];

    return {
        isOneDayStay: true,
        isDayStay: true,
        stayType: "1 Day Stay",
        stayTypeBadge: "1 Day",
        isBamboosa,
        isAmara,
        isAmstel,
        isAmbrose,
        mealPlan,
        foodIncluded,
        showFoodBadge,
        foodBadge,
        checkInTime,
        pdfCheckOutTime: checkOutTime,
        portalCheckOutTime: checkOutTime,
        effectiveCheckOutDate: booking?.checkInDate ?? "",
        durationLabel: "1 Day Stay",
        foodPreferenceDisplay: foodIncluded ? rawFoodPreferenceDisplay : null,
        mealsBox,
        tcCheckInOutText:
            "1-Day Stay check-in (11:00 AM) and check-out (8:00 PM) timings apply (same day).",
        tcMealsItems,
    };
}

/**
 * Validate whether 1-Day Stay is eligible on the given property / sub-property / check-in date.
 * Rejects Saturdays and active DB prime / price-overridden dates.
 */
export async function validateOneDayStayEligibility(
    db: any,
    propertyId: number,
    subPropertyId: number | null | undefined,
    checkInDate: string | Date
): Promise<OneDayEligibilityResult> {
    const ymd = formatYmdFromInput(checkInDate);
    if (!ymd) {
        return { valid: false, error: "Invalid check-in date for 1-Day Stay." };
    }

    const utcDate = new Date(`${ymd}T00:00:00.000Z`);
    if (isNaN(utcDate.getTime())) {
        return { valid: false, error: "Invalid check-in date for 1-Day Stay." };
    }

    if (utcDate.getUTCDay() === 6) {
        return {
            valid: false,
            error: "1-Day Stay is not available on Saturdays. Please choose Night Stay or select another day.",
        };
    }

    const normalizedSubId =
        typeof subPropertyId === "number" && Number.isFinite(subPropertyId) && subPropertyId > 0
            ? subPropertyId
            : null;

    const overrideMatch = await db.propertyPricing.findFirst({
        where: {
            isActive: true,
            overrideDate: utcDate,
            OR: [
                { propertyId, subPropertyId: null },
                ...(normalizedSubId ? [{ subPropertyId: normalizedSubId }] : []),
            ],
        },
        select: { id: true },
    });

    if (overrideMatch) {
        return {
            valid: false,
            error: "1-Day Stay is not available on prime / price-overridden dates. Please choose Night Stay or select another date.",
        };
    }

    if (normalizedSubId === null && typeof db?.subProperty?.findMany === "function") {
        const activeSubProps: Array<{ id: number }> = await db.subProperty.findMany({
            where: { propertyId, isActive: true },
            select: { id: true },
        });

        if (activeSubProps.length > 0) {
            const subIds = activeSubProps.map((sp) => sp.id);
            let allOverridden = false;

            if (typeof db?.propertyPricing?.findMany === "function") {
                const subOverrides: Array<{ subPropertyId: number | null }> =
                    await db.propertyPricing.findMany({
                        where: {
                            isActive: true,
                            overrideDate: utcDate,
                            subPropertyId: { in: subIds },
                        },
                        select: { subPropertyId: true },
                    });
                const overriddenSet = new Set(
                    subOverrides
                        .map((row) => row.subPropertyId)
                        .filter((id): id is number => typeof id === "number")
                );
                allOverridden = subIds.every((id) => overriddenSet.has(id));
            } else if (typeof db?.propertyPricing?.findFirst === "function") {
                const checks = await Promise.all(
                    subIds.map((id) =>
                        db.propertyPricing.findFirst({
                            where: {
                                isActive: true,
                                overrideDate: utcDate,
                                subPropertyId: id,
                            },
                            select: { id: true },
                        })
                    )
                );
                allOverridden = checks.every(Boolean);
            }

            if (allOverridden) {
                return {
                    valid: false,
                    error: "1-Day Stay is not available on prime / price-overridden dates.",
                };
            }
        }
    }

    return { valid: true };
}

/**
 * Preserve 1-Day Stay metadata inside booking addons during Razorpay webhook recovery
 * (single or multi-villa payloads), leaving Night Stay addons completely untouched.
 */
export function preserveStayTypeAddons(
    itemAddons: any,
    fallbackAddons?: any,
    fallbackStayType?: any,
    fallbackMealPlan?: any,
    isBamboosa?: boolean
): any {
    const itemMeta = extractStayTypeMeta(itemAddons);
    const fallbackMeta = extractStayTypeMeta(fallbackAddons);
    const stStr = String(fallbackStayType || "").trim().toLowerCase();
    const fallbackIsOneDay =
        stStr === "one_day" ||
        stStr === "1_day" ||
        stStr === "day_stay" ||
        stStr === "1 day stay" ||
        stStr === "one-day" ||
        stStr === "1-day" ||
        fallbackStayType === true;

    const isOneDay = Boolean(itemMeta || fallbackMeta || fallbackIsOneDay);
    if (!isOneDay) {
        return itemAddons ?? null;
    }

    const resolvedBamboosa = Boolean(
        isBamboosa || itemMeta?.isBamboosa || fallbackMeta?.isBamboosa
    );
    const resolvedMealPlan = resolvedBamboosa
        ? "with_lunch"
        : itemMeta?.mealPlan ||
          normalizeMealPlanValue(fallbackMealPlan) ||
          fallbackMeta?.mealPlan;

    const mergedMeta: StayTypeAddonMeta = {
        name: "Stay Type",
        stayType: "one_day",
        ...(resolvedMealPlan ? { mealPlan: resolvedMealPlan } : {}),
        checkInTime: itemMeta?.checkInTime || fallbackMeta?.checkInTime || "11:00 AM",
        checkOutTime: itemMeta?.checkOutTime || fallbackMeta?.checkOutTime || "8:00 PM",
        ...(resolvedBamboosa ? { isBamboosa: true } : {}),
    };

    const normalizedItem = normalizeAddons(itemAddons);
    const firstStayIdx = normalizedItem.findIndex((a) => isStayTypeEntry(a));
    if (firstStayIdx >= 0) {
        const result: any[] = [];
        normalizedItem.forEach((entry, idx) => {
            if (idx === firstStayIdx) {
                result.push(mergedMeta);
            } else if (!isStayTypeEntry(entry)) {
                result.push(entry);
            }
        });
        return result;
    }

    return [...normalizedItem, mergedMeta];
}
