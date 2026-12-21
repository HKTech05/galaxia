import * as dotenv from "dotenv";
dotenv.config();
import prisma from "../src/lib/prisma";

const OVERRIDE_DATE = new Date("2026-12-31T00:00:00.000Z");

interface SubTarget {
    propertySlug: string;
    subSlug: string;
    basePrice: number;
    extraAdultPrice: number;
    kidsPrice: number;
    personsLabel: string;
}

interface PropTarget {
    propertySlug: string;
    basePrice: number;
    extraAdultPrice: number;
    kidsPrice: number;
    personsLabel: string;
}

const SUB_TARGETS: SubTarget[] = [
    // Amstel Nest
    {
        propertySlug: "amstel-nest",
        subSlug: "standard-cottage",
        basePrice: 10000,
        extraAdultPrice: 5000,
        kidsPrice: 3000,
        personsLabel: "2 persons with meals",
    },
    {
        propertySlug: "amstel-nest",
        subSlug: "family-cottage",
        basePrice: 20000,
        extraAdultPrice: 5000,
        kidsPrice: 3000,
        personsLabel: "upto 4 with meals",
    },
    // Ambrose
    {
        propertySlug: "ambrose",
        subSlug: "take-1",
        basePrice: 20000,
        extraAdultPrice: 5000,
        kidsPrice: 3000,
        personsLabel: "4 with meals",
    },
    {
        propertySlug: "ambrose",
        subSlug: "alta",
        basePrice: 20000,
        extraAdultPrice: 5000,
        kidsPrice: 3000,
        personsLabel: "4 with meals",
    },
    {
        propertySlug: "ambrose",
        subSlug: "santorini",
        basePrice: 20000,
        extraAdultPrice: 5000,
        kidsPrice: 3000,
        personsLabel: "4 with meals",
    },
    {
        propertySlug: "ambrose",
        subSlug: "bamboosa",
        basePrice: 26000,
        extraAdultPrice: 5000,
        kidsPrice: 3000,
        personsLabel: "4 with meals",
    },
    // Amara Farms sub-properties (2500 pp * min guests)
    {
        propertySlug: "amara-farms",
        subSlug: "amaracouple",
        basePrice: 5000,
        extraAdultPrice: 2500,
        kidsPrice: 800,
        personsLabel: "per person (2-3 guests)",
    },
    {
        propertySlug: "amara-farms",
        subSlug: "amarafamily",
        basePrice: 10000,
        extraAdultPrice: 2500,
        kidsPrice: 800,
        personsLabel: "per person (4-6 guests)",
    },
];

const PROP_TARGETS: PropTarget[] = [
    {
        propertySlug: "la-paraiso",
        basePrice: 17000,
        extraAdultPrice: 4000,
        kidsPrice: 2000,
        personsLabel: "Up to 4 persons",
    },
    {
        propertySlug: "heavenly-villa",
        basePrice: 9000,
        extraAdultPrice: 3000,
        kidsPrice: 1500,
        personsLabel: "2 persons",
    },
    {
        propertySlug: "mount-view",
        basePrice: 8000,
        extraAdultPrice: 3000,
        kidsPrice: 1500,
        personsLabel: "2 persons",
    },
    // Amara Farms parent row (used by ManualBookingModal fallback & parent calendar)
    {
        propertySlug: "amara-farms",
        basePrice: 5000,
        extraAdultPrice: 2500,
        kidsPrice: 800,
        personsLabel: "per person (min 2)",
    },
];

async function upsertDec31Pricing() {
    for (const target of SUB_TARGETS) {
        const prop = await prisma.property.findUnique({ where: { slug: target.propertySlug } });
        if (!prop) throw new Error(`Missing property: ${target.propertySlug}`);
        const sub = await prisma.subProperty.findFirst({
            where: { propertyId: prop.id, slug: target.subSlug },
        });
        if (!sub) throw new Error(`Missing subProperty: ${target.propertySlug}/${target.subSlug}`);

        const existing = await prisma.propertyPricing.findMany({
            where: { propertyId: prop.id, subPropertyId: sub.id, overrideDate: OVERRIDE_DATE, isActive: true },
            orderBy: { id: "asc" },
        });

        if (existing.length > 0) {
            await prisma.propertyPricing.updateMany({
                where: { id: { in: existing.map((e) => e.id) } },
                data: {
                    basePrice: target.basePrice,
                    extraAdultPrice: target.extraAdultPrice,
                    kidsPrice: target.kidsPrice,
                    personsLabel: target.personsLabel,
                },
            });
            console.log(`Updated sub ${target.propertySlug}/${target.subSlug} (ids: ${existing.map((e) => e.id).join(",")})`);
        } else {
            const created = await prisma.propertyPricing.create({
                data: {
                    propertyId: prop.id,
                    subPropertyId: sub.id,
                    dayType: "weekday",
                    basePrice: target.basePrice,
                    extraAdultPrice: target.extraAdultPrice,
                    kidsPrice: target.kidsPrice,
                    kidsAgeRange: "5-12 yrs",
                    personsLabel: target.personsLabel,
                    overrideDate: OVERRIDE_DATE,
                    specialLabel: "Override 2026-12-31",
                    isActive: true,
                },
            });
            console.log(`Created sub ${target.propertySlug}/${target.subSlug} (id: ${created.id})`);
        }
    }

    for (const target of PROP_TARGETS) {
        const prop = await prisma.property.findUnique({ where: { slug: target.propertySlug } });
        if (!prop) throw new Error(`Missing property: ${target.propertySlug}`);

        const existing = await prisma.propertyPricing.findMany({
            where: { propertyId: prop.id, subPropertyId: null, overrideDate: OVERRIDE_DATE, isActive: true },
            orderBy: { id: "asc" },
        });

        if (existing.length > 0) {
            await prisma.propertyPricing.updateMany({
                where: { id: { in: existing.map((e) => e.id) } },
                data: {
                    basePrice: target.basePrice,
                    extraAdultPrice: target.extraAdultPrice,
                    kidsPrice: target.kidsPrice,
                    personsLabel: target.personsLabel,
                },
            });
            console.log(`Updated parent ${target.propertySlug} (ids: ${existing.map((e) => e.id).join(",")})`);
        } else {
            const created = await prisma.propertyPricing.create({
                data: {
                    propertyId: prop.id,
                    subPropertyId: null,
                    dayType: "weekday",
                    basePrice: target.basePrice,
                    extraAdultPrice: target.extraAdultPrice,
                    kidsPrice: target.kidsPrice,
                    kidsAgeRange: "5-12 yrs",
                    personsLabel: target.personsLabel,
                    overrideDate: OVERRIDE_DATE,
                    specialLabel: "Override 2026-12-31",
                    isActive: true,
                },
            });
            console.log(`Created parent ${target.propertySlug} (id: ${created.id})`);
        }
    }

    console.log("\n--- Final 2026-12-31 PropertyPricing Verification ---");
    const verify = await prisma.propertyPricing.findMany({
        where: { overrideDate: OVERRIDE_DATE, isActive: true },
        include: {
            property: { select: { slug: true } },
            subProperty: { select: { slug: true } },
        },
        orderBy: [{ propertyId: "asc" }, { subPropertyId: "asc" }],
    });
    for (const row of verify) {
        console.log(
            `id=${row.id} ${row.property?.slug}/${row.subProperty?.slug || "parent"} -> basePrice=${row.basePrice}, extraAdult=${row.extraAdultPrice}, kids=${row.kidsPrice}, persons="${row.personsLabel}"`
        );
    }
}

upsertDec31Pricing()
    .catch((err) => {
        console.error(err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
