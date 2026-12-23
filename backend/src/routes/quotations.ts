// ───────────────────────────────────────────────────────────────
//  Quotation API — Generate quotes, PDFs, and send via WhatsApp
//  Linked directly to live PostgreSQL PropertyPricing & overrides
// ───────────────────────────────────────────────────────────────

import { Router, Request, Response } from "express";
import prisma from "../lib/prisma";
import { sendWhatsAppTemplateMessage } from "../lib/whatsappService";
import { generateQuotationPDF } from "../lib/pdfService";
import { validateOneDayStayEligibility } from "../lib/stayDisplayHelpers";

const router = Router();

// Clean up old PDFs older than 7 days every hour
setInterval(async () => {
    try {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        await prisma.quotation.deleteMany({
            where: {
                createdAt: {
                    lt: sevenDaysAgo
                }
            }
        });
    } catch (err) {
        console.error("[Quotation] Cleanup error:", err);
    }
}, 60 * 60 * 1000);

// ── Pricing helpers ──

interface DateOverrideEntry {
    price: number;
    extraAdult: number;
    kidsCharge: number;
    baseGuests: number | null; // null => inherit day-of-week baseGuests
}

interface PricingEntry {
    weekday: number;
    weekend: number;
    saturday: number;
    extraAdult: number;
    weekendExtraAdult: number;
    kidsCharge: number;
    baseGuests: number;
    weekendBaseGuests: number;
    saturdayBaseGuests: number;
    dateOverrides?: Record<string, DateOverrideEntry>;
}

interface PropertyMeta {
    gstPercent: number;
    celebrationPrice: number;
    checkInTime: string;
    checkOutTime: string;
    securityDeposit: number;
    foodIncluded: boolean;
    mudBathEnabled: boolean;
}

/** Extract leading integer guest count from labels like "Up to 4 persons" or "upto 4 with meals". */
function parseBaseGuests(label?: string | null, fallback = 2): number {
    if (!label) return fallback;
    const match = String(label).match(/\d+/);
    if (!match) return fallback;
    const parsed = parseInt(match[0], 10);
    return !isNaN(parsed) && parsed > 0 ? parsed : fallback;
}

function isNewerRule(candidate: any, current: any): boolean {
    if (!current) return true;
    const ta = candidate?.updatedAt ? new Date(candidate.updatedAt).getTime() : 0;
    const tb = current?.updatedAt ? new Date(current.updatedAt).getTime() : 0;
    if (ta !== tb) return ta > tb;
    return (candidate?.id || 0) > (current?.id || 0);
}

function pickLatestByDayType(baseRules: any[], dayType: string): any | undefined {
    let best: any;
    for (const r of baseRules) {
        if (r.dayType === dayType && isNewerRule(r, best)) best = r;
    }
    return best;
}

function buildPricingEntry(rules: any[]): PricingEntry | null {
    const baseRules = rules.filter((r: any) => !r.overrideDate);
    const overrideRules = rules.filter((r: any) => r.overrideDate);

    const wd = pickLatestByDayType(baseRules, "weekday");
    const we = pickLatestByDayType(baseRules, "weekend");
    const sa = pickLatestByDayType(baseRules, "saturday");
    if (!wd && !we && !sa && overrideRules.length === 0) return null;

    const baseGuests = parseBaseGuests(wd?.personsLabel, 2);
    const weekendBaseGuests = parseBaseGuests(we?.personsLabel, baseGuests);
    const saturdayBaseGuests = parseBaseGuests(sa?.personsLabel, weekendBaseGuests);

    const extraAdult = wd?.extraAdultPrice !== undefined && wd?.extraAdultPrice !== null
        ? Number(wd.extraAdultPrice)
        : (we?.extraAdultPrice !== undefined && we?.extraAdultPrice !== null ? Number(we.extraAdultPrice) : 1000);
    const weekendExtraAdult = we?.extraAdultPrice !== undefined && we?.extraAdultPrice !== null
        ? Number(we.extraAdultPrice)
        : extraAdult;
    const kidsCharge = wd?.kidsPrice !== undefined && wd?.kidsPrice !== null
        ? Number(wd.kidsPrice)
        : (we?.kidsPrice !== undefined && we?.kidsPrice !== null ? Number(we.kidsPrice) : 500);

    const entry: PricingEntry = {
        weekday: wd ? Number(wd.basePrice) : (we ? Number(we.basePrice) : (sa ? Number(sa.basePrice) : 0)),
        weekend: we ? Number(we.basePrice) : (wd ? Number(wd.basePrice) : (sa ? Number(sa.basePrice) : 0)),
        saturday: sa ? Number(sa.basePrice) : (we ? Number(we.basePrice) : (wd ? Number(wd.basePrice) : 0)),
        extraAdult,
        weekendExtraAdult,
        kidsCharge,
        baseGuests,
        weekendBaseGuests,
        saturdayBaseGuests,
    };

    if (overrideRules.length > 0) {
        const latestByDate: Record<string, any> = {};
        for (const o of overrideRules) {
            if (!o.overrideDate) continue;
            const key = o.overrideDate.toISOString().split("T")[0];
            if (isNewerRule(o, latestByDate[key])) {
                latestByDate[key] = o;
            }
        }
        entry.dateOverrides = {};
        for (const [key, o] of Object.entries(latestByDate)) {
            entry.dateOverrides[key] = {
                price: Number(o.basePrice),
                extraAdult: o.extraAdultPrice !== undefined && o.extraAdultPrice !== null ? Number(o.extraAdultPrice) : entry.extraAdult,
                kidsCharge: o.kidsPrice !== undefined && o.kidsPrice !== null ? Number(o.kidsPrice) : entry.kidsCharge,
                baseGuests: o.personsLabel ? parseBaseGuests(o.personsLabel, entry.baseGuests) : null,
            };
        }
    }

    return entry;
}

/**
 * Merge parent (subPropertyId: null) and Standard Cottage (subPropertyId: std.id) rows
 * by newest (updatedAt, id) so edits from BOTH the Amstel Nest tab card AND Master Override /
 * Bulk Increase propagate to quotations immediately.
 */
function mergeAmstelStandardRules(parentRules: any[], subRules: any[]): any[] {
    const mergedBase = new Map<string, any>();
    for (const r of [...subRules, ...parentRules]) {
        if (r.overrideDate) continue;
        const cur = mergedBase.get(r.dayType);
        if (isNewerRule(r, cur)) mergedBase.set(r.dayType, r);
    }
    const mergedOverrides = new Map<string, any>();
    for (const r of [...subRules, ...parentRules]) {
        if (!r.overrideDate) continue;
        const key = r.overrideDate.toISOString().split("T")[0];
        const cur = mergedOverrides.get(key);
        if (isNewerRule(r, cur)) mergedOverrides.set(key, r);
    }
    return [...mergedBase.values(), ...mergedOverrides.values()];
}

async function fetchLivePricing(): Promise<{
    livePricing: Record<string, PricingEntry>;
    propertyMeta: Record<string, PropertyMeta>;
}> {
    const livePricing: Record<string, PricingEntry> = {};
    const propertyMeta: Record<string, PropertyMeta> = {};
    const slugs = ["hill-view", "mount-view", "heavenly-villa", "la-paraiso", "amstel-nest", "ambrose", "amara-farms"];

    for (const slug of slugs) {
        try {
            const property = await prisma.property.findFirst({
                where: { slug },
                include: {
                    pricing: { where: { isActive: true, subPropertyId: null }, orderBy: [{ updatedAt: "asc" }, { id: "asc" }] },
                    subProperties: {
                        where: { isActive: true },
                        orderBy: { displayOrder: "asc" },
                        include: { pricing: { where: { isActive: true }, orderBy: [{ updatedAt: "asc" }, { id: "asc" }] } },
                    },
                },
            });
            if (!property) continue;

            const cfg = (property.configuration || {}) as any;
            propertyMeta[property.name] = {
                gstPercent: property.gstPercent !== undefined && property.gstPercent !== null ? Number(property.gstPercent) : 5,
                celebrationPrice: Number(cfg.celebrationPrice) > 0 ? Number(cfg.celebrationPrice) : 2000,
                checkInTime: property.checkInTime || "1:00 PM",
                checkOutTime: property.checkOutTime || "10:00 AM",
                securityDeposit: Number(property.securityDeposit || 3000),
                foodIncluded: Boolean(property.foodIncluded),
                mudBathEnabled: (slug === "ambrose" || slug === "amstel-nest") ? (cfg.mudBathEnabled !== false) : false,
            };

            const parentEntry = buildPricingEntry(property.pricing);
            if (parentEntry) livePricing[property.name] = parentEntry;

            for (const sp of property.subProperties) {
                const rules = (property.slug === "amstel-nest" && sp.slug === "standard-cottage")
                    ? mergeAmstelStandardRules(property.pricing, sp.pricing)
                    : sp.pricing;
                const spEntry = buildPricingEntry(rules);
                if (spEntry) livePricing[`${property.name}/${sp.name.toUpperCase()}`] = spEntry;
            }
        } catch (err) {
            console.warn(`[Quotation] Failed to fetch pricing for ${slug}:`, err);
        }
    }
    return { livePricing, propertyMeta };
}

interface ResolvedUnitSpec {
    propertyName: string;
    villaName?: string;
    liveKey: string;
    isAmara: boolean;
    amaraRoomType?: "couple" | "family";
}

function resolveUnitSpec(itemName: string, parentPropertyName: string): ResolvedUnitSpec {
    const trimmed = (itemName || parentPropertyName || "").trim();
    const upper = trimmed.toUpperCase();
    const lower = trimmed.toLowerCase();
    const parentLower = (parentPropertyName || "").toLowerCase();

    // Direct Amara room or property
    if (lower.includes("couple room") || lower === "amaracouple" || (parentLower.includes("amara") && !lower.includes("family") && !["hill view", "mount view", "heavenly villa", "la paraiso", "standard cottage", "family cottage", "take-1", "alta", "santorini", "bamboosa", "cypress"].some(x => lower.includes(x)))) {
        return { propertyName: "Amara Farms", villaName: "Couple Room", liveKey: "Amara Farms/COUPLE ROOM", isAmara: true, amaraRoomType: "couple" };
    }
    if (lower.includes("family room") || lower === "amarafamily") {
        return { propertyName: "Amara Farms", villaName: "Family Room", liveKey: "Amara Farms/FAMILY ROOM", isAmara: true, amaraRoomType: "family" };
    }

    // Explicit Amstel Nest sub-properties (checked before parent fallback so mixed quotes never hijack other villas)
    if (lower.includes("family cottage")) {
        return { propertyName: "Amstel Nest", villaName: "Family Cottage", liveKey: "Amstel Nest/FAMILY COTTAGE", isAmara: false };
    }
    if (lower.includes("standard cottage")) {
        return { propertyName: "Amstel Nest", villaName: "Standard Cottage", liveKey: "Amstel Nest/STANDARD COTTAGE", isAmara: false };
    }

    // Ambrose villas
    const ambroseMatch = ["TAKE-1", "ALTA", "SANTORINI", "BAMBOOSA", "CYPRESS"].find(v => upper === v || upper.includes(v));
    if (ambroseMatch) {
        return { propertyName: "Ambrose", villaName: ambroseMatch, liveKey: `Ambrose/${ambroseMatch}`, isAmara: false };
    }

    // Standalone properties
    if (lower.includes("hill view") || lower.includes("hill-view")) return { propertyName: "Hill View", liveKey: "Hill View", isAmara: false };
    if (lower.includes("mount view") || lower.includes("mount-view")) return { propertyName: "Mount View", liveKey: "Mount View", isAmara: false };
    if (lower.includes("heavenly")) return { propertyName: "Heavenly Villa", liveKey: "Heavenly Villa", isAmara: false };
    if (lower.includes("la paraiso") || lower.includes("paraiso")) return { propertyName: "La Paraiso", liveKey: "La Paraiso", isAmara: false };

    // Fallback when item itself is generic and parent is single-property Amstel Nest
    if (parentLower.includes("amstel") && !parentLower.includes("+")) {
        if (lower.includes("family")) {
            return { propertyName: "Amstel Nest", villaName: "Family Cottage", liveKey: "Amstel Nest/FAMILY COTTAGE", isAmara: false };
        }
        return { propertyName: "Amstel Nest", villaName: "Standard Cottage", liveKey: "Amstel Nest/STANDARD COTTAGE", isAmara: false };
    }

    return { propertyName: parentPropertyName, villaName: itemName !== parentPropertyName ? itemName : undefined, liveKey: parentPropertyName, isAmara: false };
}

function lookupPricingEntry(spec: ResolvedUnitSpec, livePricing: Record<string, PricingEntry>): PricingEntry | undefined {
    if (livePricing[spec.liveKey]) return livePricing[spec.liveKey];
    const upperKey = spec.liveKey.toUpperCase();
    for (const [k, v] of Object.entries(livePricing)) {
        if (k.toUpperCase() === upperKey) return v;
    }
    return livePricing[spec.propertyName];
}

// Offline/missing-DB fallback rates aligned 1:1 with current properties.ts
function getFallbackNightRates(spec: ResolvedUnitSpec, dateStr: string, day: number) {
    const isSat = day === 6;
    const isFriSun = day === 0 || day === 5;
    const isWe = isSat || isFriSun;
    let basePrice = 0, extraAdultPrice = 1000, kidsPrice = 500, baseGuests = 2;

    if (spec.propertyName === "Hill View") {
        const ov: Record<string, number> = { "2026-08-14": 4950, "2026-08-15": 4950, "2026-10-02": 4000, "2026-10-03": 4000 };
        basePrice = ov[dateStr] ?? (isWe ? 3000 : 2000);
        extraAdultPrice = 600; kidsPrice = 400; baseGuests = 2;
    } else if (spec.propertyName === "Mount View") {
        const ov: Record<string, number> = { "2026-08-14": 5950, "2026-08-15": 5950, "2026-10-02": 5000, "2026-10-03": 5000, "2026-12-31": 8000 };
        basePrice = ov[dateStr] ?? (isWe ? 4000 : 3000);
        extraAdultPrice = dateStr === "2026-12-31" ? 3000 : 800;
        kidsPrice = dateStr === "2026-12-31" ? 1500 : 500;
        baseGuests = 2;
    } else if (spec.propertyName === "Heavenly Villa") {
        const ov: Record<string, number> = { "2026-08-14": 5950, "2026-08-15": 5950, "2026-10-02": 5950, "2026-10-03": 5950, "2026-12-31": 9000 };
        basePrice = ov[dateStr] ?? (isWe ? 4950 : 3950);
        extraAdultPrice = dateStr === "2026-12-31" ? 3000 : 800;
        kidsPrice = dateStr === "2026-12-31" ? 1500 : 500;
        baseGuests = 2;
    } else if (spec.propertyName === "La Paraiso") {
        const ov: Record<string, number> = { "2026-08-14": 8500, "2026-08-15": 9500, "2026-10-02": 8500, "2026-10-03": 9500, "2026-12-31": 17000 };
        basePrice = ov[dateStr] ?? (isWe ? 7500 : 4950);
        extraAdultPrice = dateStr === "2026-12-31" ? 4000 : 1200;
        kidsPrice = dateStr === "2026-12-31" ? 2000 : 800;
        baseGuests = (ov[dateStr] || isWe) ? 4 : 2;
    } else if (spec.propertyName === "Amstel Nest") {
        const isFamily = (spec.villaName || "").toLowerCase().includes("family");
        if (isFamily) {
            const ov: Record<string, number> = { "2026-08-14": 11000, "2026-08-15": 13500, "2026-10-02": 11000, "2026-10-03": 13000, "2026-12-31": 20000 };
            basePrice = ov[dateStr] ?? (isSat ? 12000 : isFriSun ? 10000 : 9000);
            baseGuests = 4;
        } else {
            const ov: Record<string, number> = { "2026-08-14": 7950, "2026-08-15": 8500, "2026-10-02": 6950, "2026-10-03": 7950, "2026-12-31": 10000 };
            basePrice = ov[dateStr] ?? (isSat ? 6950 : isFriSun ? 5950 : 4950);
            baseGuests = 2;
        }
        extraAdultPrice = dateStr === "2026-12-31" ? 5000 : 2000;
        kidsPrice = dateStr === "2026-12-31" ? 3000 : 1000;
    } else if (spec.propertyName === "Ambrose") {
        const vn = (spec.villaName || "").toUpperCase();
        if (vn.includes("BAMBOOSA")) {
            const isNov = dateStr >= "2026-11-08" && dateStr <= "2026-11-13";
            basePrice = dateStr === "2026-12-31" ? 26000 : isNov ? 13000 : (isSat ? 13000 : isFriSun ? 11500 : 10500);
            baseGuests = 4;
        } else if (vn.includes("CYPRESS")) {
            const isNov = dateStr >= "2026-11-08" && dateStr <= "2026-11-13";
            basePrice = dateStr === "2026-12-31" ? 13000 : isNov ? 6500 : (isWe ? 6500 : 5500);
            baseGuests = 2;
        } else {
            const isNov = dateStr >= "2026-11-08" && dateStr <= "2026-11-13";
            basePrice = dateStr === "2026-12-31" ? 20000 : isNov ? 12500 : (isSat ? 12500 : isFriSun ? 10500 : 5500);
            baseGuests = (dateStr === "2026-12-31" || isNov || isWe) ? 4 : 2;
        }
        extraAdultPrice = dateStr === "2026-12-31" ? 5000 : 2000;
        kidsPrice = dateStr === "2026-12-31" ? 3000 : 1000;
    }

    return { basePrice, extraAdultPrice, kidsPrice, baseGuests };
}

function getNightRatesForSpec(spec: ResolvedUnitSpec, dateStr: string, day: number, livePricing: Record<string, PricingEntry>) {
    const lp = lookupPricingEntry(spec, livePricing);
    if (!lp) return getFallbackNightRates(spec, dateStr, day);

    const isSat = day === 6;
    const isFriSun = day === 0 || day === 5;
    const dayBaseGuests = isSat ? lp.saturdayBaseGuests : isFriSun ? lp.weekendBaseGuests : lp.baseGuests;

    // Priority 1: Live DB date overrides
    const dbOverride = lp.dateOverrides?.[dateStr];
    if (dbOverride) {
        return {
            basePrice: dbOverride.price,
            extraAdultPrice: dbOverride.extraAdult,
            kidsPrice: dbOverride.kidsCharge,
            baseGuests: dbOverride.baseGuests ?? dayBaseGuests,
        };
    }

    // Priority 2: Live DB base prices
    return {
        basePrice: isSat ? lp.saturday : isFriSun ? lp.weekend : lp.weekday,
        extraAdultPrice: lp.extraAdult,
        kidsPrice: lp.kidsCharge,
        baseGuests: dayBaseGuests,
    };
}

function getOneDayUnitRates(
    spec: ResolvedUnitSpec,
    day: number,
    mealPlan: "with_lunch" | "without_food",
    livePricing: Record<string, PricingEntry>,
) {
    const isWe = day === 0 || day === 5 || day === 6;
    const withFood = mealPlan !== "without_food";
    const lp = lookupPricingEntry(spec, livePricing);

    if (spec.propertyName === "Amstel Nest") {
        const isFamily = (spec.villaName || "").toLowerCase().includes("family");
        return {
            basePrice: isFamily
                ? (isWe ? (withFood ? 9000 : 7000) : (withFood ? 8000 : 6000))
                : (isWe ? (withFood ? 5000 : 4000) : (withFood ? 4000 : 3000)),
            baseGuests: isFamily ? 4 : 2,
            extraAdultPrice: withFood ? 1500 : 1200,
            kidsPrice: 500,
            includesMeals: withFood,
            isBamboosa: false,
        };
    }

    if (spec.propertyName === "Ambrose") {
        const vn = (spec.villaName || "").toUpperCase();
        if (vn.includes("BAMBOOSA")) {
            return {
                basePrice: isWe ? (lp?.weekend ?? 11500) : (lp?.weekday ?? 10500),
                baseGuests: 4,
                extraAdultPrice: lp?.extraAdult ?? 2000,
                kidsPrice: lp?.kidsCharge ?? 1000,
                includesMeals: true,
                isBamboosa: true,
            };
        }
        return {
            basePrice: isWe ? (withFood ? 5500 : 4500) : (withFood ? 4500 : 3500),
            baseGuests: 2,
            extraAdultPrice: withFood ? 1500 : 1200,
            kidsPrice: 500,
            includesMeals: withFood,
            isBamboosa: false,
        };
    }

    if (spec.propertyName === "La Paraiso") {
        return {
            basePrice: isWe ? 5500 : 4000,
            baseGuests: 2,
            extraAdultPrice: 1000,
            kidsPrice: 500,
            includesMeals: false,
            isBamboosa: false,
        };
    }

    const fb = getFallbackNightRates(spec, "2026-01-05", isWe ? 5 : 1);
    return {
        basePrice: isWe ? (lp?.weekend ?? fb.basePrice) : (lp?.weekday ?? fb.basePrice),
        baseGuests: 2,
        extraAdultPrice: lp?.extraAdult ?? fb.extraAdultPrice,
        kidsPrice: lp?.kidsCharge ?? fb.kidsPrice,
        includesMeals: false,
        isBamboosa: false,
    };
}

function allocateOneDayNonAmaraGuests(
    unitItems: { basePrice: number; baseGuests: number; extraAdultPrice: number; kidsPrice: number }[],
    totalAdults: number,
    totalKids: number,
) {
    const units = unitItems.map((u, idx) => ({ ...u, idx, adultsAssigned: 0, extraAdults: 0, extraKids: 0 }));
    let roomTotal = 0;
    for (const u of units) roomTotal += u.basePrice;

    // Pass 1: assign adults up to each unit's included baseGuests round-robin
    let remAdults = Math.max(0, totalAdults);
    while (remAdults > 0) {
        let allocated = false;
        for (const u of units) {
            if (remAdults <= 0) break;
            if (u.adultsAssigned < u.baseGuests) {
                u.adultsAssigned++;
                remAdults--;
                allocated = true;
            }
        }
        if (!allocated) break;
    }

    // Pass 2: assign remaining extra adults round-robin prioritizing cheapest extraAdultPrice
    if (remAdults > 0 && units.length > 0) {
        const sortedForAdults = [...units].sort((a, b) => (a.extraAdultPrice - b.extraAdultPrice) || (a.idx - b.idx));
        let ptr = 0;
        while (remAdults > 0) {
            sortedForAdults[ptr % sortedForAdults.length].extraAdults++;
            remAdults--;
            ptr++;
        }
    }

    // Pass 3: unused base slots absorb kids first
    let remKids = Math.max(0, totalKids);
    for (const u of units) {
        if (remKids <= 0) break;
        const freeSlots = Math.max(0, u.baseGuests - u.adultsAssigned);
        const absorbed = Math.min(remKids, freeSlots);
        remKids -= absorbed;
    }

    // Pass 4: remaining kids round-robin prioritizing cheapest kidsPrice
    if (remKids > 0 && units.length > 0) {
        const sortedForKids = [...units].sort((a, b) => (a.kidsPrice - b.kidsPrice) || (a.idx - b.idx));
        let ptr = 0;
        while (remKids > 0) {
            sortedForKids[ptr % sortedForKids.length].extraKids++;
            remKids--;
            ptr++;
        }
    }

    let extraAdultCharge = 0;
    let extraKidsCharge = 0;
    for (const u of units) {
        extraAdultCharge += u.extraAdults * u.extraAdultPrice;
        extraKidsCharge += u.extraKids * u.kidsPrice;
    }
    return { roomTotal, extraAdultCharge, extraKidsCharge };
}

function expandQuoteUnitSelections(data: {
    propertyName: string;
    villaName?: string;
    villaQuantities?: Record<string, number>;
}): { spec: ResolvedUnitSpec; qty: number }[] {
    const unitSelections: { spec: ResolvedUnitSpec; qty: number }[] = [];
    if (data.villaQuantities && Object.keys(data.villaQuantities).length > 0) {
        for (const [itemName, rawQty] of Object.entries(data.villaQuantities)) {
            const qty = Number(rawQty) || 0;
            if (qty <= 0) continue;
            unitSelections.push({ spec: resolveUnitSpec(itemName, data.propertyName), qty });
        }
    }
    if (unitSelections.length === 0) {
        if (data.propertyName.includes(" + ")) {
            for (const part of data.propertyName.split(" + ")) {
                const parenMatch = part.match(/^(.+?)\s*\((.+?)\)$/);
                const spec = parenMatch
                    ? resolveUnitSpec(parenMatch[2], parenMatch[1])
                    : resolveUnitSpec(part, part);
                unitSelections.push({ spec, qty: 1 });
            }
        } else {
            const spec = resolveUnitSpec(data.villaName || data.propertyName, data.propertyName);
            unitSelections.push({ spec, qty: 1 });
        }
    }
    return unitSelections;
}

function addOneDayYmd(ymd: string): string {
    const d = new Date(ymd + "T12:00:00");
    if (isNaN(d.getTime())) return ymd;
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function checkOneDayQuoteEligibility(
    data: { propertyName: string; villaName?: string; villaQuantities?: Record<string, number>; checkIn: string },
    livePricing: Record<string, PricingEntry>,
): Promise<{ valid: boolean; error?: string }> {
    const cleanDate = String(data.checkIn || "").trim();
    const d = new Date(cleanDate + "T12:00:00");
    if (!cleanDate || isNaN(d.getTime())) {
        return { valid: false, error: "Invalid Stay Date for 1-Day Stay." };
    }
    if (d.getDay() === 6) {
        return { valid: false, error: "1-Day Stay is not available on Saturdays. Please choose Night Stay or another day." };
    }

    const selections = expandQuoteUnitSelections(data);
    const slugMap: Record<string, string> = {
        "Hill View": "hill-view",
        "Mount View": "mount-view",
        "Heavenly Villa": "heavenly-villa",
        "La Paraiso": "la-paraiso",
        "Amstel Nest": "amstel-nest",
        "Ambrose": "ambrose",
        "Amara Farms": "amara-farms",
    };

    for (const { spec } of selections) {
        const lp = lookupPricingEntry(spec, livePricing);
        if (lp?.dateOverrides?.[cleanDate]) {
            return { valid: false, error: `1-Day Stay is not available on prime/overridden date (${cleanDate}) for ${spec.villaName || spec.propertyName}.` };
        }
        const slug = slugMap[spec.propertyName];
        if (slug) {
            try {
                const prop = await prisma.property.findFirst({
                    where: { slug },
                    include: { subProperties: { where: { isActive: true } } },
                });
                if (prop) {
                    let subId: number | null = null;
                    if (spec.villaName && prop.subProperties?.length) {
                        const matchedSp = prop.subProperties.find((s: any) =>
                            s.name.toUpperCase() === spec.villaName!.toUpperCase() || s.slug === spec.villaName!.toLowerCase()
                        );
                        if (matchedSp) subId = matchedSp.id;
                    }
                    const res = await validateOneDayStayEligibility(prisma, prop.id, subId, cleanDate);
                    if (!res.valid) return res;
                }
            } catch { }
        }
    }
    return { valid: true };
}

// Unified quotation pricing calculator (supports single, multi-villa, Amara Farms, mixed multi-property, 1-Day Stay, Mud Bath, and Manual Discount)
function calculateQuotePrice(
    data: {
        propertyName: string;
        villaName?: string;
        villaQuantities?: Record<string, number>;
        checkIn: string;
        checkOut: string;
        adults: number;
        kids: number;
        pets: number;
        decoration: boolean;
        stayType?: "night" | "one_day";
        mealPlan?: "with_lunch" | "without_food";
        mudBath?: boolean;
        mudBathPersons?: number;
        manualDiscount?: number;
    },
    livePricing: Record<string, PricingEntry>,
    propertyMeta: Record<string, PropertyMeta> = {},
    coupon?: { discountType: string; discountValue: number } | null
) {
    const isOneDay = data.stayType === "one_day" || (Boolean(data.checkIn) && data.checkIn === data.checkOut);
    const effectiveMealPlan: "with_lunch" | "without_food" = data.mealPlan === "without_food" ? "without_food" : "with_lunch";

    const start = new Date(data.checkIn + "T00:00:00");
    const end = new Date((data.checkOut || data.checkIn) + "T00:00:00");
    const nights = isOneDay ? 1 : Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));
    const safeAdults = Math.max(0, Number(data.adults) || 0);
    const safeKids = Math.max(0, Number(data.kids) || 0);
    const safePets = Math.max(0, Number(data.pets) || 0);

    // Expand selected items
    const unitSelections = expandQuoteUnitSelections(data);

    const amaraSelections = unitSelections.filter(u => u.spec.isAmara);
    const nonAmaraSelections = unitSelections.filter(u => !u.spec.isAmara);
    const amaraUnits = amaraSelections.reduce((s, u) => s + u.qty, 0);
    const nonAmaraUnits = nonAmaraSelections.reduce((s, u) => s + u.qty, 0);
    const totalUnits = Math.max(1, amaraUnits + nonAmaraUnits);

    let totalRoomTotal = 0;
    let totalExtraAdult = 0;
    let totalExtraKids = 0;
    const totalSpecialDiscount = 0;
    let oneDayMealsIncluded = false;

    let coupleUnits = 0;
    let familyUnits = 0;
    for (const { spec, qty } of amaraSelections) {
        if (spec.amaraRoomType === "family") familyUnits += qty;
        else coupleUnits += qty;
    }
    const amaraMinBase = coupleUnits * 2 + familyUnits * 4;

    // 1) Non-Amara units
    if (nonAmaraSelections.length > 0) {
        const nonAmaraAdults = amaraSelections.length > 0 ? Math.max(0, safeAdults - amaraMinBase) : safeAdults;
        const amaraKidAbsorb = amaraSelections.length > 0 ? Math.max(0, amaraMinBase - safeAdults) : 0;
        const nonAmaraKids = amaraSelections.length > 0 ? Math.max(0, safeKids - amaraKidAbsorb) : safeKids;

        if (isOneDay) {
            const d = new Date(data.checkIn + "T12:00:00");
            const day = d.getDay();
            const expandedUnits: { basePrice: number; baseGuests: number; extraAdultPrice: number; kidsPrice: number }[] = [];
            for (const { spec, qty } of nonAmaraSelections) {
                const rates = getOneDayUnitRates(spec, day, effectiveMealPlan, livePricing);
                if (rates.includesMeals) oneDayMealsIncluded = true;
                for (let u = 0; u < qty; u++) {
                    expandedUnits.push({
                        basePrice: rates.basePrice,
                        baseGuests: rates.baseGuests,
                        extraAdultPrice: rates.extraAdultPrice,
                        kidsPrice: rates.kidsPrice,
                    });
                }
            }
            const alloc = allocateOneDayNonAmaraGuests(expandedUnits, nonAmaraAdults, nonAmaraKids);
            totalRoomTotal += alloc.roomTotal;
            totalExtraAdult += alloc.extraAdultCharge;
            totalExtraKids += alloc.extraKidsCharge;
        } else {
            for (let i = 0; i < nights; i++) {
                const d = new Date(start);
                d.setDate(start.getDate() + i);
                const day = d.getDay();
                const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

                let nightBaseGuests = 0;
                let nightExtraAdultRate = 0;
                let nightKidsRate = 0;

                for (const { spec, qty } of nonAmaraSelections) {
                    const rates = getNightRatesForSpec(spec, dateStr, day, livePricing);
                    totalRoomTotal += rates.basePrice * qty;
                    nightBaseGuests += rates.baseGuests * qty;
                    nightExtraAdultRate = Math.max(nightExtraAdultRate, rates.extraAdultPrice);
                    nightKidsRate = Math.max(nightKidsRate, rates.kidsPrice);
                }

                const exA = Math.max(0, nonAmaraAdults - nightBaseGuests);
                const freeKids = Math.max(0, nightBaseGuests - nonAmaraAdults);
                const exK = Math.max(0, nonAmaraKids - freeKids);
                totalExtraAdult += exA * nightExtraAdultRate;
                totalExtraKids += exK * nightKidsRate;
            }
        }
    }

    // 2) Amara Farms units (pure per-person Option A)
    if (amaraSelections.length > 0) {
        const minBaseGuests = amaraMinBase;
        // If mixed with non-Amara units, Amara covers its own minBaseGuests allocation while remaining guests go to non-Amara
        const effectiveAdultsForAmara = nonAmaraSelections.length > 0 ? minBaseGuests : safeAdults;
        const billableAdults = Math.max(minBaseGuests, effectiveAdultsForAmara);
        const freeKidSlots = Math.max(0, minBaseGuests - effectiveAdultsForAmara);
        const billableKids = nonAmaraSelections.length > 0 ? 0 : Math.max(0, safeKids - freeKidSlots);

        const primaryAmara = amaraSelections[0].spec;
        const lp = lookupPricingEntry(primaryAmara, livePricing)
            || livePricing["Amara Farms/COUPLE ROOM"]
            || livePricing["Amara Farms/FAMILY ROOM"]
            || livePricing["Amara Farms"];
        const minMult = primaryAmara.amaraRoomType === "family" ? 4 : 2;

        for (let i = 0; i < nights; i++) {
            const d = new Date(start);
            d.setDate(start.getDate() + i);
            const day = d.getDay();
            const isWe = day === 0 || day === 5 || day === 6;
            const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

            let adultRate = dateStr === "2026-12-31" ? 2500 : (isWe ? 1800 : 1200);
            let kidRate = 800;

            const ov = isOneDay ? undefined : lp?.dateOverrides?.[dateStr];
            if (ov) {
                adultRate = ov.extraAdult > 0 ? ov.extraAdult : Math.round((ov.price || adultRate * minMult) / minMult);
                if (ov.kidsCharge >= 0) kidRate = ov.kidsCharge;
            } else if (dateStr === "2026-12-31") {
                adultRate = 2500;
                if (lp && lp.kidsCharge >= 0) kidRate = lp.kidsCharge;
            } else if (lp) {
                if (isWe) {
                    adultRate = lp.weekendExtraAdult > 0
                        ? lp.weekendExtraAdult
                        : (lp.weekend > 0 ? Math.round(lp.weekend / minMult) : 1800);
                } else {
                    adultRate = lp.extraAdult > 0 ? lp.extraAdult : 1200;
                }
                if (lp.kidsCharge >= 0) kidRate = lp.kidsCharge;
            }

            totalRoomTotal += billableAdults * adultRate;
            totalExtraKids += billableKids * kidRate;
        }
    }

    const isPureAmara = amaraUnits > 0 && nonAmaraUnits === 0;
    const hasMudBathUnit = unitSelections.some(u => u.spec.propertyName === "Amstel Nest" || u.spec.propertyName === "Ambrose");
    const safeMudBathPersons: 1 | 2 = Number(data.mudBathPersons) === 2 ? 2 : 1;
    const mudBathCharge = (Boolean(data.mudBath) && hasMudBathUnit)
        ? (safeMudBathPersons === 2 ? 2000 : 1500)
        : 0;

    const primaryPropName = unitSelections[0]?.spec.propertyName || data.propertyName;
    const meta = propertyMeta[primaryPropName];
    const celebrationPrice = meta?.celebrationPrice ?? 2000;
    const gstPercent = meta?.gstPercent ?? 5;

    const petCharge = safePets * (isPureAmara ? 500 : 600);
    const baseSubtotal = totalRoomTotal + totalExtraAdult + totalExtraKids + petCharge;
    const baseAmount = Math.round(baseSubtotal - totalSpecialDiscount);
    const gstAmount = Math.round(baseAmount * (gstPercent / 100));
    const preDiscountTotal = baseAmount + gstAmount;
    const decorationCharge = data.decoration ? celebrationPrice : 0;

    let couponDiscount = 0;
    if (coupon && coupon.discountValue > 0) {
        if (coupon.discountType === "percentage") {
            couponDiscount = Math.round(preDiscountTotal * coupon.discountValue / 100);
        } else {
            couponDiscount = Math.round(coupon.discountValue);
        }
        couponDiscount = Math.min(couponDiscount, preDiscountTotal + decorationCharge + mudBathCharge);
    }

    const totalAfterCoupon = Math.max(0, preDiscountTotal - couponDiscount + decorationCharge + mudBathCharge);
    const requestedManualDiscount = Math.max(0, Math.round(Number(data.manualDiscount) || 0));
    const manualDiscount = Math.min(requestedManualDiscount, totalAfterCoupon);

    let finalTotal = Math.max(0, totalAfterCoupon - manualDiscount);
    finalTotal = Math.round(finalTotal / 10) * 10;

    const advanceAmount = Math.round(Math.round(finalTotal * 0.8) / 10) * 10;
    const balanceAmount = finalTotal - advanceAmount;

    return {
        nights,
        totalUnits,
        stayType: (isOneDay ? "one_day" : "night") as "night" | "one_day",
        mealPlan: effectiveMealPlan,
        oneDayMealsIncluded,
        roomTotal: Math.round(totalRoomTotal),
        extraAdultCharge: Math.round(totalExtraAdult),
        extraKidsCharge: Math.round(totalExtraKids),
        decorationCharge,
        mudBathCharge,
        mudBathPersons: mudBathCharge > 0 ? safeMudBathPersons : 0,
        subtotal: baseAmount,
        specialDiscount: totalSpecialDiscount,
        manualDiscount,
        couponDiscount,
        gstAmount,
        gst: gstAmount,
        petCharge,
        petCharges: petCharge,
        totalAmount: finalTotal,
        advanceAmount,
        balanceAmount,
        nightlyRoomRate: nights > 0 ? Math.round(totalRoomTotal / nights) : 0,
    };
}

// ── Routes ──

// GET /api/quotations/live-pricing — Authoritative live site pricing & overrides for quotation UIs
router.get("/live-pricing", async (_req: Request, res: Response) => {
    try {
        const { livePricing, propertyMeta } = await fetchLivePricing();
        res.json({ livePricing, propertyMeta });
    } catch (err: any) {
        console.error("[Quotation] Live pricing error:", err);
        res.status(500).json({ error: "Failed to fetch live pricing" });
    }
});

// POST /api/quotations/calculate — Single-source live price calculation for admin & customer quote UIs
router.post("/calculate", async (req: Request, res: Response) => {
    try {
        const {
            propertyName, villaName, villaQuantities,
            checkIn, checkOut,
            adults = 2, kids = 0, pets = 0,
            decoration = false, couponCode,
            stayType = "night", mealPlan = "with_lunch",
            mudBath = false, mudBathPersons = 1,
            manualDiscount = 0,
        } = req.body;

        const isOneDay = stayType === "one_day";
        const effectiveCheckOut = isOneDay ? (checkOut || addOneDayYmd(checkIn)) : checkOut;

        if (!propertyName || !checkIn || (!isOneDay && !effectiveCheckOut)) {
            return res.status(400).json({ error: "propertyName, checkIn, and checkOut are required" });
        }

        const { livePricing, propertyMeta } = await fetchLivePricing();

        if (isOneDay) {
            const elig = await checkOneDayQuoteEligibility({ propertyName, villaName, villaQuantities, checkIn }, livePricing);
            if (!elig.valid) {
                return res.status(400).json({ error: elig.error || "Selected date is not eligible for 1-Day Stay." });
            }
        }

        let appliedCoupon: { code: string; discountType: string; discountValue: number } | null = null;
        if (couponCode) {
            const searchCode = String(couponCode).trim().toUpperCase();
            const now = new Date();
            const coupons = await prisma.coupon.findMany({
                where: { code: searchCode, isActive: true },
                orderBy: { createdAt: "desc" },
            });
            const validCoupon = coupons.find(c => {
                if (c.currentUses >= c.maxUses) return false;
                if (c.applicableTo !== "all" && c.applicableTo !== "staycation") return false;
                if (c.expiryHours) {
                    return new Date(c.createdAt.getTime() + c.expiryHours * 3600000) > now;
                }
                const exp = new Date(c.expiryDate);
                exp.setHours(23, 59, 59, 999);
                return exp >= now;
            });
            if (validCoupon) {
                appliedCoupon = {
                    code: validCoupon.code,
                    discountType: validCoupon.discountType,
                    discountValue: Number(validCoupon.discountValue),
                };
            }
        }

        const pricing = calculateQuotePrice({
            propertyName, villaName, villaQuantities,
            checkIn, checkOut: effectiveCheckOut, adults, kids, pets, decoration,
            stayType: isOneDay ? "one_day" : "night",
            mealPlan,
            mudBath: Boolean(mudBath),
            mudBathPersons: Number(mudBathPersons) === 2 ? 2 : 1,
            manualDiscount: Number(manualDiscount) || 0,
        }, livePricing, propertyMeta, appliedCoupon);

        res.json({ pricing, coupon: appliedCoupon });
    } catch (err: any) {
        console.error("[Quotation] Calculate error:", err);
        res.status(500).json({ error: err.message || "Failed to calculate quotation" });
    }
});

function resolveQuotationPhone(raw?: unknown): { storagePhone: string; whatsappPhone: string } | null {
    const trimmed = String(raw ?? "").trim();
    if (!trimmed) return null;
    const digits = trimmed.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15 || /^0+$/.test(digits)) return null;

    if (trimmed.startsWith("+")) {
        if (digits.startsWith("91")) {
            let local = digits.slice(2);
            if (local.startsWith("0") && local.length === 11) local = local.slice(1);
            if (local.length !== 10 || /^0+$/.test(local)) return null;
            return { storagePhone: local, whatsappPhone: local };
        }
        return { storagePhone: `+${digits}`, whatsappPhone: `+${digits}` };
    }

    if (digits.startsWith("00") && digits.length >= 12) {
        const intl = digits.slice(2);
        if (intl.startsWith("91")) {
            let local = intl.slice(2);
            if (local.startsWith("0") && local.length === 11) local = local.slice(1);
            if (local.length !== 10 || /^0+$/.test(local)) return null;
            return { storagePhone: local, whatsappPhone: local };
        }
        if (intl.length < 10 || /^0+$/.test(intl)) return null;
        return { storagePhone: `+${intl}`, whatsappPhone: `+${intl}` };
    }

    if (digits.length === 11 && digits.startsWith("0")) {
        const local = digits.slice(1);
        if (/^0+$/.test(local)) return null;
        return { storagePhone: local, whatsappPhone: local };
    }

    if (digits.length === 12 && digits.startsWith("91")) {
        const local = digits.slice(2);
        if (/^0+$/.test(local)) return null;
        return { storagePhone: local, whatsappPhone: local };
    }

    if (digits.length === 10) {
        return { storagePhone: digits, whatsappPhone: digits };
    }

    return null;
}

// POST /api/quotations/generate
router.post("/generate", async (req: Request, res: Response) => {
    try {
        const {
            customerName, customerPhone, customerEmail,
            propertyName, villaName, villaQuantities,
            checkIn, checkOut,
            adults = 2, kids = 0, pets = 0,
            regularCount = 0, jainCount = 0,
            decoration = false,
            stayType = "night", mealPlan = "with_lunch",
            mudBath = false, mudBathPersons = 1,
            manualDiscount = 0,
        } = req.body;

        const cleanName = String(customerName ?? "").trim();
        const cleanEmail = customerEmail ? String(customerEmail).trim() : undefined;
        const resolvedPhone = resolveQuotationPhone(customerPhone);
        const isOneDay = stayType === "one_day";
        const normalizedCheckOut = isOneDay ? addOneDayYmd(checkIn) : checkOut;

        if (!cleanName || !String(customerPhone ?? "").trim() || !propertyName || !checkIn || (!isOneDay && !checkOut)) {
            return res.status(400).json({ error: "Missing required fields: customerName, customerPhone, propertyName, checkIn, checkOut" });
        }
        if (!resolvedPhone) {
            return res.status(400).json({ error: "Please enter a valid 10-digit customer phone number (or international number with +country code)." });
        }

        const { livePricing, propertyMeta } = await fetchLivePricing();

        if (isOneDay) {
            const elig = await checkOneDayQuoteEligibility({ propertyName, villaName, villaQuantities, checkIn }, livePricing);
            if (!elig.valid) {
                return res.status(400).json({ error: elig.error || "Selected date is not eligible for 1-Day Stay." });
            }
        }

        const pricing = calculateQuotePrice({
            propertyName, villaName, villaQuantities,
            checkIn, checkOut: normalizedCheckOut, adults, kids, pets, decoration,
            stayType: isOneDay ? "one_day" : "night",
            mealPlan,
            mudBath: Boolean(mudBath),
            mudBathPersons: Number(mudBathPersons) === 2 ? 2 : 1,
            manualDiscount: Number(manualDiscount) || 0,
        }, livePricing, propertyMeta);

        const quoteId = `GQ-${Date.now().toString(36).toUpperCase()}`;

        const quoteData = {
            quoteId,
            customerName: cleanName,
            customerPhone: resolvedPhone.storagePhone,
            customerEmail: cleanEmail,
            propertyName, villaName, villaQuantities,
            checkIn, checkOut: normalizedCheckOut,
            stayType: pricing.stayType,
            mealPlan: pricing.mealPlan,
            adults, kids, pets,
            regularCount: (pricing.stayType === "one_day" && !pricing.oneDayMealsIncluded) ? 0 : regularCount,
            jainCount: (pricing.stayType === "one_day" && !pricing.oneDayMealsIncluded) ? 0 : jainCount,
            decoration,
            mudBath: pricing.mudBathCharge > 0,
            mudBathPersons: pricing.mudBathCharge > 0 ? pricing.mudBathPersons : 1,
            manualDiscount: pricing.manualDiscount,
            foodType: jainCount > 0 ? "Jain" : "Regular",
        };

        const pdfBuffer = await generateQuotationPDF(quoteData, pricing);

        const bookingUrl = `https://www.galaxiaresorts.com/customerquote?quoteId=${quoteId}`;

        await prisma.quotation.create({
            data: {
                quoteId,
                customerName: cleanName,
                customerPhone: resolvedPhone.storagePhone,
                customerEmail: cleanEmail || null,
                propertyName,
                checkIn,
                checkOut: normalizedCheckOut,
                data: quoteData as any,
                pricing: pricing as any,
                pdfBuffer,
                bookingUrl,
            }
        });

        res.json({
            quoteId,
            customerPhone: resolvedPhone.storagePhone,
            pricing,
            pdfUrl: `https://galaxiaresorts.com/api/quotations/${quoteId}/pdf`,
            bookingUrl,
        });
    } catch (err: any) {
        console.error("[Quotation] Generate error:", err);
        res.status(500).json({ error: err.message || "Failed to generate quotation" });
    }
});

// Helper to recompute live pricing for an existing quotation so edits/overrides always propagate
async function recomputeStoredQuote(entry: any) {
    const q = (entry.data || {}) as any;
    const { livePricing, propertyMeta } = await fetchLivePricing();
    const liveCalculated = calculateQuotePrice({
        propertyName: q.propertyName || entry.propertyName,
        villaName: q.villaName,
        villaQuantities: q.villaQuantities,
        checkIn: q.checkIn || entry.checkIn,
        checkOut: q.checkOut || entry.checkOut,
        adults: q.adults ?? 2,
        kids: q.kids ?? 0,
        pets: q.pets ?? 0,
        decoration: Boolean(q.decoration),
        stayType: q.stayType === "one_day" ? "one_day" : "night",
        mealPlan: q.mealPlan === "without_food" ? "without_food" : "with_lunch",
        mudBath: Boolean(q.mudBath),
        mudBathPersons: Number(q.mudBathPersons) === 2 ? 2 : 1,
        manualDiscount: Number(q.manualDiscount) || 0,
    }, livePricing, propertyMeta);
    return { q: { ...q, quoteId: q.quoteId || entry.quoteId }, pricing: liveCalculated };
}

// GET /api/quotations/:id/data — Return quote data with live site pricing (no auth needed)
router.get("/:id/data", async (req: Request, res: Response) => {
    try {
        const entry = await prisma.quotation.findUnique({
            where: { quoteId: req.params.id as string }
        });
        if (!entry) return res.status(404).json({ error: "Quotation not found or expired" });
        const { pricing } = await recomputeStoredQuote(entry);
        const canonicalBookingUrl = entry.bookingUrl && entry.bookingUrl.includes("://galaxiaresorts.com/")
            ? entry.bookingUrl.replace("://galaxiaresorts.com/", "://www.galaxiaresorts.com/")
            : (entry.bookingUrl || `https://www.galaxiaresorts.com/customerquote?quoteId=${entry.quoteId}`);
        res.json({ data: entry.data, pricing, bookingUrl: canonicalBookingUrl });
    } catch (err: any) {
        console.error("[Quotation] Fetch data error:", err);
        res.status(500).json({ error: "Failed to fetch quotation" });
    }
});

// GET /api/quotations/:id/pdf — Dynamically render PDF with current live prices & overrides
router.get("/:id/pdf", async (req: Request, res: Response) => {
    try {
        const entry = await prisma.quotation.findUnique({
            where: { quoteId: req.params.id as string }
        });
        if (!entry) return res.status(404).json({ error: "Quotation not found or expired" });
        let pdfBuffer: Buffer;
        try {
            const { q, pricing } = await recomputeStoredQuote(entry);
            pdfBuffer = await generateQuotationPDF(q, pricing);
        } catch {
            pdfBuffer = Buffer.from(entry.pdfBuffer);
        }
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `inline; filename="Galaxia-Quotation-${req.params.id}.pdf"`);
        res.send(pdfBuffer);
    } catch (err: any) {
        console.error("[Quotation] Fetch PDF error:", err);
        res.status(500).json({ error: "Failed to fetch quotation PDF" });
    }
});

// GET /api/quotations/:id/download — Dynamically render downloadable PDF with current live prices & overrides
router.get("/:id/download", async (req: Request, res: Response) => {
    try {
        const entry = await prisma.quotation.findUnique({
            where: { quoteId: req.params.id as string }
        });
        if (!entry) return res.status(404).json({ error: "Quotation not found or expired" });
        let pdfBuffer: Buffer;
        try {
            const { q, pricing } = await recomputeStoredQuote(entry);
            pdfBuffer = await generateQuotationPDF(q, pricing);
        } catch {
            pdfBuffer = Buffer.from(entry.pdfBuffer);
        }
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="Galaxia-Quotation-${req.params.id}.pdf"`);
        res.send(pdfBuffer);
    } catch (err: any) {
        console.error("[Quotation] Download PDF error:", err);
        res.status(500).json({ error: "Failed to download quotation PDF" });
    }
});

// POST /api/quotations/:id/send-whatsapp
router.post("/:id/send-whatsapp", async (req: Request, res: Response) => {
    try {
        const id = req.params.id as string;
        const entry = await prisma.quotation.findUnique({
            where: { quoteId: id }
        });
        if (!entry) return res.status(404).json({ error: "Quotation not found or expired" });

        const { q, pricing } = await recomputeStoredQuote(entry);
        const rawTargetPhone = req.body?.customerPhone || entry.customerPhone || q.customerPhone;
        const resolvedPhone = resolveQuotationPhone(rawTargetPhone);
        if (!resolvedPhone) {
            return res.status(400).json({
                success: false,
                pdfSent: false,
                linkSent: false,
                error: "Invalid or missing customer phone number for WhatsApp delivery.",
            });
        }

        const pdfUrl = `https://galaxiaresorts.com/api/quotations/${id}/pdf`;
        const fmtCurrency = (n: number) => `Rs.${(n || 0).toLocaleString("en-IN")}`;

        // Build villa summary for message
        let villaDesc = q.propertyName;
        if (q.villaQuantities && Object.keys(q.villaQuantities).length > 0) {
            const parts = Object.entries(q.villaQuantities)
                .filter(([, qty]) => (qty as number) > 0)
                .map(([name, qty]) => `${name} × ${qty}`);
            villaDesc += ` (${parts.join(", ")})`;
        } else if (q.villaName) {
            villaDesc += ` — ${q.villaName}`;
        }
        const isOneDay = pricing.stayType === "one_day";
        if (isOneDay) {
            villaDesc += " [1-Day Stay: 11 AM – 8 PM]";
        }
        const waCheckIn = isOneDay ? `${q.checkIn} (11 AM)` : q.checkIn;
        const waCheckOut = isOneDay ? `${q.checkIn} (8 PM)` : q.checkOut;

        const pdfSent = await sendWhatsAppTemplateMessage(
            "stay1",
            resolvedPhone.whatsappPhone,
            "staycation_quote_pdf",
            [q.customerName, villaDesc, waCheckIn, waCheckOut, pdfUrl]
        );

        const totalAdults = q.adults;
        const totalKids = q.kids || 0;
        const regularCount = q.regularCount || 0;
        const jainCount = q.jainCount || 0;

        let guestDesc = `${totalAdults} adults${totalKids > 0 ? ', ' + totalKids + ' kids' : ''}`;
        const isAmstelOrAmbrose = villaDesc.includes("Amstel") || villaDesc.includes("Ambrose");
        const showMealsInWa = isOneDay ? pricing.oneDayMealsIncluded : isAmstelOrAmbrose;
        if (showMealsInWa && (regularCount > 0 || jainCount > 0)) {
            guestDesc += ` (${regularCount} Reg, ${jainCount} Jain)`;
        }

        const canonicalBookingUrl = entry.bookingUrl && entry.bookingUrl.includes("://galaxiaresorts.com/")
            ? entry.bookingUrl.replace("://galaxiaresorts.com/", "://www.galaxiaresorts.com/")
            : (entry.bookingUrl || `https://www.galaxiaresorts.com/customerquote?quoteId=${id}`);
        const linkSent = await sendWhatsAppTemplateMessage(
            "stay1",
            resolvedPhone.whatsappPhone,
            "staycation_quote_link",
            [
                q.customerName,
                id,
                villaDesc,
                waCheckIn,
                waCheckOut,
                guestDesc,
                fmtCurrency(pricing.totalAmount),
                canonicalBookingUrl
            ]
        );

        if (!pdfSent && !linkSent) {
            return res.status(502).json({
                success: false,
                pdfSent: false,
                linkSent: false,
                sentTo: resolvedPhone.storagePhone,
                error: `Failed to send quotation via WhatsApp to ${resolvedPhone.storagePhone}. Please verify the guest phone number and WhatsApp API status.`,
            });
        }

        res.json({
            success: pdfSent && linkSent,
            pdfSent,
            linkSent,
            sentTo: resolvedPhone.storagePhone,
        });
    } catch (err: any) {
        console.error("[Quotation] WhatsApp send error:", err);
        res.status(500).json({ error: err.message || "Failed to send WhatsApp" });
    }
});

export default router;
