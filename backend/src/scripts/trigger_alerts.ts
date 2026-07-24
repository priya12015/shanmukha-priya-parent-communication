import 'dotenv/config';
import { runAgentOrchestrator } from '../ai/agents/agentOrchestrator';
import { prisma } from '../database';

async function main() {
  const students = await prisma.students.findMany({ where: { status: 'ACTIVE' } });
  console.log('Triggering AI for', students.length, 'students...');
  for (const s of students) {
    await runAgentOrchestrator(s.id);
  }
  console.log('Done');
}

main().catch(console.error).finally(() => process.exit(0));
