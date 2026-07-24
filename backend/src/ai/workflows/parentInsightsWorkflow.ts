import { ChatOpenAI } from '@langchain/openai';
import { SystemMessage } from '@langchain/core/messages';
import { getAllStudentData } from '../tools/studentTool';
import { buildAnalyticsSummary } from '../services/analytics';

const llm = new ChatOpenAI({
  model: 'llama-3.1-8b-instant',
  temperature: 0.2,
  apiKey: process.env.GROQ_API_KEY,
  configuration: {
    baseURL: 'https://api.groq.com/openai/v1',
  },
});

export interface ParentInsights {
  attendanceSummary: string;
  academicSummary: string;
  teacherSummary: string;
  assignmentSummary: string;
  feeSummary: string;
  recommendations: string;
  ptmRecommendation: string;
}

/**
 * Generates personalized insights for a specific student 
 * and formats them as a structured JSON object.
 */
export async function generateParentInsights(studentId: string): Promise<ParentInsights> {
  try {
    const studentData = await getAllStudentData(studentId);
    
    // Check if profile exists, otherwise early exit
    if (!studentData.profile) {
      throw new Error("Student profile not found");
    }

    const analytics = buildAnalyticsSummary({
      attendance: studentData.attendance,
      marks: studentData.marks,
      examResults: studentData.examResults,
      remarks: studentData.remarks,
      fees: studentData.fees,
      pendingAssignmentCount: studentData.pendingAssignments.length,
    });

    const recentRemarks = studentData.remarks
      .slice(0, 3)
      .map((r: any) => `${r.teacherName} (${r.priority}): ${r.remark}`);

    // Fetch fee status simply via pending amount
    const fees = studentData.fees;
    let pendingFee = 0;
    for (const fee of fees) {
      pendingFee += fee.pendingAmount;
    }

    const systemPrompt = `You are an analytical AI evaluating a student's performance for a parent dashboard.
Your job is to generate a strictly formatted JSON object summarizing the student's standing.

Student Context:
- Name: ${studentData.profile.name}
- Attendance: ${analytics.attendanceSummary.percentage}%
- GPA: ${analytics.gpa} / 4.0
- Average Marks: ${analytics.averageMarks}%
- Weak Subjects: ${analytics.weakSubjects.length > 0 ? analytics.weakSubjects.join(', ') : 'None'}
- Pending Assignments: ${studentData.pendingAssignments.length}
- Recent Teacher Remarks: ${recentRemarks.join(' | ') || 'None'}
- Pending Fees: ₹${pendingFee}
- Risk Level: ${analytics.riskScore.level} (${analytics.riskScore.score}/100)

Return exactly the following JSON structure:
{
  "attendanceSummary": "1-2 sentences about attendance standing.",
  "academicSummary": "1-2 sentences about grades, GPA, and weak subjects.",
  "teacherSummary": "1-2 sentences summarizing teacher remarks.",
  "assignmentSummary": "1 sentence about pending or missing assignments.",
  "feeSummary": "1 sentence about any fee alerts.",
  "recommendations": "1-2 actionable suggestions for the parent.",
  "ptmRecommendation": "1 sentence stating if a Parent-Teacher Meeting is highly recommended, suggested, or not needed right now."
}`;

    const response = await llm.invoke([new SystemMessage(systemPrompt)], {
      response_format: { type: "json_object" }
    });

    let contentStr = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
    return JSON.parse(contentStr) as ParentInsights;
  } catch (err) {
    console.error('[AI Workflow] generateParentInsights failed:', err);
    return {
      attendanceSummary: "Data unavailable",
      academicSummary: "Data unavailable",
      teacherSummary: "Data unavailable",
      assignmentSummary: "Data unavailable",
      feeSummary: "Data unavailable",
      recommendations: "Please check back later.",
      ptmRecommendation: "Data unavailable"
    };
  }
}
