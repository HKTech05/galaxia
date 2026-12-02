const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  // 1. La Paraiso (id=337): update kidsPrice 800 -> 2000
  await prisma.propertyPricing.update({ where: { id: 337 }, data: { kidsPrice: 2000 } });
  console.log('La Paraiso (337): kidsPrice updated to 2000');

  // 2. Mount View (id=336): update extraAdult 800 -> 3000, kidsPrice 500 -> 1500
  await prisma.propertyPricing.update({ where: { id: 336 }, data: { extraAdultPrice: 3000, kidsPrice: 1500 } });
  console.log('Mount View (336): extraAdult=3000, kidsPrice=1500');

  // 3. Heavenly Villa (id=335): update extraAdult 800 -> 3000, kidsPrice 500 -> 1500
  await prisma.propertyPricing.update({ where: { id: 335 }, data: { extraAdultPrice: 3000, kidsPrice: 1500 } });
  console.log('Heavenly Villa (335): extraAdult=3000, kidsPrice=1500');

  // Verify all three
  const verify = await prisma.propertyPricing.findMany({
    where: { id: { in: [335, 336, 337] } },
    select: { id: true, basePrice: true, personsLabel: true, extraAdultPrice: true, kidsPrice: true, overrideDate: true },
    orderBy: { id: 'asc' },
  });
  console.log('VERIFIED:');
  for (const r of verify) console.log(JSON.stringify(r));
}
main().catch(e => { console.error(e); process.exit(1); });
