import 'dotenv/config';
import { prisma } from '../database';

async function main() {
  const logs = await prisma.ai_logs.findMany({
    where: { functionName: 'callAlertDecisionAgent' },
    orderBy: { createdAt: 'desc' },
    take: 1
  });

  if (logs.length === 0) {
    console.log('No logs found for callAlertDecisionAgent');
    return;
  }

  console.log('--- PROMPT ---');
  console.log(logs[0].prompt);
  console.log('\n--- RESPONSE ---');
  console.log(logs[0].response);
}

main().catch(console.error).finally(() => process.exit(0));
