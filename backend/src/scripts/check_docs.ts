import { prisma } from '../database';

async function check() {
  const docs = await prisma.documents.findMany({
    orderBy: { createdAt: 'desc' },
    take: 3,
    include: { processingJob: true }
  });
  
  console.log('LATEST DOCUMENTS:');
  for (const doc of docs) {
    console.log(`- ${doc.title} [${doc.category}] (ID: ${doc.id})`);
    if (doc.processingJob) {
      console.log(`  Processing Job: ${doc.processingJob.status}, Chunks: ${doc.processingJob.chunksCreated}, Error: ${doc.processingJob.errorMessage}`);
    }
    
    // Check if any exams were created for this doc
    const exams = await prisma.exams.findMany({ where: { documentId: doc.id } });
    console.log(`  Exams extracted: ${exams.length}`);
    if (exams.length > 0) {
      console.log(`  Exam sample:`, exams[0].name, exams[0].examDate);
    }
  }

  const allExams = await prisma.exams.findMany({
    orderBy: { createdAt: 'desc' },
    take: 5
  });
  console.log('\nLATEST EXAMS IN DB:');
  allExams.forEach(e => console.log(`- ${e.name} (Subject: ${e.subjectId}) on ${e.examDate}`));
}

check().catch(console.error).finally(() => prisma.$disconnect());
