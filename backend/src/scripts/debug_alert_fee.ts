import { prisma } from '../database';

async function main() {
  const fees = await prisma.student_fees.findMany({ include: { student: { include: { parent: { include: { user: true } } } } } });
  console.log(JSON.stringify(fees, null, 2));
}

main().catch(console.error).finally(() => prisma.$disconnect());
