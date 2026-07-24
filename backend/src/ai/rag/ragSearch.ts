/**
 * RAG Search
 *
 * Embeds a query using Google Gemini gemini-embedding-2 (768 dims) and runs a
 * pgvector cosine-similarity search against document_chunks.
 *
 * ──────────────────────────────────────────────────────────────────────────
 * WHY Prisma.sql + Prisma.raw FOR THE VECTOR LITERAL
 * ──────────────────────────────────────────────────────────────────────────
 * Prisma's $queryRaw / $executeRaw tagged-template helpers turn every ${...}
 * interpolation into a *parameterised bind*. Postgres receives the value as a
 * plain text binding, and the trailing `::vector` cast that appears in the SQL
 * string is NEVER applied to it — resulting in a type-mismatch error.
 *
 * The correct approach is to build the literal with Prisma.sql`...` and embed
 * the vector string via Prisma.raw(...) so it lands in the SQL verbatim:
 *
 *   Prisma.raw(`'[0.1,0.2,...]'::vector`)
 *
 * This is the only Prisma-safe way to pass pgvector array literals.
 */

import { Prisma } from '@prisma/client';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { prisma } from '@/database';

// ─── Embedding client ──────────────────────────────────────────────────────

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const model = genAI.getGenerativeModel({ model: 'gemini-embedding-2' }); // 768 dims

// ─── Types ─────────────────────────────────────────────────────────────────

export interface RAGResult {
  documentId: string;
  documentTitle: string;
  chunkIndex: number;
  content: string;
  /** 0–1 cosine similarity; higher = more relevant */
  similarity: number;
}

// ─── Raw row shape returned from $queryRaw ─────────────────────────────────

interface RawChunkRow {
  id: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  similarity: number;
  title: string;
}

// ─── Core search ───────────────────────────────────────────────────────────

/**
 * searchDocuments — find the most relevant document chunks for a query.
 *
 * Returns an empty array (never throws) so callers in the LangGraph workflow
 * can safely call this without a try/catch of their own.
 *
 * @param query  Natural language question / search string
 * @param topK   Number of top results to return (default 5)
 */
export async function searchDocuments(query: string, topK = 5): Promise<RAGResult[]> {
  if (!query?.trim()) return [];

  try {
    // 1. Embed the query string → float[] of length 768
    const result = await model.embedContent({
      content: { role: 'user', parts: [{ text: query.trim() }] },
      outputDimensionality: 768
    } as any);
    const queryVector = result.embedding.values;

    // 2. Build the Postgres array literal: '[0.01,0.02,...]'::vector
    //    We MUST use Prisma.raw() so this lands in the SQL verbatim.
    //    DO NOT interpolate it as a normal ${} bind — Prisma would send it as
    //    a bound text parameter and the ::vector cast would never be applied.
    const vectorSql = Prisma.raw(`'[${queryVector.join(',')}]'::vector`);
    const limitSql = Prisma.raw(String(Math.max(1, Math.floor(topK))));

    // 3. Cosine similarity search.
    //    pgvector <=> = cosine *distance* (0 = identical, 2 = opposite).
    //    We convert to similarity: 1 - distance  →  1 = identical.
    const rows = await prisma.$queryRaw<RawChunkRow[]>(Prisma.sql`
      SELECT
        dc.id,
        dc."documentId",
        dc."chunkIndex",
        dc.content,
        d.title,
        (1 - (dc.embedding <=> ${vectorSql})) AS similarity
      FROM document_chunks dc
      JOIN documents d ON d.id = dc."documentId"
      WHERE dc.embedding IS NOT NULL
      ORDER BY dc.embedding <=> ${vectorSql}
      LIMIT ${limitSql}
    `);

    return rows.map((r) => ({
      documentId: r.documentId,
      documentTitle: r.title,
      chunkIndex: Number(r.chunkIndex),
      content: r.content,
      similarity: Number(r.similarity),
    }));
  } catch (err) {
    console.error('[RAG] searchDocuments failed:', err);
    return [];
  }
}

// ─── Test helper ───────────────────────────────────────────────────────────

/**
 * testRAGSearch — run a search and pretty-print results to the console.
 *
 * Usage (from the project root, after ts-node or tsx is set up):
 *   npx tsx src/ai/rag/ragSearch.ts
 *
 * Or call it from any route/script during development:
 *   import { testRAGSearch } from '@/ai/rag/ragSearch';
 *   await testRAGSearch('What is the attendance policy?');
 */
export async function testRAGSearch(query: string, topK = 5): Promise<void> {
  console.log(`\n[RAG Test] Query: "${query}" | topK=${topK}`);
  console.log('─'.repeat(60));

  const results = await searchDocuments(query, topK);

  if (results.length === 0) {
    console.log('[RAG Test] No results returned. Possible causes:');
    console.log('  • No documents have been processed yet (run an upload first)');
    console.log('  • GROQ_API_KEY is not set or is invalid');
    console.log('  • pgvector extension is not enabled on the database');
    return;
  }

  results.forEach((r, i) => {
    console.log(`\n[${i + 1}] "${r.documentTitle}" — chunk ${r.chunkIndex}`);
    console.log(`    Similarity: ${(r.similarity * 100).toFixed(1)}%`);
    console.log(`    Preview:    ${r.content.slice(0, 120).replace(/\n/g, ' ')}…`);
  });

  console.log('\n[RAG Test] Done.');
}

// Allow direct execution:  npx tsx src/ai/rag/ragSearch.ts
if (require.main === module) {
  testRAGSearch(process.argv[2] ?? 'attendance policy').finally(() => process.exit(0));
}
