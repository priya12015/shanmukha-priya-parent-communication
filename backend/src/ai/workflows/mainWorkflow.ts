/**
 * Main AI Workflow (LangGraph)
 *
 * Optimized Graph:
 *   START → checkCachedReports → fetchData (conditional) → runAnalytics → callLLM → END
 *
 * Cache-first design:
 *   1. Check if pre-generated ai_reports exist for this student.
 *   2. If yes — inject cached report summaries directly into the LLM prompt.
 *      Skip live DB fetching for most common parent questions.
 *   3. If no cached reports — fall back to live DB fetch + analytics (original path).
 *   4. RAG search always runs to pull relevant school policy/document context.
 *
 * Intent Detection:
 *   The question is classified into one of: attendance | academic | risk | ptm | achievement | general
 *   The matching cached report type is used to enrich the LLM prompt.
 */

import { StateGraph, Annotation } from '@langchain/langgraph';
import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage, SystemMessage, BaseMessage } from '@langchain/core/messages';
import { z } from 'zod';

import { getAllStudentData } from '../tools/studentTool';
import { buildAnalyticsSummary } from '../services/analytics';
import { searchDocuments } from '../rag/ragSearch';
import { buildSystemPrompt } from '../prompts/systemPrompt';
import { prisma } from '@/database';

// ─────────────────────────────────────────────
// Intent → ai_reports type mapping
// ─────────────────────────────────────────────

const INTENT_REPORT_MAP: Record<string, string[]> = {
  attendance: ['ATTENDANCE_SUMMARY', 'DAILY_SUMMARY'],
  academic:   ['ACADEMIC_SUMMARY', 'DASHBOARD_INSIGHTS'],
  risk:       ['RISK_ANALYSIS', 'DASHBOARD_INSIGHTS'],
  ptm:        ['PTM_RECOMMENDATION'],
  achievement:['ACHIEVEMENT'],
  recommendation: ['PARENT_RECOMMENDATION'],
  weekly:     ['WEEKLY_REPORT'],
  general:    ['DASHBOARD_INSIGHTS', 'DAILY_SUMMARY'],
};

function detectIntent(question: string): string {
  const q = question.toLowerCase();
  if (/attendance|absent|present|miss|school day/.test(q))       return 'attendance';
  if (/grade|gpa|mark|score|subject|academic|exam|test|result/.test(q)) return 'academic';
  if (/risk|concern|worry|struggling|fail|danger/.test(q))       return 'risk';
  if (/ptm|parent.*teacher|meeting|appointment/.test(q))         return 'ptm';
  if (/achiev|award|excell|outstanding|best|top/.test(q))        return 'achievement';
  if (/recommend|suggest|tip|help|improve/.test(q))              return 'recommendation';
  if (/week|weekly|report/.test(q))                              return 'weekly';
  return 'general';
}

// ─────────────────────────────────────────────
// State Schema
// ─────────────────────────────────────────────

const WorkflowState = Annotation.Root({
  studentId: Annotation<string>(),
  question:  Annotation<string>(),

  // Set by checkCachedReports — string summaries from pre-generated reports
  cachedContext: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => '',
  }),

  // Whether cached reports were found (controls whether to skip live fetch)
  hasCachedData: Annotation<boolean>({
    reducer: (_prev, next) => next,
    default: () => false,
  }),

  // Populated by fetchData node (only runs when no cached data)
  studentData: Annotation<Awaited<ReturnType<typeof getAllStudentData>> | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),

  // Populated by runAnalytics node
  analytics: Annotation<ReturnType<typeof buildAnalyticsSummary> | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),

  // RAG context from document search (always populated)
  ragContext: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => '',
  }),

  // Chat history from past interactions
  chatHistory: Annotation<BaseMessage[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),

  // Final answer from LLM
  answer: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => '',
  }),

  // Suggested follow-up questions
  suggestedQuestions: Annotation<string[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),

  // Document citations (if any)
  citations: Annotation<string[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),

  // Error message if something fails
  error: Annotation<string>({
    reducer: (_prev, next) => next,
    default: () => '',
  }),
});

type WorkflowStateType = typeof WorkflowState.State;

// ─────────────────────────────────────────────
// LLM Instance
// ─────────────────────────────────────────────

const llm = new ChatOpenAI({
  model: 'llama-3.3-70b-versatile',
  temperature: 0.4,
  apiKey: process.env.GROQ_API_KEY,
  configuration: {
    baseURL: 'https://api.groq.com/openai/v1',
  },
});

// ─────────────────────────────────────────────
// Node 1: checkCachedReports
// Reads pre-generated ai_reports from the database.
// Also runs RAG search in parallel.
// ─────────────────────────────────────────────

async function checkCachedReports(state: WorkflowStateType): Promise<Partial<WorkflowStateType>> {
  try {
    const intent = detectIntent(state.question);
    const reportTypes = INTENT_REPORT_MAP[intent] ?? INTENT_REPORT_MAP.general;

    // Fetch the most recent report for each matching type in parallel
    const reportPromises = reportTypes.map((type) =>
      prisma.ai_reports.findFirst({
        where: { studentId: state.studentId, type },
        orderBy: { generatedAt: 'desc' },
      })
    );

    // Run RAG search in parallel alongside report fetching
    const ragPromise = searchDocuments(state.question, 3).catch(() => []);

    const [reports, ragResults] = await Promise.all([
      Promise.all(reportPromises),
      ragPromise,
    ]);

    // Build RAG context string
    let ragContext = '';
    if (ragResults.length > 0) {
      ragContext = ragResults
        .map((r: any) => `[${r.documentTitle}]\n${r.content}`)
        .join('\n\n---\n\n');
    }

    // Build cached context string from found reports
    const foundReports = reports.filter(Boolean);
    if (foundReports.length === 0) {
      return { hasCachedData: false, ragContext };
    }

    const contextParts: string[] = [];
    for (const report of foundReports) {
      if (!report) continue;
      contextParts.push(`## ${report.type.replace(/_/g, ' ')}\n${report.content}`);
    }

    const cachedContext = contextParts.join('\n\n');
    return { hasCachedData: true, cachedContext, ragContext };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    console.error('[AI Workflow] checkCachedReports failed:', message);
    return { hasCachedData: false, ragContext: '' };
  }
}

// ─────────────────────────────────────────────
// Node 2: fetchData (only runs when no cache)
// ─────────────────────────────────────────────

async function fetchData(state: WorkflowStateType): Promise<Partial<WorkflowStateType>> {
  // Always fetch live DB data so the AI can answer real-time dashboard questions
  try {
    const studentData = await getAllStudentData(state.studentId);
    
    console.log('[AI Workflow] Fetched Live Data:');
    console.log(`- Marks: ${studentData.marks.length}`);
    console.log(`- Attendance: ${studentData.attendance.length}`);
    console.log(`- Pending Assignments: ${studentData.pendingAssignments.length}`);
    console.log(`- Exam Results: ${studentData.examResults.length}`);

    return { studentData };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown DB error';
    console.error('[AI Workflow] fetchData failed:', message);
    return { error: `Failed to load student data: ${message}` };
  }
}

// ─────────────────────────────────────────────
// Node 3: runAnalytics (only runs when no cache)
// ─────────────────────────────────────────────

async function runAnalytics(state: WorkflowStateType): Promise<Partial<WorkflowStateType>> {
  if (!state.studentData || state.error) {
    return {};
  }

  try {
    const analytics = buildAnalyticsSummary({
      attendance: state.studentData.attendance,
      marks: state.studentData.marks,
      examResults: state.studentData.examResults,
      remarks: state.studentData.remarks,
      fees: state.studentData.fees,
      pendingAssignmentCount: state.studentData.pendingAssignments.length,
    });

    return { analytics };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown analytics error';
    console.error('[AI Workflow] runAnalytics failed:', message);
    return { error: `Analytics computation failed: ${message}` };
  }
}

// ─────────────────────────────────────────────
// Node 4: callLLM
// Builds the prompt from either cached reports or live analytics, then calls the LLM.
// ─────────────────────────────────────────────

async function callLLM(state: WorkflowStateType): Promise<Partial<WorkflowStateType>> {
  try {
    let systemPromptText: string;

    if (state.analytics && state.studentData) {
      // Build full prompt from live analytics and inject cached reports if any
      const recentRemarks = state.studentData.remarks
        .slice(0, 3)
        .map((r: any) => `${r.teacherName} (${r.priority}): ${r.remark}`);

      const liveMarksData = state.studentData.marks.length > 0 
        ? state.studentData.marks.map((m: any) => `Assignment: ${m.assignment.title}, Subject: ${m.assignment.subject.name}, Score: ${m.score}/${m.assignment.maxMarks} (${Math.round((m.score/m.assignment.maxMarks)*100)}%)`).join('\n')
        : 'None';
        
      const livePendingAssignments = state.studentData.pendingAssignments.length > 0
        ? state.studentData.pendingAssignments.map((a: any) => `Title: ${a.title}, Subject: ${a.subjectName}, Due: ${new Date(a.dueDate).toLocaleDateString()}, Max Marks: ${a.maxMarks}`).join('\n')
        : 'None';

      const liveExamResults = state.studentData.examResults.length > 0
        ? state.studentData.examResults.map((e: any) => `Exam: ${e.examName}, Subject: ${e.subjectName}, Marks: ${e.marks}/${e.maxMarks}, Grade: ${e.grade}`).join('\n')
        : 'None';

      const liveAttendance = state.studentData.attendance.slice(0, 10).map((a: any) => `Date: ${new Date(a.date).toLocaleDateString()}, Status: ${a.status}`).join('\n');

      const liveDataText = `## Live Marks Data\n${liveMarksData}\n\n## Live Pending Assignments\n${livePendingAssignments}\n\n## Live Exam Results\n${liveExamResults}\n\n## Live Attendance (last 10 records)\n${liveAttendance}`;

      systemPromptText = buildSystemPrompt({
        profile: state.studentData.profile,
        attendanceSummary: state.analytics.attendanceSummary,
        averageMarks: state.analytics.averageMarks,
        gpa: state.analytics.gpa,
        weakSubjects: state.analytics.weakSubjects,
        riskScore: state.analytics.riskScore,
        pendingAssignmentCount: state.studentData.pendingAssignments.length,
        recentRemarks,
        ragContext: state.ragContext || undefined,
        liveDataText,
      });

      if (state.hasCachedData && state.cachedContext) {
        systemPromptText += `\n\n## Additional Pre-Generated AI Reports\nThe following are deeper historical insights. Use them to provide a richer answer if relevant:\n${state.cachedContext}`;
      }
      
      // Removed json format string
    } else if (state.hasCachedData && state.cachedContext) {
      // FALLBACK PATH: If live DB failed for some reason, use only cached reports
      systemPromptText = `You are a helpful and empathetic school assistant AI for a parent communication portal.
You help parents understand their child's academic progress, attendance, and overall well-being.

## Pre-Generated AI Reports (Use this as your primary data source)
${state.cachedContext}

${state.ragContext ? `## School Documents (Policy / Context)\n${state.ragContext}` : ''}

## Instructions
- Answer the parent's question clearly and concisely using the report data above.
- Be warm, supportive, and constructive — never alarming.
- If the student is struggling, suggest actionable improvements.
- If asked something not covered in the reports, say so honestly.
- Keep responses focused and under 200 words unless a detailed explanation is requested.
- Do NOT make up data that isn't in the context above.
- If you use information from 'School Documents', make sure to include the document title in your 'citations' array.
- If you use information from 'School Documents', make sure to include the document title in your 'citations' array.`;
    } else {
      return {
        answer: state.error || "I'm sorry, I couldn't retrieve the student's data right now. Please try again.",
      };
    }

    const ChatOutputSchema = z.object({
      answer: z.string().describe("The conversational response to the parent"),
      suggestedQuestions: z.array(z.string()).describe("2-3 short, relevant follow-up questions the parent might want to ask next based on their context"),
      citations: z.array(z.string()).describe("Titles of any school documents referenced in the answer, if any")
    });

    const structuredLlm = llm.withStructuredOutput(ChatOutputSchema, { name: "extract", method: "functionCalling" });

    const messages = [
      new SystemMessage(systemPromptText),
      ...state.chatHistory,
      new HumanMessage(state.question),
    ];

    console.log("=== FULL SYSTEM PROMPT ===");
    console.log(systemPromptText);
    console.log("=== END SYSTEM PROMPT ===");

    console.log("=== MESSAGES TO LLM ===");
    console.log(JSON.stringify(messages, null, 2));
    console.log("=== END MESSAGES ===");

    const startTime = Date.now();
    const response = await structuredLlm.invoke(messages);
    const endTime = Date.now();

    // @ts-ignore
    prisma.ai_logs.create({
      data: {
        prompt: JSON.stringify(messages.map(m => ({ role: m._getType(), content: m.content }))),
        response: JSON.stringify(response),
        model: "gpt-4o-mini", // static or llm.modelName if available
        timingMs: endTime - startTime,
        functionName: "generateAnswer",
      }
    }).catch((e: any) => console.error("Failed to log AI call:", e));

    return { 
      answer: response.answer,
      suggestedQuestions: response.suggestedQuestions,
      citations: response.citations
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown LLM error';
    console.error('[AI Workflow] callLLM failed:', message);
    return {
      answer: "I'm having trouble connecting to the AI right now. Please try again in a moment.",
    };
  }
}

// ─────────────────────────────────────────────
// Build Graph
// ─────────────────────────────────────────────

const graph = new StateGraph(WorkflowState)
  .addNode('checkCachedReports', checkCachedReports)
  .addNode('fetchData', fetchData)
  .addNode('runAnalytics', runAnalytics)
  .addNode('callLLM', callLLM)
  .addEdge('__start__', 'checkCachedReports')
  .addConditionalEdges('checkCachedReports', (state) => {
    // Always fetch live data for accuracy — use cache only to ENRICH the prompt
    return 'fetchData';
  })
  .addEdge('fetchData', 'runAnalytics')
  .addEdge('runAnalytics', 'callLLM')
  .addEdge('callLLM', '__end__')
  .compile();

// ─────────────────────────────────────────────
// Public Entry Point
// ─────────────────────────────────────────────

export interface ChatResponse {
  answer: string;
  suggestedQuestions: string[];
  citations: string[];
}

/**
 * runAIWorkflow — the single function called by the chat route.
 *
 * @param question    - The parent's question in natural language
 * @param studentId   - The student's DB id
 * @param chatHistory - Previous chat messages
 * @returns           - ChatResponse object containing answer, questions, and citations
 */
export async function runAIWorkflow(
  question: string, 
  studentId: string,
  chatHistory: BaseMessage[] = []
): Promise<ChatResponse> {
  const result = await graph.invoke({ studentId, question, chatHistory });
  
  return {
    answer: result.answer || "I couldn't generate a response. Please try again.",
    suggestedQuestions: result.suggestedQuestions || [],
    citations: result.citations || []
  };
}
