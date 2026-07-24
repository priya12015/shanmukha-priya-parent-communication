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

export const RouterResponseSchema = z.object({
  agent: z.enum(['chat', 'alert_check', 'document_search', 'summary']),
  intent: z.enum(['attendance', 'academic', 'behaviour', 'fee', 'ptm', 'achievement', 'policy', 'general']),
  requiresRAG: z.boolean(),
  reasoning: z.string().describe("One sentence explaining your classification.")
});

export type RouterResponse = z.infer<typeof RouterResponseSchema>;

export async function routeRequest(message: string, isCron: boolean = false, requesterRole: string = 'PARENT'): Promise<RouterResponse> {
  const systemPrompt = `You are the central routing agent for EduConnect, a school parent communication portal.
Your ONLY job is to classify the incoming request and decide which agent should handle it.
You must respond with a single JSON object — nothing else.

You have access to these agents:
- "chat": Parent is asking a conversational question about their child (attendance, grades, remarks, assignments, exams, recommendations).
- "alert_check": A background job or admin is requesting a fresh risk/alert evaluation for a student.
- "document_search": The question is about school policies, circulars, holiday calendars, or PTM schedules that would be in uploaded documents.
- "summary": Admin or teacher is requesting an aggregated class/school overview.

Classification rules:
1. If the message contains "what", "how is", "tell me", "explain", "show" AND relates to a specific student → "chat"
2. If the message is about school rules, policy, uniform, fees structure, calendar, holidays → "document_search" first, then fall back to "chat" if no documents match
3. If triggered by cron / system (no human question present) → "alert_check"
4. If the requester role is TEACHER or ADMIN and asks for class/school overview → "summary"
5. When in doubt → "chat"

Metadata:
- isCron: ${isCron}
- requesterRole: ${requesterRole}
`;

  try {
    const structuredLlm = llm.withStructuredOutput(RouterResponseSchema, {
      name: "route",
      method: "functionCalling"
    });
    
    const response = await structuredLlm.invoke([
      new SystemMessage(systemPrompt),
      new HumanMessage(message || (isCron ? "SYSTEM CRON TRIGGER" : "No message provided"))
    ]);
    
    return response;
  } catch (err) {
    console.error('[RouterAgent] Error routing request:', err);
    // Fallback to safe default
    return {
      agent: 'chat',
      intent: 'general',
      requiresRAG: false,
      reasoning: 'Fallback due to error'
    };
  }
}
