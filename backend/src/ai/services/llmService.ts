import { ChatOpenAI } from '@langchain/openai';
import { prisma } from '@/database';

export const model = new ChatOpenAI({
  modelName: 'llama-3.3-70b-versatile',
  temperature: 0.2,
  apiKey: process.env.GROQ_API_KEY,
  configuration: {
    baseURL: 'https://api.groq.com/openai/v1',
  },
});

/**
 * Helper to invoke LLM and log the prompt/response to ai_logs.
 */
export async function invokeLLMWithLogging(
  prompt: string,
  functionName: string,
  options?: { maxTokens?: number; temperature?: number }
) {
  const startTime = Date.now();
  
  let currentModel = model;
  if (options?.temperature !== undefined || options?.maxTokens !== undefined) {
    currentModel = new ChatOpenAI({
      modelName: 'llama-3.3-70b-versatile',
      temperature: options.temperature ?? 0.2,
      maxTokens: options.maxTokens,
      apiKey: process.env.GROQ_API_KEY,
      configuration: {
        baseURL: 'https://api.groq.com/openai/v1',
      },
    });
  }

  try {
    const response = await currentModel.invoke(prompt);
    const timingMs = Date.now() - startTime;
    const responseText = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);

    // Write audit log
    await prisma.ai_logs.create({
      data: {
        prompt,
        response: responseText,
        model: 'llama-3.3-70b-versatile',
        timingMs,
        functionName,
      },
    });

    return responseText;
  } catch (error: any) {
    const timingMs = Date.now() - startTime;
    await prisma.ai_logs.create({
      data: {
        prompt,
        response: `ERROR: ${error.message}`,
        model: 'llama-3.3-70b-versatile',
        timingMs,
        functionName,
      },
    });
    throw error;
  }
}

/**
 * Clean a string of markdown wrappers or conversational clutter and parse as JSON.
 */
export function cleanAndParseJSON(text: string): any {
  let cleaned = text.trim();
  
  // Strip markdown code block markers
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```(?:json)?\n?/i, '').replace(/\n?```$/i, '').trim();
  }
  
  // Extract JSON array or object
  const firstBrace = cleaned.indexOf('{');
  const firstBracket = cleaned.indexOf('[');
  
  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    const lastBrace = cleaned.lastIndexOf('}');
    if (lastBrace !== -1) {
      cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }
  } else if (firstBracket !== -1) {
    const lastBracket = cleaned.lastIndexOf(']');
    if (lastBracket !== -1) {
      cleaned = cleaned.substring(firstBracket, lastBracket + 1);
    }
  }
  
  return JSON.parse(cleaned);
}

