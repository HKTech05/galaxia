import { Router } from "express";
import prisma from "../lib/prisma";
import { authMiddleware, AuthRequest, requireRole } from "../middleware/auth";
import { AMARA_COUPLE_SLUG, AMARA_PROPERTY_SLUG, getAmaraPropertyAvailability } from "../lib/amaraFarms";

const router = Router();

// GET /api/properties/active-slugs — Public: returns slugs of active properties + sub-properties + DD screens
router.get("/active-slugs", async (_req, res) => {
    try {
        const properties = await prisma.property.findMany({
            select: { slug: true, isActive: true, subProperties: { select: { slug: true, isActive: true } } },
        });
        const result: { slug: string; isActive: boolean; type?: string; subSlugs?: { slug: string; isActive: boolean }[] }[] = [];
        for (const p of properties) {
            result.push({
                slug: p.slug,
                isActive: p.isActive,
                subSlugs: p.subProperties.map(s => ({ slug: s.slug, isActive: s.isActive })),
            });
        }
        // DD Screens
        const screens = await prisma.ddScreen.findMany({ select: { slug: true, isActive: true } });
        for (const s of screens) {
            result.push({ slug: s.slug, isActive: s.isActive, type: "dd-screen" });
        }
        return res.json(result);
    } catch (error) {
        console.error("Active slugs error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// =================== DRIVER PRICING ===================

// GET /api/properties/driver-pricing — Public: returns all driver pricing (base + overrides)
router.get("/driver-pricing", async (_req, res) => {
    try {
        const rows = await prisma.driverPricing.findMany({ orderBy: [{ type: "asc" }, { overrideDate: "asc" }] });
        return res.json(rows);
    } catch (error) {
        console.error("Driver pricing fetch error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// PATCH /api/properties/driver-pricing — Update base prices (no date)
router.patch("/driver-pricing", authMiddleware, requireRole("owner", "developer", "admin", "superadmin"), async (req: AuthRequest, res) => {
    try {
        const { stay, food, stay_food } = req.body;
        const updates: any[] = [];
        for (const [type, price] of [["stay", stay], ["food", food], ["stay_food", stay_food]]) {
            if (price !== undefined && price !== null) {
                const existing = await prisma.driverPricing.findFirst({ where: { type: type as string, overrideDate: null } });
                if (existing) {
                    updates.push(prisma.driverPricing.update({ where: { id: existing.id }, data: { basePrice: parseInt(String(price)) } }));
                } else {
                    updates.push(prisma.driverPricing.create({ data: { type: type as string, basePrice: parseInt(String(price)) } }));
                }
            }
        }
        await prisma.$transaction(updates);
        return res.json({ success: true });
    } catch (error) {
        console.error("Driver pricing update error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// POST /api/properties/driver-pricing/override — Create date override
router.post("/driver-pricing/override", authMiddleware, requireRole("owner", "developer", "admin", "superadmin"), async (req: AuthRequest, res) => {
    try {
        const { type, date, price } = req.body;
        if (!type || !date || !price) return res.status(400).json({ error: "type, date, and price are required" });
        const overrideDate = new Date(date + "T00:00:00.000Z");
        // Upsert: delete existing override for same type+date, then create
        await prisma.driverPricing.deleteMany({ where: { type, overrideDate } });
        const created = await prisma.driverPricing.create({
            data: { type, basePrice: parseInt(String(price)), overrideDate }
        });
        return res.json({ success: true, id: created.id });
    } catch (error) {
        console.error("Driver pricing override error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// DELETE /api/properties/driver-pricing/:id — Delete a driver pricing override
router.delete("/driver-pricing/:id", authMiddleware, requireRole("owner", "developer", "admin", "superadmin"), async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        const row = await prisma.driverPricing.findUnique({ where: { id } });
        if (!row) return res.status(404).json({ error: "Not found" });
        if (!row.overrideDate) return res.status(400).json({ error: "Cannot delete base pricing row" });
        await prisma.driverPricing.delete({ where: { id } });
        return res.json({ success: true });
    } catch (error) {
        console.error("Driver pricing delete error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// GET /api/properties/all — Admin: list ALL properties (including inactive)
router.get("/all", authMiddleware, requireRole("owner", "developer", "manager"), async (_req, res) => {
    try {
        const properties = await prisma.property.findMany({
            orderBy: { displayOrder: "asc" },
            include: {
                subProperties: { orderBy: { displayOrder: "asc" } },
                pricing: { where: { isActive: true }, orderBy: { dayType: "asc" } },
            },
        });

        const flattened: any[] = [];
        for (const p of properties) {
            if (p.slug === "ambrose" || p.slug === "amstel-nest" || p.slug === AMARA_PROPERTY_SLUG) {
                // Return sub-properties as flattened items
                for (const sp of p.subProperties) {
                    flattened.push({
                        ...p,
                        id: `sp-${sp.id}`,
                        realId: sp.id,
                        entityType: 'subProperty',
                        name: p.slug === 'ambrose'
                            ? `${sp.name} (Ambrose)`
                            : p.slug === AMARA_PROPERTY_SLUG
                                ? `${sp.name} (Amara Farms)`
                                : `${sp.name} (Amstelnest)`,
                        subProperties: [], // already flattened
                    });
                }
            } else {
                flattened.push({
                    ...p,
                    entityType: 'property',
                    realId: p.id,
                });
            }
        }

        // Add DD Screens
        const screens = await prisma.ddScreen.findMany({ orderBy: { displayOrder: "asc" } });
        for (const s of screens) {
            flattened.push({
                id: `dd-${s.id}`,
                realId: s.id,
                entityType: 'ddScreen',
                name: `${s.name} (Digital Diaries)`,
                slug: s.slug,
                type: 'dd',
                isActive: s.isActive,
                location: 'Karjat',
                image: s.imageUrl,
            });
        }

        return res.json(flattened);
    } catch (error) {
        console.error("Properties admin list error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// GET /api/properties/all-nested — Admin: list properties with nested sub-properties + DD data
router.get("/all-nested", authMiddleware, requireRole("owner", "developer", "manager"), async (_req, res) => {
    try {
        const properties = await prisma.property.findMany({
            orderBy: { displayOrder: "asc" },
            include: {
                subProperties: {
                    orderBy: { displayOrder: "asc" },
                    include: { pricing: { where: { isActive: true }, orderBy: { dayType: "asc" } } },
                },
                pricing: { where: { isActive: true }, orderBy: { dayType: "asc" } },
            },
        });

        // Fetch DD screens and packages separately
        const ddScreens = await prisma.ddScreen.findMany({ orderBy: { displayOrder: "asc" } });
        const ddPackages = await prisma.ddPackage.findMany({
            where: { isActive: true },
            include: { pricing: { orderBy: { hours: "asc" }, include: { overrides: true } } },
        });

        // Attach DD data to the Digital Diaries property
        const enriched = properties.map(p => {
            if (p.slug === "digital-diaries") {
                return { ...p, ddScreens, ddPackages };
            }
            return p;
        });

        return res.json(enriched);
    } catch (error) {
        console.error("Properties nested list error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// PATCH /api/properties/sub/:id/toggle — Toggle sub-property active status
router.patch("/sub/:id/toggle", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        const sp = await prisma.subProperty.findUnique({ where: { id } });
        if (!sp) return res.status(404).json({ error: "Sub-property not found" });
        const updated = await prisma.subProperty.update({
            where: { id },
            data: { isActive: !sp.isActive },
        });
        return res.json(updated);
    } catch (error) {
        console.error("Toggle sub-property error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// PATCH /api/properties/sub/:id/unit-count — Update sub-property unitCount
router.patch("/sub/:id/unit-count", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        const { unitCount } = req.body;
        if (unitCount === undefined || unitCount < 0) return res.status(400).json({ error: "Valid unitCount required" });
        const updated = await prisma.subProperty.update({
            where: { id },
            data: { unitCount: parseInt(unitCount) },
        });
        return res.json(updated);
    } catch (error) {
        console.error("Update unit count error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// PATCH /api/properties/sub/:id/pricing — Update/create sub-property pricing
router.patch("/sub/:id/pricing", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const subId = parseInt(req.params.id as string);
        const { weekday, weekend, saturday, extraGuest, extraKid } = req.body;
        const sp = await prisma.subProperty.findUnique({ where: { id: subId } });
        if (!sp) return res.status(404).json({ error: "Sub-property not found" });

        const extraFields: any = {};
        if (extraGuest !== undefined) extraFields.extraAdultPrice = extraGuest;
        if (extraKid !== undefined) extraFields.kidsPrice = extraKid;

        for (const [dayType, price] of [["weekday", weekday], ["weekend", weekend], ["saturday", saturday]] as [string, number | undefined][]) {
            if (price === undefined) continue;
            const existing = await prisma.propertyPricing.findFirst({
                where: { subPropertyId: subId, dayType, overrideDate: null, isActive: true },
            });
            if (existing) {
                await prisma.propertyPricing.update({
                    where: { id: existing.id },
                    data: { basePrice: price, ...extraFields },
                });
            } else {
                await prisma.propertyPricing.create({
                    data: { subPropertyId: subId, propertyId: sp.propertyId, dayType, basePrice: price, extraAdultPrice: extraGuest || 0, kidsPrice: extraKid || 0 },
                });
            }
        }
        if (Object.keys(extraFields).length > 0 && weekday === undefined && weekend === undefined && saturday === undefined) {
            await prisma.propertyPricing.updateMany({
                where: { subPropertyId: subId, overrideDate: null, isActive: true },
                data: extraFields,
            });
        }
        return res.json({ success: true });
    } catch (error) {
        console.error("Sub-property pricing error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// POST /api/properties/sub/:id/date-pricing — Date override for sub-property
router.post("/sub/:id/date-pricing", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const subId = parseInt(req.params.id as string);
        const { date, price, extraAdult, extraKid } = req.body;
        if (!date || !price) return res.status(400).json({ error: "date and price required" });
        const overrideDate = new Date(date); overrideDate.setUTCHours(0, 0, 0, 0);
        const existing = await prisma.propertyPricing.findFirst({ where: { subPropertyId: subId, overrideDate, isActive: true } });
        if (existing) {
            const updateData: any = { basePrice: parseInt(price) };
            if (extraAdult !== undefined) updateData.extraAdultPrice = extraAdult;
            if (extraKid !== undefined) updateData.kidsPrice = extraKid;
            await prisma.propertyPricing.update({ where: { id: existing.id }, data: updateData });
        } else {
            const dow = overrideDate.getUTCDay();
            const dayType = dow === 6 ? "saturday" : (dow === 0 || dow === 5) ? "weekend" : "weekday";
            const sp = await prisma.subProperty.findUnique({ where: { id: subId } });
            // Inherit fields from base day-type row (or weekend fallback)
            const baseRow = await prisma.propertyPricing.findFirst({
                where: { subPropertyId: subId, dayType, overrideDate: null, isActive: true },
            }) || await prisma.propertyPricing.findFirst({
                where: { subPropertyId: subId, dayType: "weekend", overrideDate: null, isActive: true },
            });
            await prisma.propertyPricing.create({
                data: {
                    subPropertyId: subId, propertyId: sp?.propertyId, dayType, basePrice: parseInt(price), overrideDate,
                    specialLabel: `Override ${date}`,
                    personsLabel: baseRow?.personsLabel || null,
                    extraAdultPrice: extraAdult !== undefined ? extraAdult : (baseRow?.extraAdultPrice || 0),
                    kidsPrice: extraKid !== undefined ? extraKid : (baseRow?.kidsPrice || 0),
                },
            });
        }
        return res.json({ success: true, message: `Price ₹${price} set for ${date}` });
    } catch (error) {
        console.error("Sub date pricing error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// PATCH /api/properties/amara/pricing — Dedicated per-person pricing update for Amara Farms
router.patch("/amara/pricing", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const { weekdayAdult, weekendAdult, kidsRate } = req.body;
        const amara = await prisma.property.findUnique({
            where: { slug: AMARA_PROPERTY_SLUG },
            include: { subProperties: true },
        });
        if (!amara) return res.status(404).json({ error: "Amara Farms property not found" });

        const upsertRate = async (subPropertyId: number | null, dayType: "weekday" | "weekend", adultRate: number | undefined, minMult: number, kidPrice: number | undefined) => {
            if (adultRate === undefined && kidPrice === undefined) return;
            const existing = await prisma.propertyPricing.findFirst({
                where: { propertyId: amara.id, subPropertyId, dayType, overrideDate: null, isActive: true },
            });
            const dataUpdate: any = {};
            if (adultRate !== undefined) {
                dataUpdate.extraAdultPrice = adultRate;
                dataUpdate.basePrice = adultRate * minMult;
            }
            if (kidPrice !== undefined) {
                dataUpdate.kidsPrice = kidPrice;
            }
            if (existing) {
                await prisma.propertyPricing.update({ where: { id: existing.id }, data: dataUpdate });
            } else if (adultRate !== undefined) {
                await prisma.propertyPricing.create({
                    data: {
                        propertyId: amara.id,
                        subPropertyId,
                        dayType,
                        basePrice: adultRate * minMult,
                        extraAdultPrice: adultRate,
                        kidsPrice: kidPrice ?? 800,
                        kidsAgeRange: "5-12 yrs",
                    },
                });
            }
        };

        await upsertRate(null, "weekday", weekdayAdult, 2, kidsRate);
        await upsertRate(null, "weekend", weekendAdult, 2, kidsRate);
        for (const sp of amara.subProperties) {
            const mult = sp.slug === AMARA_COUPLE_SLUG ? 2 : 4;
            await upsertRate(sp.id, "weekday", weekdayAdult, mult, kidsRate);
            await upsertRate(sp.id, "weekend", weekendAdult, mult, kidsRate);
        }
        return res.json({ success: true });
    } catch (error) {
        console.error("Amara pricing update error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// POST /api/properties/amara/date-pricing — Dedicated per-person date override for Amara Farms
router.post("/amara/date-pricing", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const { date, adultRate, kidsRate } = req.body;
        if (!date || adultRate === undefined) {
            return res.status(400).json({ error: "date and adultRate are required" });
        }
        const parsedAdult = parseInt(adultRate);
        if (isNaN(parsedAdult) || parsedAdult <= 0) {
            return res.status(400).json({ error: "Valid adultRate required" });
        }
        const parsedKid = kidsRate !== undefined ? parseInt(kidsRate) : undefined;
        const overrideDate = new Date(date);
        overrideDate.setUTCHours(0, 0, 0, 0);
        const dow = overrideDate.getUTCDay();
        const dayType = (dow === 5 || dow === 6 || dow === 0) ? "weekend" : "weekday";

        const amara = await prisma.property.findUnique({
            where: { slug: AMARA_PROPERTY_SLUG },
            include: { subProperties: true },
        });
        if (!amara) return res.status(404).json({ error: "Amara Farms property not found" });

        const targets: { subId: number | null; mult: number }[] = [
            { subId: null, mult: 2 },
            ...amara.subProperties.map(sp => ({ subId: sp.id, mult: sp.slug === AMARA_COUPLE_SLUG ? 2 : 4 })),
        ];

        for (const t of targets) {
            const existing = await prisma.propertyPricing.findFirst({
                where: { propertyId: amara.id, subPropertyId: t.subId, overrideDate, isActive: true },
            });
            if (existing) {
                await prisma.propertyPricing.update({
                    where: { id: existing.id },
                    data: {
                        basePrice: parsedAdult * t.mult,
                        extraAdultPrice: parsedAdult,
                        ...(parsedKid !== undefined ? { kidsPrice: parsedKid } : {}),
                    },
                });
            } else {
                const baseRow = await prisma.propertyPricing.findFirst({
                    where: { propertyId: amara.id, subPropertyId: t.subId, dayType, overrideDate: null, isActive: true },
                });
                await prisma.propertyPricing.create({
                    data: {
                        propertyId: amara.id,
                        subPropertyId: t.subId,
                        dayType,
                        basePrice: parsedAdult * t.mult,
                        extraAdultPrice: parsedAdult,
                        kidsPrice: parsedKid !== undefined ? parsedKid : (baseRow?.kidsPrice || 800),
                        kidsAgeRange: baseRow?.kidsAgeRange || "5-12 yrs",
                        personsLabel: baseRow?.personsLabel || null,
                        overrideDate,
                        specialLabel: `Override ${date}`,
                    },
                });
            }
        }
        return res.json({ success: true, message: `Per-person override ₹${parsedAdult} pp set for ${date}` });
    } catch (error) {
        console.error("Amara date pricing error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// PATCH /api/properties/:id/pricing — Update property pricing (upsert pattern)
router.patch("/:id/pricing", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        const { weekday, weekend, saturday, extraGuest, extraKid } = req.body;

        const extraFields: any = {};
        if (extraGuest !== undefined) extraFields.extraAdultPrice = extraGuest;
        if (extraKid !== undefined) extraFields.kidsPrice = extraKid;

        for (const [dayType, price] of [["weekday", weekday], ["weekend", weekend], ["saturday", saturday]] as [string, number | undefined][]) {
            if (price === undefined) continue;
            const existing = await prisma.propertyPricing.findFirst({
                where: { propertyId: id, subPropertyId: null, dayType, overrideDate: null, isActive: true },
            });
            if (existing) {
                await prisma.propertyPricing.update({
                    where: { id: existing.id },
                    data: { basePrice: price, ...extraFields },
                });
            } else {
                await prisma.propertyPricing.create({
                    data: { propertyId: id, dayType, basePrice: price, extraAdultPrice: extraGuest || 0, kidsPrice: extraKid || 0 },
                });
            }
        }

        // If only extra charges changed (no base prices), update all existing rows
        if (Object.keys(extraFields).length > 0 && weekday === undefined && weekend === undefined && saturday === undefined) {
            await prisma.propertyPricing.updateMany({
                where: { propertyId: id, subPropertyId: null, overrideDate: null, isActive: true },
                data: extraFields,
            });
        }

        return res.json({ success: true });
    } catch (error) {
        console.error("Update pricing error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// POST /api/properties/:id/date-pricing — Set price for a specific date
router.post("/:id/date-pricing", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const propertyId = parseInt(req.params.id as string);
        const { date, price, extraAdult, extraKid } = req.body;
        if (!date || !price) return res.status(400).json({ error: "date and price required" });

        const overrideDate = new Date(date);
        overrideDate.setUTCHours(0, 0, 0, 0);

        // Check if override already exists for this date
        const existing = await prisma.propertyPricing.findFirst({
            where: { propertyId, subPropertyId: null, overrideDate, isActive: true },
        });

        if (existing) {
            const updateData: any = { basePrice: parseInt(price) };
            if (extraAdult !== undefined) updateData.extraAdultPrice = extraAdult;
            if (extraKid !== undefined) updateData.kidsPrice = extraKid;
            await prisma.propertyPricing.update({
                where: { id: existing.id },
                data: updateData,
            });
        } else {
            // Determine day type from the date
            const dow = overrideDate.getUTCDay();
            const dayType = dow === 6 ? "saturday" : (dow === 0 || dow === 5) ? "weekend" : "weekday";
            // Inherit fields from base day-type row (or weekend fallback)
            const baseRow = await prisma.propertyPricing.findFirst({
                where: { propertyId, subPropertyId: null, dayType, overrideDate: null, isActive: true },
            }) || await prisma.propertyPricing.findFirst({
                where: { propertyId, subPropertyId: null, dayType: "weekend", overrideDate: null, isActive: true },
            });
            await prisma.propertyPricing.create({
                data: {
                    propertyId,
                    dayType,
                    basePrice: parseInt(price),
                    overrideDate,
                    specialLabel: `Override ${date}`,
                    personsLabel: baseRow?.personsLabel || null,
                    extraAdultPrice: extraAdult !== undefined ? extraAdult : (baseRow?.extraAdultPrice || 0),
                    kidsPrice: extraKid !== undefined ? extraKid : (baseRow?.kidsPrice || 0),
                },
            });
        }

        return res.json({ success: true, message: `Price set to ₹${price} for ${date}` });
    } catch (error) {
        console.error("Date pricing error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// DELETE /api/properties/pricing/:id — Delete a specific pricing override row
router.delete("/pricing/:id", authMiddleware, requireRole("owner", "developer", "manager"), async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        const row = await prisma.propertyPricing.findUnique({ where: { id } });
        if (!row) return res.status(404).json({ error: "Pricing row not found" });
        if (!row.overrideDate) return res.status(400).json({ error: "Cannot delete base pricing row. Use edit instead." });
        await prisma.propertyPricing.delete({ where: { id } });
        return res.json({ success: true, message: "Override deleted" });
    } catch (error) {
        console.error("Delete pricing error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// PATCH /api/properties/dd-screen/:id/toggle — Toggle DD screen active status
router.patch("/dd-screen/:id/toggle", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        const screen = await prisma.ddScreen.findUnique({ where: { id } });
        if (!screen) return res.status(404).json({ error: "Screen not found" });
        const updated = await prisma.ddScreen.update({
            where: { id },
            data: { isActive: !screen.isActive },
        });
        return res.json(updated);
    } catch (error) {
        console.error("Toggle DD screen error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// PATCH /api/properties/dd-package-pricing/:id — Update DD package pricing row
router.patch("/dd-package-pricing/:id", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        const { weekdayPrice, weekendPrice, weekdayDiscount, weekendDiscount } = req.body;
        const data: any = {};
        if (weekdayPrice !== undefined) data.weekdayPrice = parseInt(weekdayPrice);
        if (weekendPrice !== undefined) data.weekendPrice = parseInt(weekendPrice);
        if (weekdayDiscount !== undefined) data.weekdayDiscount = parseInt(weekdayDiscount);
        if (weekendDiscount !== undefined) data.weekendDiscount = parseInt(weekendDiscount);
        const updated = await prisma.ddPackagePricing.update({ where: { id }, data });
        return res.json(updated);
    } catch (error) {
        console.error("Update DD pricing error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// GET /api/properties/dd-override-test — debug endpoint
router.get("/dd-override-test", (req, res) => {
    console.log("DD override test endpoint hit");
    return res.json({ ok: true, message: "DD override route is reachable" });
});

// POST /api/properties/dd-override — Create/update DD pricing override for a date
router.post("/dd-override", authMiddleware, requireRole("owner", "developer", "manager"), async (req: AuthRequest, res) => {
    try {
        console.log("DD Override request received:", JSON.stringify(req.body));
        const { pricingId, date, price } = req.body;
        if (!pricingId || !date || price === undefined) return res.status(400).json({ error: "pricingId, date and price required" });
        const overrideDate = new Date(date);
        overrideDate.setUTCHours(0, 0, 0, 0);
        const override = await prisma.ddPricingOverride.upsert({
            where: { pricingId_overrideDate: { pricingId: parseInt(pricingId), overrideDate } },
            update: { price: parseInt(price) },
            create: { pricingId: parseInt(pricingId), overrideDate, price: parseInt(price) },
        });
        return res.json({ success: true, message: `DD override set to ₹${price} for ${date}`, override });
    } catch (error) {
        console.error("DD override error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// DELETE /api/properties/dd-override/:id — Delete a specific DD pricing override
router.delete("/dd-override/:id", authMiddleware, requireRole("owner", "developer", "manager"), async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        const row = await prisma.ddPricingOverride.findUnique({ where: { id } });
        if (!row) return res.status(404).json({ error: "DD override not found" });
        await prisma.ddPricingOverride.delete({ where: { id } });
        return res.json({ success: true, message: "DD override deleted" });
    } catch (error) {
        console.error("Delete DD override error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// PATCH /api/properties/dd-package/:id — Update DD package (extra person price, addon pricing)
router.patch("/dd-package/:id", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const id = parseInt(req.params.id as string);
        const { extraPersonPrice, addonPricing, extraHourRate } = req.body;
        const data: any = {};
        if (extraPersonPrice !== undefined) data.extraPersonPrice = parseInt(extraPersonPrice);
        if (addonPricing !== undefined) data.addonPricing = addonPricing;
        if (extraHourRate !== undefined) data.extraHourRate = parseInt(extraHourRate);
        const updated = await prisma.ddPackage.update({ where: { id }, data });
        return res.json(updated);
    } catch (error) {
        console.error("Update DD package error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

router.patch("/:id", authMiddleware, requireRole("owner", "developer"), async (req: AuthRequest, res) => {
    try {
        const idStr = req.params.id as string;
        const { isActive, weekdayPrice, weekendPrice, maxGuests, name, location } = req.body;
        
        // Handle flattened IDs: sp-ID or dd-ID or numeric
        if (idStr.startsWith("sp-")) {
            const realId = parseInt(idStr.replace("sp-", ""));
            const data: any = {};
            if (isActive !== undefined) data.isActive = isActive;
            if (name !== undefined) data.name = name;
            
            const sp = await prisma.subProperty.update({
                where: { id: realId },
                data
            });
            return res.json(sp);
        } else if (idStr.startsWith("dd-")) {
            const realId = parseInt(idStr.replace("dd-", ""));
            const data: any = {};
            if (isActive !== undefined) data.isActive = isActive;
            if (name !== undefined) data.name = name;
            
            const dd = await prisma.ddScreen.update({
                where: { id: realId },
                data
            });
            return res.json(dd);
        }

        const id = parseInt(idStr);
        const data: any = {};
        if (isActive !== undefined) data.isActive = isActive;
        if (weekdayPrice !== undefined) data.weekdayPrice = parseFloat(weekdayPrice);
        if (weekendPrice !== undefined) data.weekendPrice = parseFloat(weekendPrice);
        if (maxGuests !== undefined) data.maxGuests = parseInt(maxGuests);
        if (name !== undefined) data.name = name;
        if (location !== undefined) data.location = location;
        if (req.body.securityDeposit !== undefined) data.securityDeposit = parseInt(req.body.securityDeposit);
        if (req.body.configuration !== undefined) data.configuration = req.body.configuration;

        const property = await prisma.property.update({
            where: { id },
            data,
        });
        return res.json(property);
    } catch (error) {
        console.error("Update property error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// GET /api/properties — List all properties
router.get("/", async (_req, res) => {
    try {
        const properties = await prisma.property.findMany({
            where: { isActive: true },
            orderBy: { displayOrder: "asc" },
            include: {
                subProperties: {
                    where: { isActive: true },
                    orderBy: { displayOrder: "asc" },
                },
                amenities: { orderBy: { displayOrder: "asc" } },
                pricing: { where: { isActive: true }, orderBy: { dayType: "asc" } },
            },
        });
        return res.json(properties);
    } catch (error) {
        console.error("Properties list error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// GET /api/properties/:slug — Property detail
router.get("/:slug", async (req, res) => {
    try {
        const property = await prisma.property.findUnique({
            where: { slug: req.params.slug },
            include: {
                subProperties: { where: { isActive: true }, orderBy: { displayOrder: "asc" } },
                amenities: { orderBy: { displayOrder: "asc" } },
                pricing: { where: { isActive: true, subPropertyId: null } },
            },
        });
        if (!property) {
            return res.status(404).json({ error: "Property not found" });
        }
        return res.json(property);
    } catch (error) {
        console.error("Property detail error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// GET /api/properties/:slug/availability?month=2026-03
router.get("/:slug/availability", async (req, res) => {
    try {
        const property = await prisma.property.findUnique({
            where: { slug: req.params.slug },
            include: { 
                pricing: { where: { isActive: true, subPropertyId: null } },
                subProperties: {
                    select: { id: true, isActive: true, name: true, slug: true },
                }
            }
        });
        if (!property) {
            return res.status(404).json({ error: "Property not found" });
        }

        const month = req.query.month as string;
        let startDate: Date, endDate: Date;
        if (month) {
            startDate = new Date(`${month}-01`);
            endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0);
        } else {
            startDate = new Date();
            endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 2, 0);
        }

        if (property.slug === AMARA_PROPERTY_SLUG) {
            return res.json(await getAmaraPropertyAvailability(property, startDate, endDate));
        }

        // Get booked dates
        const bookings = await prisma.staycationBooking.findMany({
            where: {
                propertyId: property.id,
                status: { notIn: ["cancelled", "no_show", "transferred"] },
                checkInDate: { lte: endDate },
                checkOutDate: { gte: startDate },
            },
            select: { checkInDate: true, checkOutDate: true, subPropertyId: true },
        });

        // Get blocked dates
        const blocked = await prisma.blockedDate.findMany({
            where: {
                propertyId: property.id,
                blockedDate: { gte: startDate, lte: endDate },
            },
        });

        // Parent-level pricing (non-override rows)
        const parentPricing = property.pricing.filter(p => !p.overrideDate);
        const weekdayPricing = parentPricing.find(p => p.dayType === 'weekday');
        const weekendPricing = parentPricing.find(p => p.dayType === 'weekend');
        const saturdayPricing = parentPricing.find(p => p.dayType === 'saturday');

        // Date overrides (property-level)
        const overrideRows = property.pricing.filter(p => p.overrideDate);
        const dateOverrides: Record<string, number> = {};
        const dateOverrideDetails: Record<string, { price: number; extraAdult: number; kidsPrice: number; personsLabel: string | null }> = {};
        for (const o of overrideRows) {
            if (o.overrideDate) {
                const key = o.overrideDate.toISOString().split('T')[0];
                dateOverrides[key] = o.basePrice;
                dateOverrideDetails[key] = {
                    price: o.basePrice,
                    extraAdult: o.extraAdultPrice,
                    kidsPrice: o.kidsPrice,
                    personsLabel: o.personsLabel,
                };
            }
        }

        // Sub-property pricing
        const subPropertyPricing: Record<number, any> = {};
        if (property.subProperties.length > 0) {
            const subIds = property.subProperties.map(sp => sp.id);
            const subPricing = await prisma.propertyPricing.findMany({
                where: { subPropertyId: { in: subIds }, isActive: true },
            });
            for (const sp of property.subProperties) {
                const spPricing = subPricing.filter(p => p.subPropertyId === sp.id);
                const spBase = spPricing.filter(p => !p.overrideDate);
                const spOverrides = spPricing.filter(p => p.overrideDate);
                const spWd = spBase.find(p => p.dayType === 'weekday');
                const spWe = spBase.find(p => p.dayType === 'weekend');
                const spSa = spBase.find(p => p.dayType === 'saturday');
                const spDateOverrides: Record<string, number> = {};
                const spDateOverrideDetails: Record<string, { price: number; extraAdult: number; kidsPrice: number; personsLabel: string | null }> = {};
                for (const o of spOverrides) {
                    if (o.overrideDate) {
                        const key = o.overrideDate.toISOString().split('T')[0];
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
                    saturday: spSa ? { price: spSa.basePrice.toString(), extraAdult: spSa.extraAdultPrice, kidsPrice: spSa.kidsPrice, personsLabel: spSa.personsLabel } : null,
                    dateOverrides: spDateOverrides,
                    dateOverrideDetails: spDateOverrideDetails,
                };
            }
        }

        res.json({
            isActive: property.isActive,
            pricing: {
                weekday: weekdayPricing ? { price: weekdayPricing.basePrice.toString(), extraAdult: weekdayPricing.extraAdultPrice, kidsPrice: weekdayPricing.kidsPrice, personsLabel: weekdayPricing.personsLabel } : null,
                weekend: weekendPricing ? { price: weekendPricing.basePrice.toString(), extraAdult: weekendPricing.extraAdultPrice, kidsPrice: weekendPricing.kidsPrice, personsLabel: weekendPricing.personsLabel } : null,
                saturday: saturdayPricing ? { price: saturdayPricing.basePrice.toString(), extraAdult: saturdayPricing.extraAdultPrice, kidsPrice: saturdayPricing.kidsPrice, personsLabel: saturdayPricing.personsLabel } : null,
                all: parentPricing,
                dateOverrides,
                dateOverrideDetails,
            },
            subPropertyPricing,
            subProperties: property.subProperties,
            bookings,
            blocked: blocked,
            configuration: property.configuration || {},
        });
    } catch (error) {
        console.error("Availability error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

// PATCH /api/properties/:id/config — Update property configuration (celebration addon toggle, etc.)
router.patch("/:id/config", authMiddleware, requireRole("owner", "developer", "manager"), async (req: any, res: any) => {
    try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) return res.status(400).json({ error: "Invalid property ID" });

        const { configuration } = req.body;
        if (configuration === undefined) {
            return res.status(400).json({ error: "No configuration provided" });
        }

        const updated = await prisma.property.update({
            where: { id },
            data: { configuration: configuration },
        });

        return res.json({ success: true, configuration: updated.configuration });
    } catch (error) {
        console.error("Property config update error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
});

export default router;

