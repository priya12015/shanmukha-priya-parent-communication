import { prisma } from '@/database';
import { searchDocuments } from './ragSearch';
import { GoogleGenerativeAI } from '@google/generative-ai';

async function main() {
  console.log('[TestRAG] Setting up fake document...');

  // Get a user to act as uploader
  const user = await prisma.user.findFirst();
  if (!user) {
    throw new Error('No user found to act as uploader');
  }

  // Create fake document
  const documentId = 'test-doc-' + Date.now();
  await prisma.documents.create({
    data: {
      id: documentId,
      title: 'Fake Test Document',
      fileUrl: 'http://localhost/test.pdf',
      category: 'GENERAL',
      uploader: { connect: { id: user.id } }
    }
  });

  const testContent = "The standard school uniform policy requires students to wear navy blue trousers and a white shirt on all weekdays except Friday. On Friday, students can wear their PE kit.";
  
  // Embed fake chunk
  console.log('[TestRAG] Embedding test content...');
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
  const model = genAI.getGenerativeModel({ model: 'gemini-embedding-2' });
  const result = await model.embedContent({
    content: { role: 'user', parts: [{ text: testContent }] },
    outputDimensionality: 768
  } as any);
  const vector = result.embedding.values;

  // Insert fake chunk
  console.log('[TestRAG] Inserting chunk into PGVector...');
  // @ts-ignore
  const vectorSql = prisma.$raw? prisma.$raw(`'[${vector.join(',')}]'::vector`) : require('@prisma/client').Prisma.raw(`'[${vector.join(',')}]'::vector`);
  
  await prisma.$executeRaw`
    INSERT INTO document_chunks ("id", "documentId", "chunkIndex", "content", "embedding")
    VALUES (
      gen_random_uuid()::text,
      ${documentId},
      0,
      ${testContent},
      ${vectorSql}
    )
  `;

  // Search
  console.log('[TestRAG] Searching for "What should students wear on Friday?"...');
  const results = await searchDocuments('What should students wear on Friday?', 3);

  console.log(`\n[TestRAG] Found ${results.length} results:`);
  results.forEach(r => {
    console.log(`- Score: ${r.similarity.toFixed(4)} (> 0: ${r.similarity > 0})`);
    console.log(`  Title: ${r.documentTitle}`);
    console.log(`  Content: ${r.content}`);
  });

  // Cleanup
  console.log('\n[TestRAG] Cleaning up test data...');
  await prisma.document_chunks.deleteMany({
    where: { documentId }
  });
  await prisma.documents.delete({
    where: { id: documentId }
  });

  console.log('[TestRAG] Test completed successfully.');
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
