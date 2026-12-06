// ───────────────────────────────────────────────────────────────
//  Quotation API — Generate quotes, PDFs, and send via WhatsApp
//  Supports multi-villa quotations (Amstel Nest units, Ambrose villas)
// ───────────────────────────────────────────────────────────────

import { Router, Request, Response } from "express";
import prisma from "../lib/prisma";
import { sendWhatsAppTemplateMessage, sendWhatsAppDocument } from "../lib/whatsappService";
import { generateQuotationPDF } from "../lib/pdfService";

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

interface PricingEntry {
    weekday: number; weekend: number; saturday: number;
    extraAdult: number; kidsCharge: number; baseGuests: number;
    weekendBaseGuests?: number; saturdayBaseGuests?: number;
    dateOverrides?: Record<string, { price: number; extraAdult: number; kidsCharge: number; baseGuests: number }>;
}

async function fetchLivePricing(): Promise<Record<string, PricingEntry>> {
    const result: Record<string, PricingEntry> = {};
    const slugs = ["hill-view", "mount-view", "heavenly-villa", "la-paraiso", "amstel-nest", "ambrose", "amara-farms"];

    for (const slug of slugs) {
        try {
            const property = await prisma.property.findFirst({
                where: { slug },
                include: {
                    pricing: { where: { isActive: true } },
                    subProperties: { include: { pricing: { where: { isActive: true } } } },
                },
            });
            if (!property) continue;

            const buildEntry = (rules: any[]): PricingEntry | null => {
                const baseRules = rules.filter((r: any) => !r.overrideDate);
                const overrideRules = rules.filter((r: any) => r.overrideDate);
                const wd = baseRules.find((r: any) => r.dayType === "weekday");
                const we = baseRules.find((r: any) => r.dayType === "weekend");
                const sa = baseRules.find((r: any) => r.dayType === "saturday");
                if (!wd && !we) return null;
                const wdGuests = wd?.personsLabel ? parseInt(wd.personsLabel) || 2 : 2;
                const weGuests = we?.personsLabel ? parseInt(we.personsLabel) || wdGuests : wdGuests;
                const saGuests = sa?.personsLabel ? parseInt(sa.personsLabel) || weGuests : weGuests;
                const entry: PricingEntry = {
                    weekday: wd ? Number(wd.basePrice) : (we ? Number(we.basePrice) : 0),
                    weekend: we ? Number(we.basePrice) : (wd ? Number(wd.basePrice) : 0),
                    saturday: sa ? Number(sa.basePrice) : (we ? Number(we.basePrice) : (wd ? Number(wd.basePrice) : 0)),
                    extraAdult: wd?.extraAdultPrice ? Number(wd.extraAdultPrice) : (we?.extraAdultPrice ? Number(we.extraAdultPrice) : 1000),
                    kidsCharge: wd?.kidsPrice ? Number(wd.kidsPrice) : (we?.kidsPrice ? Number(we.kidsPrice) : 500),
                    baseGuests: wdGuests,
                    weekendBaseGuests: weGuests,
                    saturdayBaseGuests: saGuests,
                };
                // Build dateOverrides from DB override rows
                if (overrideRules.length > 0) {
                    entry.dateOverrides = {};
                    for (const o of overrideRules) {
                        if (o.overrideDate) {
                            const key = o.overrideDate.toISOString().split('T')[0];
                            entry.dateOverrides[key] = {
                                price: Number(o.basePrice),
                                extraAdult: o.extraAdultPrice ? Number(o.extraAdultPrice) : entry.extraAdult,
                                kidsCharge: o.kidsPrice ? Number(o.kidsPrice) : entry.kidsCharge,
                                baseGuests: o.personsLabel ? parseInt(o.personsLabel) || entry.baseGuests : entry.baseGuests,
                            };
                        }
                    }
                }
                return entry;
            };

            const parentEntry = buildEntry(property.pricing);
            if (parentEntry) result[property.name] = parentEntry;

            for (const sp of property.subProperties) {
                const spEntry = buildEntry(sp.pricing);
                if (spEntry) result[`${property.name}/${sp.name.toUpperCase()}`] = spEntry;
            }
        } catch (err) {
            console.warn(`[Quotation] Failed to fetch pricing for ${slug}:`, err);
        }
    }
    return result;
}

// Calculate price for a single unit for the given dates
function calculateUnitPrice(
    propertyName: string, villaName: string | undefined,
    checkIn: string, checkOut: string,
    adults: number, kids: number, pets: number, decoration: boolean,
    livePricing: Record<string, PricingEntry>
) {
    const start = new Date(checkIn + "T00:00:00");
    const end = new Date(checkOut + "T00:00:00");
    const nights = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));

    let roomTotal = 0, extraAdultTotal = 0, extraKidsTotal = 0, specialDiscount = 0;

    for (let i = 0; i < nights; i++) {
        const d = new Date(start); d.setDate(start.getDate() + i);
        const day = d.getDay();
        const isSat = day === 6;
        const isWe = day === 0 || day === 5 || day === 6;

        let basePrice = 0, extraAdultPrice = 0, kidsPrice = 0, baseGuests = 2;

        let resolvedProperty = propertyName;
        let resolvedVilla = villaName;
        if (propertyName.includes(" + ")) {
            const nameToResolve = villaName || propertyName;
            if (nameToResolve === "Standard Cottage" || nameToResolve === "Family Cottage") {
                resolvedProperty = "Amstel Nest";
                resolvedVilla = nameToResolve;
            } else if (["TAKE-1", "ALTA", "SANTORINI", "BAMBOOSA", "CYPRESS"].includes(nameToResolve.toUpperCase())) {
                resolvedProperty = "Ambrose";
                resolvedVilla = nameToResolve;
            } else {
                resolvedProperty = nameToResolve;
                resolvedVilla = undefined;
            }
        }

        // Key lookup
        let liveKey = "";
        if (resolvedProperty.includes("Ambrose") && resolvedVilla) {
            liveKey = `Ambrose/${resolvedVilla.toUpperCase()}`;
        } else if (resolvedProperty.includes("Amstel") && resolvedVilla) {
            liveKey = resolvedVilla.toLowerCase().includes("family")
                ? "Amstel Nest/FAMILY COTTAGE" : "Amstel Nest/STANDARD COTTAGE";
        } else {
            for (const k of Object.keys(livePricing)) {
                if (resolvedProperty.includes(k)) { liveKey = k; break; }
            }
        }

        let lp = livePricing[liveKey];
        if (!lp) {
            const upper = liveKey.toUpperCase();
            for (const [k, v] of Object.entries(livePricing)) {
                if (k.toUpperCase() === upper) { lp = v; break; }
            }
        }
        if (!lp && (resolvedProperty.includes("Amstel") || resolvedProperty.includes("Ambrose"))) {
            lp = livePricing[resolvedProperty.includes("Amstel") ? "Amstel Nest" : "Ambrose"];
        }

        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const is14Aug = dateStr.endsWith("08-14");
        const is15Aug = dateStr.endsWith("08-15");
        const is2Oct = dateStr.endsWith("10-02");
        const is3Oct = dateStr.endsWith("10-03");
        const isFamily = (resolvedVilla || "").toLowerCase().includes("family");

        // Priority 1: Check DB date overrides from livePricing
        if (lp?.dateOverrides?.[dateStr]) {
            const dbOverride = lp.dateOverrides[dateStr];
            basePrice = dbOverride.price;
            extraAdultPrice = dbOverride.extraAdult;
            kidsPrice = dbOverride.kidsCharge;
            baseGuests = dbOverride.baseGuests;
        } else if (is14Aug || is15Aug || is2Oct || is3Oct) {
            // Priority 2: Hardcoded fallback for prime dates (safety net)
            const vName = (resolvedVilla || "").toUpperCase();
            if (resolvedProperty.includes("Amstel")) {
                basePrice = (is14Aug) ? (isFamily ? 11000 : 7950) : (is15Aug) ? (isFamily ? 13500 : 8500) : (is2Oct) ? (isFamily ? 11000 : 6950) : (isFamily ? 13000 : 7950);
                extraAdultPrice = 2000; kidsPrice = 1000; baseGuests = isFamily ? 4 : 2;
            } else if (resolvedProperty.includes("Ambrose")) {
                if (vName.includes("BAMBOOSA")) {
                    basePrice = (is14Aug || is2Oct) ? 12500 : 14000;
                    extraAdultPrice = 2000; kidsPrice = 1000; baseGuests = 4;
                } else if (vName.includes("CYPRESS")) {
                    basePrice = 7500;
                    extraAdultPrice = 2000; kidsPrice = 1000; baseGuests = 2;
                } else {
                    basePrice = is3Oct ? 13000 : (is14Aug || is2Oct) ? 7500 : 9500;
                    extraAdultPrice = 2000; kidsPrice = 1000; baseGuests = is3Oct ? 4 : 2;
                }
            } else if (resolvedProperty.includes("Hill View")) {
                basePrice = 4000; extraAdultPrice = 600; kidsPrice = 400; baseGuests = 2;
            } else if (resolvedProperty.includes("Mount View")) {
                basePrice = 5000; extraAdultPrice = 800; kidsPrice = 500; baseGuests = 2;
            } else if (resolvedProperty.includes("Heavenly")) {
                basePrice = 5950; extraAdultPrice = 800; kidsPrice = 500; baseGuests = 2;
            } else if (resolvedProperty.includes("La Paraiso")) {
                basePrice = (is14Aug || is2Oct) ? 8500 : 9500; extraAdultPrice = 1200; kidsPrice = 800; baseGuests = 4;
            }
        } else if (lp) {
            basePrice = isSat ? lp.saturday : (day === 0 || day === 5) ? lp.weekend : lp.weekday;
            extraAdultPrice = lp.extraAdult; kidsPrice = lp.kidsCharge;
            baseGuests = isSat ? (lp.saturdayBaseGuests || lp.weekendBaseGuests || lp.baseGuests) : (day === 0 || day === 5) ? (lp.weekendBaseGuests || lp.baseGuests) : lp.baseGuests;
        } else {
            // Hardcoded fallback
            if (resolvedProperty.includes("Hill View")) { basePrice = isWe ? 3000 : 2000; extraAdultPrice = 600; kidsPrice = 400; }
            else if (resolvedProperty.includes("Mount View")) { basePrice = isWe ? 4000 : 3000; extraAdultPrice = 800; kidsPrice = 500; }
            else if (resolvedProperty.includes("Heavenly")) { basePrice = isWe ? 4950 : 3950; extraAdultPrice = 800; kidsPrice = 500; }
            else if (resolvedProperty.includes("La Paraiso")) { basePrice = isWe ? 7500 : 4960; extraAdultPrice = 1200; kidsPrice = 800; baseGuests = isWe ? 4 : 2; }
            else if (resolvedProperty.includes("Amstel")) {
                if (isFamily) { basePrice = isSat ? 12000 : (day === 0 || day === 5) ? 10000 : 9000; baseGuests = 4; }
                else { basePrice = isSat ? 6950 : (day === 0 || day === 5) ? 5950 : 4950; baseGuests = 2; }
                extraAdultPrice = 2000; kidsPrice = 1000;
            }
            else if (resolvedProperty.includes("Ambrose")) {
                const vn = (resolvedVilla || "").toUpperCase();
                if (vn.includes("BAMBOOSA")) { basePrice = isSat ? 14000 : (day === 0 || day === 5) ? 12500 : 9500; extraAdultPrice = 2000; kidsPrice = 1000; baseGuests = 4; }
                else if (vn.includes("CYPRESS")) { basePrice = isWe ? 6500 : 5500; extraAdultPrice = 2000; kidsPrice = 1000; baseGuests = 2; }
                else { basePrice = isSat ? 12000 : isWe ? 6500 : 5500; extraAdultPrice = 2000; kidsPrice = 1000; baseGuests = isSat ? 4 : 2; }
            }
        }

        roomTotal += basePrice;
        const exA = Math.max(0, adults - baseGuests);
        const freeKids = Math.max(0, baseGuests - adults);
        const exK = Math.max(0, kids - freeKids);
        const nightExtraCharges = (exA * extraAdultPrice) + (exK * kidsPrice);
        extraAdultTotal += exA * extraAdultPrice;
        extraKidsTotal += exK * kidsPrice;

        // Apply special discount rules per night
        // La Paraiso no longer needs specialDiscount — weekendBaseGuests=4 handles "Up to 4 persons"
        specialDiscount += 0;
    }

    return { nights, roomTotal, extraAdultTotal, extraKidsTotal, specialDiscount };
}

// Dedicated Amara Farms quotation price calculator (pure per-person Option A, Fri-Sun weekend, ₹500/pet)
function calculateAmaraQuotePrice(data: {
    propertyName: string;
    villaName?: string;
    villaQuantities?: Record<string, number>;
    checkIn: string; checkOut: string;
    adults: number; kids: number; pets: number; decoration: boolean;
}, livePricing: Record<string, PricingEntry>) {
    const start = new Date(data.checkIn + "T00:00:00");
    const end = new Date(data.checkOut + "T00:00:00");
    const nights = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 3600 * 24)));

    let coupleUnits = 0;
    let familyUnits = 0;
    if (data.villaQuantities && Object.keys(data.villaQuantities).length > 0) {
        for (const [k, q] of Object.entries(data.villaQuantities)) {
            if ((q || 0) <= 0) continue;
            if (k.toLowerCase().includes("family")) familyUnits += q;
            else coupleUnits += q;
        }
    }
    if (coupleUnits === 0 && familyUnits === 0) {
        if ((data.villaName || data.propertyName || "").toLowerCase().includes("family")) familyUnits = 1;
        else coupleUnits = 1;
    }
    const totalUnits = Math.max(1, coupleUnits + familyUnits);
    const minBaseGuests = (coupleUnits * 2) + (familyUnits * 4);
    const safeAdults = Math.max(0, data.adults || 0);
    const safeKids = Math.max(0, data.kids || 0);
    const billableAdults = Math.max(minBaseGuests, safeAdults);
    const freeKidSlots = Math.max(0, minBaseGuests - safeAdults);
    const billableKids = Math.max(0, safeKids - freeKidSlots);

    const firstVilla = (data.villaName || Object.keys(data.villaQuantities || {})[0] || "Couple Room").toUpperCase();
    const lp = livePricing[`Amara Farms/${firstVilla}`] || livePricing["Amara Farms/COUPLE ROOM"] || livePricing["Amara Farms"];
    const minMult = firstVilla.includes("FAMILY") ? 4 : 2;

    let totalRoomTotal = 0;
    let totalExtraKids = 0;

    for (let i = 0; i < nights; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const day = d.getDay();
        const isWe = day === 0 || day === 5 || day === 6;
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

        let adultRate = isWe ? 1800 : 1200;
        let kidRate = 800;

        if (lp?.dateOverrides?.[dateStr]) {
            const ov = lp.dateOverrides[dateStr];
            adultRate = ov.extraAdult > 0 ? ov.extraAdult : Math.round((ov.price || adultRate * minMult) / minMult);
            if (ov.kidsCharge > 0) kidRate = ov.kidsCharge;
        } else if (lp) {
            if (isWe) {
                const base = lp.weekend || 0;
                adultRate = base > 0 ? Math.round(base / minMult) : 1800;
            } else {
                adultRate = lp.extraAdult > 0 ? lp.extraAdult : 1200;
            }
            if (lp.kidsCharge > 0) kidRate = lp.kidsCharge;
        }

        totalRoomTotal += billableAdults * adultRate;
        totalExtraKids += billableKids * kidRate;
    }

    const DECORATION_PRICE = 2000;
    const petCharge = (data.pets || 0) * 500;
    const baseAmount = Math.round(totalRoomTotal + totalExtraKids + petCharge);
    const gstAmount = Math.round(baseAmount * 0.05);
    const finalTotal = Math.round((baseAmount + gstAmount + (data.decoration ? DECORATION_PRICE : 0)) / 10) * 10;

    return {
        nights,
        totalUnits: Math.max(1, totalUnits),
        roomTotal: Math.round(totalRoomTotal),
        extraAdultCharge: 0,
        extraKidsCharge: Math.round(totalExtraKids),
        decorationCharge: data.decoration ? DECORATION_PRICE : 0,
        subtotal: baseAmount,
        specialDiscount: 0,
        gstAmount,
        gst: gstAmount,
        petCharge,
        petCharges: petCharge,
        totalAmount: finalTotal,
        nightlyRoomRate: nights > 0 ? Math.round(totalRoomTotal / nights) : 0,
    };
}

// Full pricing calc — supports multi-villa via villaQuantities
function calculateQuotePrice(data: {
    propertyName: string;
    villaName?: string;
    villaQuantities?: Record<string, number>; // e.g. { "Standard Cottage": 3 } or { "TAKE-1": 1, "ALTA": 1 }
    checkIn: string; checkOut: string;
    adults: number; kids: number; pets: number; decoration: boolean;
}, livePricing: Record<string, PricingEntry>) {
    if ((data.propertyName || "").toLowerCase().includes("amara")) {
        return calculateAmaraQuotePrice(data, livePricing);
    }

    let totalRoomTotal = 0;
    let totalExtraAdult = 0;
    let totalExtraKids = 0;
    let totalSpecialDiscount = 0;
    let nights = 0;
    let totalUnits = 0;

    if (data.villaQuantities && Object.keys(data.villaQuantities).length > 0) {
        // Multi-villa: calculate per villa type × quantity
        for (const [villaName, qty] of Object.entries(data.villaQuantities)) {
            if (qty <= 0) continue;
            const unit = calculateUnitPrice(
                data.propertyName, villaName,
                data.checkIn, data.checkOut,
                data.adults, data.kids, 0, false,
                livePricing
            );
            totalRoomTotal += unit.roomTotal * qty;
            totalExtraAdult += unit.extraAdultTotal * qty;
            totalExtraKids += unit.extraKidsTotal * qty;
            totalSpecialDiscount += unit.specialDiscount * qty;
            nights = unit.nights;
            totalUnits += qty;
        }
    } else {
        // Single villa/property
        const unit = calculateUnitPrice(
            data.propertyName, data.villaName,
            data.checkIn, data.checkOut,
            data.adults, data.kids, 0, false,
            livePricing
        );
        totalRoomTotal = unit.roomTotal;
        totalExtraAdult = unit.extraAdultTotal;
        totalExtraKids = unit.extraKidsTotal;
        totalSpecialDiscount = unit.specialDiscount;
        nights = unit.nights;
        totalUnits = 1;
    }

    const DECORATION_PRICE = 2000;
    const petCharge = data.pets * 600;
    const baseSubtotal = totalRoomTotal + totalExtraAdult + totalExtraKids + petCharge;

    const baseAmount = Math.round(baseSubtotal - totalSpecialDiscount);
    const gstAmount = Math.round(baseAmount * 0.05);
    let finalTotal = baseAmount + gstAmount + (data.decoration ? DECORATION_PRICE : 0);
    finalTotal = Math.round(finalTotal / 10) * 10;

    return {
        nights,
        totalUnits,
        roomTotal: Math.round(totalRoomTotal),
        extraAdultCharge: Math.round(totalExtraAdult),
        extraKidsCharge: Math.round(totalExtraKids),
        decorationCharge: data.decoration ? DECORATION_PRICE : 0,
        subtotal: baseAmount,
        specialDiscount: totalSpecialDiscount,
        gstAmount,
        gst: gstAmount,
        petCharge,
        petCharges: petCharge,
        totalAmount: finalTotal,
        nightlyRoomRate: nights > 0 ? Math.round(totalRoomTotal / nights) : 0,
    };
}

// ── Routes ──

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
        } = req.body;

        if (!customerName || !customerPhone || !propertyName || !checkIn || !checkOut) {
            return res.status(400).json({ error: "Missing required fields: customerName, customerPhone, propertyName, checkIn, checkOut" });
        }

        const livePricing = await fetchLivePricing();
        const pricing = calculateQuotePrice({
            propertyName, villaName, villaQuantities,
            checkIn, checkOut, adults, kids, pets, decoration,
        }, livePricing);

        const quoteId = `GQ-${Date.now().toString(36).toUpperCase()}`;

        const quoteData = {
            quoteId, customerName, customerPhone, customerEmail,
            propertyName, villaName, villaQuantities,
            checkIn, checkOut,
            adults, kids, pets, regularCount, jainCount, decoration,
            foodType: jainCount > 0 ? "Jain" : "Regular",
        };

        const pdfBuffer = await generateQuotationPDF(quoteData, pricing);

        const bookingUrl = `https://www.galaxiaresorts.com/customerquote?quoteId=${quoteId}`;

        await prisma.quotation.create({
            data: {
                quoteId,
                customerName,
                customerPhone,
                customerEmail: customerEmail || null,
                propertyName,
                checkIn,
                checkOut,
                data: quoteData as any,
                pricing: pricing as any,
                pdfBuffer,
                bookingUrl,
            }
        });

        res.json({ quoteId, pricing, pdfUrl: `https://galaxiaresorts.com/api/quotations/${quoteId}/pdf`, bookingUrl });
    } catch (err: any) {
        console.error("[Quotation] Generate error:", err);
        res.status(500).json({ error: err.message || "Failed to generate quotation" });
    }
});

// GET /api/quotations/:id/data — Return quote data for customer page (no auth needed)
router.get("/:id/data", async (req: Request, res: Response) => {
    try {
        const entry = await prisma.quotation.findUnique({
            where: { quoteId: req.params.id as string }
        });
        if (!entry) return res.status(404).json({ error: "Quotation not found or expired" });
        res.json({ data: entry.data, pricing: entry.pricing, bookingUrl: entry.bookingUrl });
    } catch (err: any) {
        console.error("[Quotation] Fetch data error:", err);
        res.status(500).json({ error: "Failed to fetch quotation" });
    }
});

// GET /api/quotations/:id/pdf
router.get("/:id/pdf", async (req: Request, res: Response) => {
    try {
        const entry = await prisma.quotation.findUnique({
            where: { quoteId: req.params.id as string }
        });
        if (!entry) return res.status(404).json({ error: "Quotation not found or expired" });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `inline; filename="Galaxia-Quotation-${req.params.id}.pdf"`);
        res.send(entry.pdfBuffer);
    } catch (err: any) {
        console.error("[Quotation] Fetch PDF error:", err);
        res.status(500).json({ error: "Failed to fetch quotation PDF" });
    }
});

// GET /api/quotations/:id/download
router.get("/:id/download", async (req: Request, res: Response) => {
    try {
        const entry = await prisma.quotation.findUnique({
            where: { quoteId: req.params.id as string }
        });
        if (!entry) return res.status(404).json({ error: "Quotation not found or expired" });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="Galaxia-Quotation-${req.params.id}.pdf"`);
        res.send(entry.pdfBuffer);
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

        const targetPhone = "8237309564";
        const pdfUrl = `https://galaxiaresorts.com/api/quotations/${id}/pdf`;
        const q = entry.data as any;
        const pricing = entry.pricing as any;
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

        const pdfSent = await sendWhatsAppTemplateMessage(
            "stay1",
            targetPhone,
            "staycation_quote_pdf",
            [q.customerName, villaDesc, q.checkIn, q.checkOut, pdfUrl]
        );

        const totalAdults = q.adults;
        const totalKids = q.kids || 0;
        const regularCount = q.regularCount || 0;
        const jainCount = q.jainCount || 0;

        let guestDesc = `${totalAdults} adults${totalKids > 0 ? ', ' + totalKids + ' kids' : ''}`;
        const isAmstelOrAmbrose = villaDesc.includes("Amstel") || villaDesc.includes("Ambrose");
        if (isAmstelOrAmbrose && (regularCount > 0 || jainCount > 0)) {
            guestDesc += ` (${regularCount} Reg, ${jainCount} Jain)`;
        }

        const linkSent = await sendWhatsAppTemplateMessage(
            "stay1",
            targetPhone,
            "staycation_quote_link",
            [
                q.customerName,
                id,
                villaDesc,
                q.checkIn,
                q.checkOut,
                guestDesc,
                fmtCurrency(pricing.totalAmount),
                entry.bookingUrl
            ]
        );

        res.json({ success: true, pdfSent, linkSent, sentTo: targetPhone });
    } catch (err: any) {
        console.error("[Quotation] WhatsApp send error:", err);
        res.status(500).json({ error: err.message || "Failed to send WhatsApp" });
    }
});

export default router;
