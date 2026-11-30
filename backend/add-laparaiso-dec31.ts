const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  // Create Dec 31 override for La Paraiso (propertyId=4)
  const created = await prisma.propertyPricing.create({
    data: {
      propertyId: 4,
      subPropertyId: null,
      dayType: 'weekday',
      basePrice: 20000,
      personsLabel: 'Up to 4 persons',
      overrideDate: new Date('2026-12-31'),
      extraAdultPrice: 4000,
      kidsPrice: 800,
      isActive: true,
    },
  });
  console.log('Created override:', JSON.stringify(created));
  
  // Verify by reading back
  const verify = await prisma.propertyPricing.findMany({
    where: { propertyId: 4, overrideDate: new Date('2026-12-31') },
    select: { id: true, basePrice: true, personsLabel: true, extraAdultPrice: true, kidsPrice: true, overrideDate: true },
  });
  console.log('Verification:', JSON.stringify(verify));
}
main().catch(e => { console.error(e); process.exit(1); });
