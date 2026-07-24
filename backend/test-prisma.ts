import { prisma } from './src/database';

async function run() {
  try {
    const res = await prisma.fee_deadlines.upsert({
      where: {
        className_feeComponent: {
          className: 'Class 10',
          feeComponent: 'Transportation Fee'
        }
      },
      create: {
        className: 'Class 10',
        feeComponent: 'Transportation Fee',
        deadlineDate: new Date('2026-08-01')
      },
      update: {
        deadlineDate: new Date('2026-08-01')
      }
    });
    console.log("Success:", res);
  } catch (err) {
    console.error("Prisma Error:", err);
  } finally {
    await prisma.$disconnect();
  }
}
run();
