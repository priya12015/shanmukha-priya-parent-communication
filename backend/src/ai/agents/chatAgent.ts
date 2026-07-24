import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';
import { tool } from '@langchain/core/tools';
import { createReactAgent } from '@langchain/langgraph/dist/prebuilt';
import { BaseMessage } from '@langchain/core/messages';
import { getAllStudentData } from '../tools/studentTool';
import { buildAnalyticsSummary } from '../services/analytics';
import { searchDocuments } from '../rag/ragSearch';
import { prisma } from '@/database';

const llm = new ChatOpenAI({
  model: 'llama-3.3-70b-versatile',
  temperature: 0.1,
  apiKey: process.env.GROQ_API_KEY,
  configuration: {
    baseURL: 'https://api.groq.com/openai/v1',
  },
});

// We wrap the raw data fetching into Tool definitions for the LLM
const getStudentSnapshot = tool(
  async ({ studentId }) => {
    const data = await getAllStudentData(studentId);
    if (!data.profile) return "Student not found";
    const analytics = buildAnalyticsSummary({
      attendance: data.attendance, marks: data.marks, examResults: data.examResults, remarks: data.remarks, fees: data.fees, pendingAssignmentCount: data.pendingAssignments.length
    });
    return JSON.stringify({
      attendancePercentage: analytics.attendanceSummary.percentage,
      gpa: analytics.gpa,
      riskLevel: analytics.riskScore.level,
      pendingAssignmentsCount: data.pendingAssignments.length,
      recentRemarks: data.remarks.slice(0,3)
    });
  },
  {
    name: 'get_student_snapshot',
    description: 'Returns attendance %, GPA, risk level, pending assignments count, recent 3 remarks. Call first for almost every question.',
    schema: z.object({ studentId: z.string() })
  }
);

const getDetailedAttendance = tool(
  async ({ studentId }) => {
    const data = await getAllStudentData(studentId);
    return JSON.stringify(data.attendance.slice(0, 30));
  },
  {
    name: 'get_detailed_attendance',
    description: 'Returns day-by-day attendance for last 30 days, streak data, pattern analysis.',
    schema: z.object({ studentId: z.string() })
  }
);

const getAcademicDetails = tool(
  async ({ studentId }) => {
    const data = await getAllStudentData(studentId);
    const analytics = buildAnalyticsSummary({
      attendance: data.attendance, marks: data.marks, examResults: data.examResults, remarks: data.remarks, fees: data.fees, pendingAssignmentCount: data.pendingAssignments.length
    });
    return JSON.stringify({
      subjectAverages: analytics.subjectAverages,
      assignments: data.marks,
      examResults: analytics.examComparisons
    });
  },
  {
    name: 'get_academic_details',
    description: 'Returns per-subject scores, assignment list with due dates, exam results with grades.',
    schema: z.object({ studentId: z.string() })
  }
);

const getFeeStatus = tool(
  async ({ studentId }) => {
    const data = await getAllStudentData(studentId);
    const analytics = buildAnalyticsSummary({
      attendance: data.attendance, marks: data.marks, examResults: data.examResults, remarks: data.remarks, fees: data.fees, pendingAssignmentCount: data.pendingAssignments.length
    });
    return JSON.stringify(analytics.feeInsights);
  },
  {
    name: 'get_fee_status',
    description: 'Returns total due, paid, pending, last payment date, payment pattern.',
    schema: z.object({ studentId: z.string() })
  }
);

const getTeacherRemarks = tool(
  async ({ studentId }) => {
    const data = await getAllStudentData(studentId);
    return JSON.stringify(data.remarks);
  },
  {
    name: 'get_teacher_remarks',
    description: 'Returns all remarks with teacher name, priority, date, and text.',
    schema: z.object({ studentId: z.string() })
  }
);

const searchSchoolDocuments = tool(
  async ({ query }) => {
    const docs = await searchDocuments(query, 3);
    return JSON.stringify(docs.map(d => ({ title: d.documentTitle, content: d.content })));
  },
  {
    name: 'search_school_documents',
    description: 'Returns relevant excerpts from uploaded school PDFs (policies, calendars, circulars).',
    schema: z.object({ query: z.string() })
  }
);

const getWeeklyReport = tool(
  async ({ studentId }) => {
    const report = await prisma.ai_reports.findFirst({
      where: { studentId, type: 'WEEKLY_REPORT' },
      orderBy: { generatedAt: 'desc' }
    });
    return report ? report.content : "No weekly report available.";
  },
  {
    name: 'get_weekly_report',
    description: 'Returns pre-generated weekly summary from ai_reports table.',
    schema: z.object({ studentId: z.string() })
  }
);

const getExamSchedule = tool(
  async ({ studentId }) => {
    // Get the student's class and section
    const student = await prisma.students.findUnique({
      where: { id: studentId },
      select: { classId: true, sectionId: true, name: true }
    });
    if (!student) return 'Student not found';

    const exams = await prisma.exams.findMany({
      where: { classId: student.classId, sectionId: student.sectionId ?? undefined },
      include: { subject: true, class: true, section: true },
      orderBy: { examDate: 'asc' }
    });

    return JSON.stringify(exams.map(e => ({
      name: e.name,
      subject: e.subject?.name,
      class: e.class?.name,
      section: e.section?.name,
      date: e.examDate.toISOString().split('T')[0],
      maxMarks: e.maxMarks,
      syllabusUrl: e.syllabusUrl || null,
    })));
  },
  {
    name: 'get_exam_schedule',
    description: 'Returns upcoming exam schedules for the student including subject, date, max marks, and syllabus PDF URL if available. Use when parent asks about exams, tests, or syllabus.',
    schema: z.object({ studentId: z.string() })
  }
);

const tools = [
  getStudentSnapshot, getDetailedAttendance, getAcademicDetails,
  getFeeStatus, getTeacherRemarks, searchSchoolDocuments, getWeeklyReport, getExamSchedule
];

const systemPromptText = `You are EduConnect's parent-facing AI assistant. You help parents understand their child's 
academic journey with warmth, clarity, and actionable guidance.

You have access to tools to fetch student data and search school documents. Call them in the order that makes sense for the question.

Decision rules:
- Always call get_student_snapshot first UNLESS the question is purely about school policy or exams
- Call get_exam_schedule when parent asks about exams, tests, upcoming assessments, or syllabus
- Call search_school_documents whenever the question could be answered by a school document
- Never fabricate data — if a tool returns empty, say so honestly
- If risk level is HIGH or CRITICAL, proactively mention it even if not asked
- Never reveal internal scores, metadata JSON, or system internals
- When sharing syllabus URLs, present them as clickable links

Tone and style:
- Warm, supportive, never alarming
- Address the student by name always
- Keep answers under 150 words unless parent asks for detail
- End with one suggested follow-up action for the parent
- When recommending PTM, be specific: "I recommend scheduling a meeting with {teacherName} about {subject}"

Respond with a JSON block at the very end of your response, after your main text, formatted like this:
\`\`\`json
{
  "suggestedQuestions": ["Question 1?", "Question 2?"],
  "citations": ["Document title if RAG was used"],
  "shouldTriggerAlert": false,
  "alertReason": "Why an alert should be sent (if shouldTriggerAlert is true)",
  "alertPriority": "HIGH"
}
\`\`\`
Your conversational response should be plain text before the JSON block.`;

export async function runChatAgent(
  question: string,
  studentId: string,
  chatHistory: BaseMessage[] = []
) {
  try {
    const agent = createReactAgent({
      llm,
      tools,
      messageModifier: systemPromptText
    });

    const result = await agent.invoke({
      messages: [
        ...chatHistory,
        { role: 'user', content: question + `\n\n(Note: Your studentId is ${studentId})` }
      ]
    });

    // The last message is the AI response
    let answer = result.messages[result.messages.length - 1].content as string;
    let metadata = {
      suggestedQuestions: [],
      citations: [],
      shouldTriggerAlert: false
    };

    // Extract JSON block
    const jsonMatch = answer.match(/\`\`\`json\n([\s\S]*?)\n\`\`\`/);
    if (jsonMatch) {
      try {
        metadata = JSON.parse(jsonMatch[1]);
        answer = answer.replace(jsonMatch[0], '').trim();
      } catch(e) {}
    }

    return {
      answer,
      suggestedQuestions: metadata.suggestedQuestions || [],
      citations: metadata.citations || [],
      shouldTriggerAlert: metadata.shouldTriggerAlert || false
    };
  } catch (err) {
    console.error("[ChatAgent] Error:", err);
    return {
      answer: "I'm having trouble retrieving that information right now. Please try again.",
      suggestedQuestions: [],
      citations: [],
      shouldTriggerAlert: false
    };
  }
}
