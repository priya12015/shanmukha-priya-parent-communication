import { prisma } from './database/prisma';

async function main() {
  console.log('Testing Prisma queries...');
  try {
    const start = Date.now();
    console.log('Querying students count...');
    const totalStudents = await prisma.students.count();
    console.log(`✅ Students count: ${totalStudents} (took ${Date.now() - start}ms)`);

    const start2 = Date.now();
    console.log('Querying teachers...');
    const teachers = await prisma.teachers.findMany({
      take: 5,
      include: { user: true }
    });
    console.log(`✅ Teachers count: ${teachers.length} (took ${Date.now() - start2}ms)`);
  } catch (err) {
    console.error('❌ Prisma query failed:', err);
  } finally {
    await prisma.$disconnect();
  }
}

main();
