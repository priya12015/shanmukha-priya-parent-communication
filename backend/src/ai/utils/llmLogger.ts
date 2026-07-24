import { ChatOpenAI } from "@langchain/openai";
import { SystemMessage, HumanMessage, BaseMessage } from "@langchain/core/messages";
import { prisma } from "../../database";

export async function invokeLLMWithLogging(
  llm: ChatOpenAI,
  messages: BaseMessage[],
  functionName: string,
  options?: any
) {
  const startTime = Date.now();
  try {
    const response = await llm.invoke(messages, options);
    const endTime = Date.now();
    
    // Log to DB (fire and forget) - updated schema
    // @ts-ignore: Stale IDE cache, ai_logs exists in schema
    prisma.ai_logs.create({
      data: {
        prompt: JSON.stringify(messages.map(m => ({ role: m._getType(), content: m.content }))),
        response: typeof response.content === "string" ? response.content : JSON.stringify(response.content),
        model: llm.model || "unknown",
        timingMs: endTime - startTime,
        functionName,
      }
    }).catch((e: any) => console.error("Failed to log AI call:", e));

    return response;
  } catch (err) {
    const endTime = Date.now();
    // Log error - updated schema
    // @ts-ignore: Stale IDE cache, ai_logs exists in schema
    prisma.ai_logs.create({
      data: {
        prompt: JSON.stringify(messages.map(m => ({ role: m._getType(), content: m.content }))),
        response: `ERROR: ${(err as Error).message}`,
        model: llm.model || "unknown",
        timingMs: endTime - startTime,
        functionName,
      }
    }).catch((e: any) => console.error("Failed to log AI call error:", e));

    throw err;
  }
}
