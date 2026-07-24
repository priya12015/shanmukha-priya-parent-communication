import { ChatOpenAI } from '@langchain/openai';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import { z } from 'zod';

const llm = new ChatOpenAI({
  model: 'llama-3.1-8b-instant',
  temperature: 0.1,
  apiKey: process.env.GROQ_API_KEY,
  configuration: {
    baseURL: 'https://api.groq.com/openai/v1',
  },
});

export const WeeklyReportSchema = z.object({
  attendanceTrend: z.string().describe("Specific sentence about this week's attendance with exact days present/absent."),
  academicTrend: z.string().describe("Sentence about assignment/exam scores this week with subject names and percentages."),
  teacherFeedback: z.string().describe("Sentence summarizing teacher remarks. If none, say 'No remarks were recorded this week.'"),
  assignmentCompletion: z.string().describe("Sentence about how many assignments were submitted and scores received."),
  examPerformance: z.string().describe("Sentence about any exams taken this week. Omit if no exams."),
  vsLastWeek: z.string().describe("Sentence comparing this week to last week if comparison data is available."),
  recommendations: z.array(z.string()).describe("2 specific, actionable suggestions for the parent to support the student at home this coming week.")
});

export type WeeklyReport = z.infer<typeof WeeklyReportSchema>;

export async function generateWeeklyReport(
  studentData: any,
  pastWeekData: any
): Promise<WeeklyReport | null> {
  const systemPrompt = `You are EduConnect's weekly progress report generator. Every Sunday you produce a 
structured, parent-friendly report for each student summarizing the past 7 days.

Writing guidelines:
- Use the student's first name throughout
- Be encouraging even when performance is weak — focus on what can improve
- Be specific with numbers: "scored 78% in Mathematics" not "did well in maths"
- If this week was worse than last week, acknowledge it gently and suggest a reason
- If no data exists for a field, write "No [field] recorded this week" — never make up data
- Keep each section to 1-2 sentences maximum
- The recommendations must be concrete and actionable by a parent at home

Output format (strict JSON):
{
  "attendanceTrend": "...",
  "academicTrend": "...",
  "teacherFeedback": "...",
  "assignmentCompletion": "...",
  "examPerformance": "...",
  "vsLastWeek": "...",
  "recommendations": ["...", "..."]
}`;

  const humanMessageText = `Student Name: ${studentData.profile.name}
Class: ${studentData.profile.className}

Data for the past 7 days:
Attendance Logs: ${JSON.stringify(pastWeekData.attendance)}
Assignment Scores: ${JSON.stringify(pastWeekData.marks)}
Exam Results: ${JSON.stringify(pastWeekData.examResults)}
Teacher Remarks: ${JSON.stringify(pastWeekData.remarks)}
Previous Week Averages: ${pastWeekData.previousWeekAverages ? JSON.stringify(pastWeekData.previousWeekAverages) : 'No data'}`;

  try {
    const structuredLlm = llm.withStructuredOutput(WeeklyReportSchema, {
      name: "weeklyReport",
      method: "functionCalling"
    });
    
    const response = await structuredLlm.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(humanMessageText)
    ]);
    
    return response;
  } catch (err) {
    console.error('[WeeklyReportAgent] Error generating weekly report:', err);
    return null;
  }
}
