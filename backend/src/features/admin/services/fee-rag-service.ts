import { ChatOpenAI } from '@langchain/openai';
import { SystemMessage } from '@langchain/core/messages';
import { searchDocuments } from '@/ai/rag/ragSearch';

const llm = new ChatOpenAI({
  model: 'llama-3.1-8b-instant',
  temperature: 0.1,
  apiKey: process.env.GROQ_API_KEY,
  configuration: {
    baseURL: 'https://api.groq.com/openai/v1',
  },
});

// In-memory cache to prevent hitting LLM rate limits for concurrent or consecutive requests
const classCache = new Map<string, { breakdown: Array<{ name: string; amount: number; paid: number }>; timestamp: number }>();
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes cache TTL

export function clearFeeCache() {
  console.log('[RAG Fees] Clearing fee structure cache.');
  classCache.clear();
}

export async function getFeeStructureFromRAG(className: string): Promise<Array<{ name: string; amount: number; paid: number }> | null> {
  const normalizedClass = className.trim().toLowerCase();
  const cached = classCache.get(normalizedClass);
  
  if (cached && (Date.now() - cached.timestamp < CACHE_TTL)) {
    console.log(`[RAG Fees] Returning cached fee structure for class: "${className}"`);
    return cached.breakdown.map(item => ({ ...item, paid: 0 }));
  }

  try {
    const searchString = `fee structure class ${className} annual fee list admission tuition security deposit laboratory exam library class transportation transport bus van fee`;
    console.log(`[RAG Fees] Searching vector database with query: "${searchString}"`);
    
    // Retrieve top 8 matching document chunks from the PDF database
    const ragResults = await searchDocuments(searchString, 8);
    if (ragResults.length === 0) {
      console.log(`[RAG Fees] No matching document chunks found in vector database for class ${className}`);
      return null;
    }

    const contextText = ragResults.map(r => `Document: ${r.documentTitle}\nContent: ${r.content}`).join('\n\n');

    const systemPrompt = `You are a school database extraction agent. Your job is to extract the school fee structure for class "${className}" from the provided context.
    
Context from uploaded school fee structure documents:
${contextText}

Extract the list of individual fee components and their respective amounts for class "${className}". 
Pay special attention to include "Transportation Fee" or "Transport Fee" or "Bus Fee" if it is mentioned in the document.
Return ONLY a strict JSON array of objects. Do NOT include markdown styling (e.g. do not write \`\`\`json or \`\`\`), and do not write any introductory or explanatory text. Return the raw array directly.

Format:
[
  { "name": "Registration Fee", "amount": 500, "paid": 0 },
  { "name": "Admission Fee", "amount": 18000, "paid": 0 },
  { "name": "Transportation Fee", "amount": 2500, "paid": 0 }
]

If the context does not specify any fee structure for class "${className}", return an empty array: []`;

    const res = await llm.invoke([new SystemMessage(systemPrompt)]);
    const content = (typeof res.content === 'string' ? res.content : JSON.stringify(res.content)).trim();
    
    // Clean potential markdown wrappers
    let cleanContent = content;
    if (cleanContent.startsWith('```')) {
      cleanContent = cleanContent.replace(/^```(json)?/, '').replace(/```$/, '').trim();
    }

    const parsed = JSON.parse(cleanContent);
    if (Array.isArray(parsed) && parsed.length > 0) {
      console.log(`[RAG Fees] Successfully extracted ${parsed.length} fee components for class ${className} from RAG context.`);
      const mappedBreakdown = parsed.map(p => ({
        name: String(p.name),
        amount: Number(p.amount),
        paid: 0
      }));
      
      // Save to cache
      classCache.set(normalizedClass, { breakdown: mappedBreakdown, timestamp: Date.now() });
      return mappedBreakdown;
    }
    
    console.log(`[RAG Fees] AI returned empty list or invalid format for class ${className}`);
    return null;
  } catch (err) {
    console.error(`[RAG Fees] getFeeStructureFromRAG failed:`, err);
    return null;
  }
}
