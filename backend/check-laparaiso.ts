const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  // Find La Paraiso property
  const prop = await prisma.property.findFirst({ where: { slug: 'la-paraiso' }, select: { id: true, name: true, slug: true } });
  console.log('La Paraiso property:', JSON.stringify(prop));
  
  // Get all pricing rows for La Paraiso
  const rows = await prisma.propertyPricing.findMany({ where: { propertyId: prop.id }, select: { id: true, dayType: true, basePrice: true, personsLabel: true, overrideDate: true, extraAdultPrice: true, kidsPrice: true, subPropertyId: true, isActive: true }, orderBy: { id: 'asc' } });
  console.log('All pricing rows:');
  for (const r of rows) {
    console.log(JSON.stringify(r));
  }
}
main().catch(e => { console.error(e); process.exit(1); });
