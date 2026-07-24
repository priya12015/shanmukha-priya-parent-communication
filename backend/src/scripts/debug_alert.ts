import 'dotenv/config';
import { callAlertDecisionAgent } from '../ai/agents/alertDecisionAgent';
import { getAllStudentData } from '../ai/tools/studentTool';
import { buildAnalyticsSummary } from '../ai/services/analytics';
import { prisma } from '../database';

async function main() {
  const student = await prisma.students.findFirst({ where: { status: 'ACTIVE' } });
  if (!student) return;

  const data = await getAllStudentData(student.id);
  const analytics = buildAnalyticsSummary({
    attendance: data.attendance,
    marks: data.marks,
    examResults: data.examResults,
    remarks: data.remarks,
    fees: data.fees,
    feeDeadlines: data.feeDeadlines,
    pendingAssignmentCount: data.pendingAssignments.length
  });

  console.log('Fee Insights:', JSON.stringify(analytics.feeInsights, null, 2));

  const alerts = await callAlertDecisionAgent(data, analytics, []);
  console.log('LLM Alerts:', JSON.stringify(alerts, null, 2));
}

main().catch(console.error).finally(() => process.exit(0));
