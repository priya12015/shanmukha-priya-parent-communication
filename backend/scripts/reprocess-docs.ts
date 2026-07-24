import { prisma } from '../src/database';
import { processDocument } from '../src/ai/rag/documentProcessor';
import fs from 'fs';
import path from 'path';

async function main() {
  console.log("Starting forced doc re-processing...");
  const docs = await prisma.documents.findMany();

  console.log(`Found ${docs.length} documents total.`);
  for (const doc of docs) {
    console.log(`Processing document "${doc.title}" (ID: ${doc.id})...`);
    
    // Determine local path from fileUrl (e.g. /uploads/filename.pdf)
    const relativePath = doc.fileUrl.replace(/^\//, ''); // strip leading slash
    const fullPath = path.join(process.cwd(), relativePath);
    
    if (!fs.existsSync(fullPath)) {
      console.error(`File does not exist at path: ${fullPath}`);
      continue;
    }
    
    try {
      const fileBuffer = fs.readFileSync(fullPath);
      const { chunksCreated } = await processDocument(doc.id, fileBuffer);
      console.log(`Successfully processed "${doc.title}": created ${chunksCreated} chunks.`);
    } catch (err: any) {
      console.error(`Failed to process "${doc.title}":`, err.message || err);
    }
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
