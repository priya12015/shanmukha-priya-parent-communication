import { ChatOpenAI } from '@langchain/openai';
import { SystemMessage } from '@langchain/core/messages';
import { getSchoolData } from '../tools/schoolTool';

const llm = new ChatOpenAI({
  model: 'llama-3.1-8b-instant',
  temperature: 0.3,
  apiKey: process.env.GROQ_API_KEY,
  configuration: {
    baseURL: 'https://api.groq.com/openai/v1',
  },
});

/**
 * Generates a short text summary of the school's current status 
 * for the Management Portal dashboard.
 */
export async function generateSchoolSummary(): Promise<string> {
  try {
    const data = await getSchoolData();

    const systemPrompt = `You are a school management AI assistant. You read operational data 
and generate a crisp, executive summary for the Principal's dashboard.

School Data Snapshot:
- Overall Attendance: ${data.attendance.percentage}% (${data.attendance.present} present, ${data.attendance.absent} absent)
${data.attendance.classesNeedingAttention.length > 0 ? `- Low Attendance Classes (<80%): ${data.attendance.classesNeedingAttention.map(c => `${c.name} (${c.percentage}%)`).join(', ')}` : '- All classes have healthy attendance (>80%).'}
- Fees Collection: Collected ₹${data.fees.totalCollected} / Expected ₹${data.fees.totalExpected}. Pending: ₹${data.fees.pending}.
- Pending Action Items: ${data.activity.pendingPTMs} PTM requests, ${data.activity.pendingComplaints} unread complaints.

Drafting Rules:
- Output exactly a 3-sentence paragraph. No bullet points.
- Sentence 1: The overarching status (attendance + fees summary).
- Sentence 2: Highlight the most critical issue (e.g., the worst-performing class or high pending complaints).
- Sentence 3: A brief operational recommendation for the Principal.`;

    const response = await llm.invoke([new SystemMessage(systemPrompt)]);
    return typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
  } catch (err) {
    console.error('[AI Workflow] generateSchoolSummary failed:', err);
    return "Unable to generate school summary at this time.";
  }
}
