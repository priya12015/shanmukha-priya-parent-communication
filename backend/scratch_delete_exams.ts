import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 10000,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  // Delete all exams that were created more than 24 hours ago
  const deletedOld = await prisma.exams.deleteMany({
    where: {
      createdAt: {
        lt: oneDayAgo,
      },
    },
  });

  console.log(`Deleted ${deletedOld.count} old exams created before yesterday.`);

  // Let's also check what exams are left in the DB.
  const remainingExams = await prisma.exams.findMany({
    include: {
      subject: true,
      class: true,
      section: true,
    }
  });

  console.log(`\nRemaining Exams: ${remainingExams.length}`);
  for (const exam of remainingExams) {
    console.log(`- ${exam.name}: ${exam.subject?.name} (${exam.class?.name} ${exam.section?.name}) on ${exam.examDate.toLocaleDateString()}`);
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
