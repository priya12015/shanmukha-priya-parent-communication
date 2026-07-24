import 'dotenv/config';
import { prisma } from '../database';

async function main() {
  console.log('--- Cleaning Up Duplicate Daily Summaries ---');
  
  // Find all daily summaries
  const summaries = await prisma.ai_reports.findMany({
    where: { type: 'DAILY_SUMMARY' },
    orderBy: { generatedAt: 'asc' }
  });

  const seen = new Set<string>();
  const toDelete: string[] = [];

  for (const s of summaries) {
    // Unique key: studentId + date (YYYY-MM-DD)
    const dateStr = s.generatedAt.toISOString().split('T')[0];
    const key = `${s.studentId}_${dateStr}`;
    
    if (seen.has(key)) {
      toDelete.push(s.id);
    } else {
      seen.add(key);
    }
  }

  console.log(`Found ${toDelete.length} duplicate entries to delete.`);
  if (toDelete.length > 0) {
    const res = await prisma.ai_reports.deleteMany({
      where: { id: { in: toDelete } }
    });
    console.log(`Successfully deleted ${res.count} duplicate records.`);
  } else {
    console.log('No duplicates found.');
  }
}

main().catch(console.error).finally(() => process.exit(0));
