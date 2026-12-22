import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
    console.log("🌱 Seeding Amara Farms (idempotent)...");

    // 1. Upsert Property: Amara Farms (do not alter existing properties)
    const amara = await prisma.property.upsert({
        where: { slug: "amara-farms" },
        update: {
            configuration: { celebrationEnabled: true, celebrationPrice: 2000 },
            subtitle: "Farmhouse Retreat — Couple & Family Rooms",
            foodDetails: "Both Veg and Non-Veg food are available via à la carte (all stay rates are without food; 3 hrs advance order required).",
            foodType: "Veg & Non-Veg (Ala carte)",
            menuFileUrl: "https://galaxiaresorts.com/menus/amara-farms-menu.pdf",
            googleMapUrl: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3772.598922369895!2d73.4596875!3d18.993312499999995!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3be7f9001b0136e3%3A0x6c227399158be3cf!2sHarshal%20Farms%26Resort!5e0!3m2!1sen!2sin!4v1797930476950!5m2!1sen!2sin",
            description: "Spacious farmhouse retreat at Anand Wadi, Karjat featuring Couple Rooms & Family Rooms, common swimming pool, cricket pitch, badminton & volleyball courts, swings, sound system, rain dance, inverter power backup, and Veg & Non-Veg à la carte dining.",
        },
        create: {
            slug: "amara-farms",
            name: "Amara Farms",
            subtitle: "Farmhouse Retreat — Couple & Family Rooms",
            type: "resort",
            checkInTime: "1:00 PM",
            checkOutTime: "10:00 AM",
            maxPersons: 6,
            securityDeposit: 2000,
            securityRefund: "Refund at checkout",
            bookingPolicy: "80% payable online at booking · 20% payable at the venue",
            foodIncluded: false,
            foodDetails: "Both Veg and Non-Veg food are available via à la carte (all stay rates are without food; 3 hrs advance order required).",
            foodType: "Veg & Non-Veg (Ala carte)",
            menuFileUrl: "https://galaxiaresorts.com/menus/amara-farms-menu.pdf",
            googleMapUrl: "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3772.598922369895!2d73.4596875!3d18.993312499999995!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3be7f9001b0136e3%3A0x6c227399158be3cf!2sHarshal%20Farms%26Resort!5e0!3m2!1sen!2sin!4v1797930476950!5m2!1sen!2sin",
            location: "Anand Wadi, Next to Kothimbe Village, Karjat, Maharashtra",
            description: "Spacious farmhouse retreat at Anand Wadi, Karjat featuring Couple Rooms & Family Rooms, common swimming pool, cricket pitch, badminton & volleyball courts, swings, sound system, rain dance, inverter power backup, and Veg & Non-Veg à la carte dining.",
            displayOrder: 7,
            isActive: true,
            configuration: { celebrationEnabled: true, celebrationPrice: 2000 },
        },
    });
    console.log(`  ✅ Property: ${amara.name} (id=${amara.id})`);

    // 2. Upsert SubProperties: amaracouple (2 units) & amarafamily (2 units)
    const coupleSub = await prisma.subProperty.upsert({
        where: { propertyId_slug: { propertyId: amara.id, slug: "amaracouple" } },
        update: {},
        create: {
            propertyId: amara.id,
            slug: "amaracouple",
            name: "Couple Room",
            theme: "Double Bed Room (2-3 Guests)",
            maxPersons: 3,
            unitCount: 2,
            displayOrder: 1,
            isActive: true,
        },
    });

    const familySub = await prisma.subProperty.upsert({
        where: { propertyId_slug: { propertyId: amara.id, slug: "amarafamily" } },
        update: {},
        create: {
            propertyId: amara.id,
            slug: "amarafamily",
            name: "Family Room",
            theme: "2 Double Beds Room (4-6 Guests)",
            maxPersons: 6,
            unitCount: 2,
            displayOrder: 2,
            isActive: true,
        },
    });
    console.log(`  ✅ SubProperties: ${coupleSub.slug} (id=${coupleSub.id}, units=${coupleSub.unitCount}), ${familySub.slug} (id=${familySub.id}, units=${familySub.unitCount})`);

    // 3. Seed PropertyPricing only if missing (preserves any later admin edits)
    // Pure per-person rates: Weekday ₹1,200 pp, Weekend (Fri-Sun) ₹1,800 pp, Kids (5-12 yrs) ₹800
    // Calendar basePrice stores minimum room charge (₹2,400/₹3,600 for Couple; ₹4,800/₹7,200 for Family)
    const pricingEntries = [
        // Parent fallback rows
        { propertyId: amara.id, subPropertyId: null as number | null, dayType: "weekday", basePrice: 2400, personsLabel: "per person (min 2)", extraAdultPrice: 1200, kidsPrice: 800, kidsAgeRange: "5-12 yrs" },
        { propertyId: amara.id, subPropertyId: null as number | null, dayType: "weekend", basePrice: 3600, personsLabel: "per person (min 2)", extraAdultPrice: 1800, kidsPrice: 800, kidsAgeRange: "5-12 yrs" },
        // Couple Room rows
        { propertyId: amara.id, subPropertyId: coupleSub.id, dayType: "weekday", basePrice: 2400, personsLabel: "per person (2-3 guests)", extraAdultPrice: 1200, kidsPrice: 800, kidsAgeRange: "5-12 yrs" },
        { propertyId: amara.id, subPropertyId: coupleSub.id, dayType: "weekend", basePrice: 3600, personsLabel: "per person (2-3 guests)", extraAdultPrice: 1800, kidsPrice: 800, kidsAgeRange: "5-12 yrs" },
        // Family Room rows
        { propertyId: amara.id, subPropertyId: familySub.id, dayType: "weekday", basePrice: 4800, personsLabel: "per person (4-6 guests)", extraAdultPrice: 1200, kidsPrice: 800, kidsAgeRange: "5-12 yrs" },
        { propertyId: amara.id, subPropertyId: familySub.id, dayType: "weekend", basePrice: 7200, personsLabel: "per person (4-6 guests)", extraAdultPrice: 1800, kidsPrice: 800, kidsAgeRange: "5-12 yrs" },
    ];

    for (const entry of pricingEntries) {
        const existing = await prisma.propertyPricing.findFirst({
            where: {
                propertyId: entry.propertyId,
                subPropertyId: entry.subPropertyId,
                dayType: entry.dayType,
                overrideDate: null,
                isActive: true,
            },
        });
        if (!existing) {
            await prisma.propertyPricing.create({ data: entry });
        }
    }
    console.log("  ✅ PropertyPricing seeded for Amara Farms (weekday ₹1200 pp, weekend ₹1800 pp, kids ₹800)");

    // 4. Seed Employee row (required for Cash Collection & UPI Management)
    const existingEmployee = await prisma.employee.findFirst({
        where: { propertyId: amara.id, isActive: true },
    });
    if (!existingEmployee) {
        await prisma.employee.create({
            data: {
                name: "Amara Desk",
                role: "Reception",
                propertyId: amara.id,
                phone: "+91 81695 19564",
                isActive: true,
            },
        });
        console.log("  ✅ Employee seeded for Amara Farms");
    } else {
        console.log(`  ✅ Employee already exists: ${existingEmployee.name}`);
    }

    // 5. Upsert Receptionist AdminAccount: username=amara, pass=amara123
    const passwordHash = await bcrypt.hash("amara123", 10);
    await prisma.adminAccount.upsert({
        where: { username: "amara" },
        update: {
            passwordHash,
            plainPassword: "amara123",
            displayName: "Amara Farms Desk",
            role: "staycation_admin",
            assignedProperties: ["amara-farms"],
            isActive: true,
        },
        create: {
            username: "amara",
            email: "amara@galaxiaresorts.com",
            passwordHash,
            plainPassword: "amara123",
            displayName: "Amara Farms Desk",
            role: "staycation_admin",
            assignedProperties: ["amara-farms"],
            isActive: true,
        },
    });
    console.log("  ✅ AdminAccount seeded: amara / amara123 (assignedProperties: ['amara-farms'])");
    console.log("🎉 Amara Farms seeding complete!");
}

main()
    .catch((e) => {
        console.error("Amara seed error:", e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
