const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const props = await prisma.property.findMany({ where: { slug: { in: ['la-paraiso', 'mount-view', 'heavenly-villa'] } }, select: { id: true, name: true, slug: true } });
  console.log('Properties:', JSON.stringify(props));
  for (const p of props) {
    const base = await prisma.propertyPricing.findMany({ where: { propertyId: p.id, overrideDate: null }, select: { id: true, dayType: true, basePrice: true, personsLabel: true, extraAdultPrice: true, kidsPrice: true }, orderBy: { id: 'asc' } });
    console.log(p.slug + ' base:', JSON.stringify(base));
    const dec31 = await prisma.propertyPricing.findMany({ where: { propertyId: p.id, overrideDate: new Date('2026-12-31') }, select: { id: true, basePrice: true, personsLabel: true, extraAdultPrice: true, kidsPrice: true } });
    console.log(p.slug + ' dec31:', JSON.stringify(dec31));
  }
}
main().catch(e => { console.error(e); process.exit(1); });
