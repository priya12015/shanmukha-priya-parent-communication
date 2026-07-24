/**
 * Step 3 — Document Processor (RAG Pipeline)
 * Extracts text from PDFs, chunks it, generates embeddings, saves to PGVector.
 *
 * Pipeline:
 *   fileBuffer → pdf-parse → RecursiveCharacterTextSplitter → OpenAIEmbeddings → document_chunks (pgvector)
 *
 * NOTE: The embedding INSERT uses Prisma.sql + Prisma.raw to inject the vector
 * literal verbatim into the SQL. Prisma's tagged-template interpolations are
 * sent as bound parameters; the ::vector cast would never reach them that way.
 */

import { PDFParse } from 'pdf-parse';

import { Prisma } from '@prisma/client';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { prisma } from '@/database';
import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';

// ─────────────────────────────────────────────
// Config
// ─────────────────────────────────────────────

const CHUNK_SIZE = 1000;     // characters per chunk
const CHUNK_OVERLAP = 200;   // overlap between chunks
const EMBEDDING_MODEL = 'gemini-embedding-2'; // 768 dims (via outputDimensionality)

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const model = genAI.getGenerativeModel({ model: EMBEDDING_MODEL });

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: CHUNK_SIZE,
  chunkOverlap: CHUNK_OVERLAP,
});

// ─────────────────────────────────────────────
// Core Pipeline
// ─────────────────────────────────────────────

/**
 * processDocument — full RAG ingestion pipeline.
 * Call this after saving a document record to the DB.
 *
 * @param documentId  - The ID of the already-saved `documents` record
 * @param fileBuffer  - Raw PDF file buffer from multer
 */
export async function processDocument(
  documentId: string,
  fileBuffer: Buffer,
): Promise<{ chunksCreated: number }> {
  // 1. Extract text from PDF
  const parser = new PDFParse(new Uint8Array(fileBuffer));
  const pdfData = await parser.getText();
  const rawText = pdfData.text.trim();

  if (!rawText) {
    throw new Error('No extractable text found in PDF');
  }

  // 2. Split into chunks
  const chunks = await splitter.splitText(rawText);

  if (chunks.length === 0) {
    throw new Error('Text splitting produced 0 chunks');
  }

  // 3. Generate embeddings (batch call)
  const vectors: number[][] = [];
  for (const chunk of chunks) {
    const result = await model.embedContent({
      content: { role: 'user', parts: [{ text: chunk }] },
      outputDimensionality: 768
    } as any);
    vectors.push(result.embedding.values);
  }

  // 4. Delete any existing chunks for this document (re-processing support)
  await prisma.document_chunks.deleteMany({ where: { documentId } });

  // 5. Insert chunks + embeddings via raw SQL (pgvector requires array literal syntax).
  //    IMPORTANT: the vector literal must be injected with Prisma.raw() inside
  //    Prisma.sql so it lands in the SQL verbatim and the ::vector cast is applied
  //    by Postgres. A normal ${} bind would send it as a text parameter and the
  //    cast would be silently ignored, causing a type-mismatch error at runtime.
  for (let i = 0; i < chunks.length; i++) {
    const vectorSql = Prisma.raw(`'[${vectors[i].join(',')}]'::vector`);

    await prisma.$executeRaw(Prisma.sql`
      INSERT INTO document_chunks ("id", "documentId", "chunkIndex", "content", "embedding")
      VALUES (
        gen_random_uuid()::text,
        ${documentId},
        ${i},
        ${chunks[i]},
        ${vectorSql}
      )
    `);
  }

  // 6. Perform structured data extraction if it is a structured document type
  const doc = await prisma.documents.findUnique({ where: { id: documentId } });
  if (
    doc?.category === 'FEE_SCHEDULE' ||
    doc?.category === 'EVENT' ||
    doc?.category === 'CALENDAR' ||
    doc?.category === 'HOLIDAY' ||
    doc?.category === 'CIRCULAR'
  ) {
    await extractStructuredData(documentId, rawText, doc.category);
  }

  // 7. Extract exam schedules from CIRCULAR / CALENDAR / GENERAL documents
  if (doc?.category === 'CIRCULAR' || doc?.category === 'CALENDAR' || doc?.category === 'GENERAL') {
    await extractExamSchedules(documentId, rawText).catch(err =>
      console.error('[DocumentProcessor] Exam extraction failed:', err)
    );
  }

  return { chunksCreated: chunks.length };
}

async function extractStructuredData(documentId: string, rawText: string, category: string) {
  const llm = new ChatOpenAI({
    model: 'llama-3.3-70b-versatile',
    temperature: 0.1,
    apiKey: process.env.GROQ_API_KEY,
    configuration: {
      baseURL: 'https://api.groq.com/openai/v1',
    },
  });
  
  try {
    if (category === 'FEE_SCHEDULE') {
      const FeeExtractionSchema = z.object({
        deadlines: z.array(z.object({
          className: z.string().describe("Class name (e.g. 'Class 10', 'ALL')"),
          feeComponent: z.string().describe("Name of the fee component (e.g. 'Tuition Fee')"),
          deadlineDate: z.string().describe("Deadline date in YYYY-MM-DD format")
        }))
      });
      const structuredLlm = llm.withStructuredOutput(FeeExtractionSchema, {
        name: "extractFees",
        method: "functionCalling"
      });
      const prompt = `Extract all fee deadlines from the following document text:\n\n${rawText}`;
      const result = await structuredLlm.invoke(prompt);
      
      if (result.deadlines && result.deadlines.length > 0) {
        for (const f of result.deadlines) {
          try {
            const dDate = new Date(f.deadlineDate);
            if (isNaN(dDate.getTime())) {
              console.warn('[DocumentProcessor] Invalid fee deadline date:', f.deadlineDate);
              continue;
            }
            await prisma.fee_deadlines.upsert({
              where: { className_feeComponent: { className: f.className, feeComponent: f.feeComponent } },
              update: { deadlineDate: dDate, documentId, status: 'ACTIVE' },
              create: { className: f.className, feeComponent: f.feeComponent, deadlineDate: dDate, documentId, status: 'ACTIVE' }
            });
          } catch (e) {
            console.error('[DocumentProcessor] Failed to save fee deadline:', e);
          }
        }
      }
    } else if (category === 'EVENT' || category === 'CALENDAR' || category === 'HOLIDAY' || category === 'CIRCULAR') {
      const EventExtractionSchema = z.object({
        events: z.array(z.object({
          title: z.string(),
          description: z.string().optional(),
          eventType: z.string().optional().describe("Type of event (e.g. 'HOLIDAY', 'SPORTS')"),
          startDate: z.string().describe("Start date in YYYY-MM-DD format"),
          endDate: z.string().optional().describe("End date in YYYY-MM-DD format"),
          applicableClasses: z.array(z.string()).optional().describe("Array of class names, e.g. ['Class 10'] or ['ALL']")
        }))
      });
      const structuredLlm = llm.withStructuredOutput(EventExtractionSchema, {
        name: "extractEvents",
        method: "functionCalling"
      });

      // Split raw text into chunks of 4000 characters with 500 characters overlap
      const extractionChunks: string[] = [];
      let index = 0;
      while (index < rawText.length) {
        extractionChunks.push(rawText.substring(index, index + 4000));
        if (index + 4000 >= rawText.length) break;
        index += 3500;
      }

      console.log(`[DocumentProcessor] Splitting calendar text into ${extractionChunks.length} extraction chunks to prevent LLM truncation.`);

      for (let idx = 0; idx < extractionChunks.length; idx++) {
        const chunk = extractionChunks[idx];
        console.log(`[DocumentProcessor] Extracting calendar events from chunk ${idx + 1}/${extractionChunks.length}...`);
        
        const prompt = `You are a school calendar extraction assistant.
Extract all calendar events, exams, events, and holidays from the following text section.
Note: If the year is not explicitly written next to a date (e.g., '14 Nov'), look at the rest of the text for the academic calendar year (usually 2026 or 2027) and format the date with that year (e.g., '2026-11-14').

Text section:
${chunk}`;

        try {
          const result = await structuredLlm.invoke(prompt);
          if (result.events && result.events.length > 0) {
            console.log(`[DocumentProcessor] Chunk ${idx + 1} yielded ${result.events.length} events.`);
            for (const e of result.events) {
              try {
                const startD = new Date(e.startDate);
                if (isNaN(startD.getTime())) {
                  console.warn('[DocumentProcessor] Invalid event start date:', e.startDate);
                  continue;
                }
                const endD = e.endDate ? new Date(e.endDate) : startD;
                const finalEndD = isNaN(endD.getTime()) ? startD : endD;

                // De-duplicate checking
                const existing = await prisma.calendar_events.findFirst({
                  where: {
                    title: e.title,
                    startDate: startD,
                    endDate: finalEndD
                  }
                });

                if (!existing) {
                  await prisma.calendar_events.create({
                    data: {
                      title: e.title,
                      description: e.description || '',
                      eventType: e.eventType || 'GENERAL',
                      startDate: startD,
                      endDate: finalEndD,
                      applicableClasses: e.applicableClasses || ['ALL'],
                      documentId,
                      status: 'APPROVED'
                    }
                  });
                }
              } catch (err) {
                console.error('[DocumentProcessor] Failed to save event:', err);
              }
            }
          }
        } catch (chunkErr) {
          console.error(`[DocumentProcessor] Failed to extract from chunk ${idx + 1}:`, chunkErr);
        }
      }
    }
  } catch (error) {
    console.error(`[DocumentProcessor] Structured extraction failed for doc ${documentId}:`, error);
  }
}

/**
 * getDocumentTextPreview — extract first 500 chars of PDF text for UI preview.
 */
export async function getDocumentTextPreview(fileBuffer: Buffer): Promise<string> {
  const parser = new PDFParse(new Uint8Array(fileBuffer));
  const pdfData = await parser.getText();
  return pdfData.text.slice(0, 500).trim();
}

/**
 * extractExamSchedules — LLM-powered extraction of exam schedules from circulars/calendars.
 * Creates exams records per section and notifies teachers + parents.
 */
async function extractExamSchedules(documentId: string, rawText: string): Promise<void> {
  const llm = new ChatOpenAI({
    model: 'llama-3.3-70b-versatile',
    temperature: 0.1,
    apiKey: process.env.GROQ_API_KEY,
    configuration: { baseURL: 'https://api.groq.com/openai/v1' },
  });

  const ExamExtractionSchema = z.object({
    exams: z.array(z.object({
      name: z.string().describe("Exam/test name, e.g. 'Unit Test 1', 'Midterm', 'Slip Test'"),
      subjectName: z.string().describe("Subject name exactly as written, e.g. 'Mathematics', 'Science', 'Computers'"),
      className: z.string().optional().describe("Class name if mentioned, e.g. 'Class 10', 'Class 9'. If for all classes, leave empty or use 'ALL'"),
      examDate: z.string().describe("Date in YYYY-MM-DD format"),
      maxMarks: z.number().optional().describe("Maximum marks if mentioned, default 100"),
    }))
  });

  const structuredLlm = llm.withStructuredOutput(ExamExtractionSchema, {
    name: 'extractExams',
    method: 'functionCalling',
  });

  const prompt = `You are a school exam schedule extraction assistant.
Extract all exam, test, and assessment schedules from the following document text.
For each exam/test found, extract: the exam name, subject name, class name (or ALL if applicable to whole school), the exam date, and marks if mentioned.
Format dates as YYYY-MM-DD. If year is not mentioned, use the nearest upcoming year based on the month.

Document text:
${rawText.slice(0, 6000)}`;

  let result: { exams: any[] };
  try {
    result = await structuredLlm.invoke(prompt);
  } catch (err) {
    console.error('[ExamExtractor] LLM extraction failed:', err);
    return;
  }

  if (!result.exams || result.exams.length === 0) {
    console.log('[ExamExtractor] No exams found in document.');
    return;
  }

  console.log(`[ExamExtractor] Found ${result.exams.length} exam(s) to process.`);

  // Load all classes and sections once
  const allClasses = await prisma.classes.findMany({ include: { sections: true } });
  const allSubjects = await prisma.subjects.findMany();

  for (const examData of result.exams) {
    try {
      const examDate = new Date(examData.examDate);
      if (isNaN(examDate.getTime())) {
        console.warn('[ExamExtractor] Invalid date, skipping:', examData.examDate);
        continue;
      }

      // Resolve subject
      const subject = allSubjects.find(s =>
        s.name.toLowerCase() === examData.subjectName.toLowerCase() ||
        s.name.toLowerCase().includes(examData.subjectName.toLowerCase()) ||
        examData.subjectName.toLowerCase().includes(s.name.toLowerCase())
      );
      if (!subject) {
        console.warn(`[ExamExtractor] Subject not found: "${examData.subjectName}", skipping.`);
        continue;
      }

      // Determine which classes this exam applies to
      let targetClasses = allClasses;
      if (examData.className && examData.className !== 'ALL' && examData.className.trim() !== '') {
        const matchedClass = allClasses.find(c =>
          c.name.toLowerCase() === examData.className.toLowerCase() ||
          c.name.toLowerCase().includes(examData.className.toLowerCase().replace('class ', ''))
        );
        if (matchedClass) {
          targetClasses = [matchedClass];
        }
      }

      // For each target class, find sections that have a teacher assigned for this subject
      for (const cls of targetClasses) {
        // Find teacher_class_sections that teach this subject in this class
        const teacherSections = await prisma.teacher_class_sections.findMany({
          where: { classId: cls.id, subjectId: subject.id },
          include: { section: true, teacher: { include: { user: true } } }
        });

        const processedSectionIds = new Set<string>();
        
        if (teacherSections.length === 0) {
          // No teacher assigned for this subject in this class — still create for all sections
          for (const section of cls.sections) {
            processedSectionIds.add(section.id);
            await upsertExam({
              name: examData.name,
              subjectId: subject.id,
              classId: cls.id,
              sectionId: section.id,
              examDate,
              maxMarks: examData.maxMarks ? Number(examData.maxMarks) : 100,
              documentId,
            });
          }
        } else {
          // Create exam for each section that has this subject taught
          for (const tcs of teacherSections) {
            if (processedSectionIds.has(tcs.sectionId)) continue;
            processedSectionIds.add(tcs.sectionId);

            const createdExam = await upsertExam({
              name: examData.name,
              subjectId: subject.id,
              classId: cls.id,
              sectionId: tcs.sectionId,
              examDate,
              maxMarks: examData.maxMarks ? Number(examData.maxMarks) : 100,
              documentId,
            });

            if (!createdExam) continue;

            // Notify teacher
            if (tcs.teacher?.user?.id) {
              await notifyUser(
                tcs.teacher.user.id,
                'Exam Scheduled',
                `New exam scheduled: "${examData.name}" (${subject.name}) for ${cls.name} - ${tcs.section.name} on ${examDate.toLocaleDateString('en-IN')}`,
                'EXAM_SCHEDULED'
              );
            }
          }
        }

        // Notify parents of students in affected sections
        const affectedSectionIds = Array.from(processedSectionIds);
        const students = await prisma.students.findMany({
          where: { classId: cls.id, sectionId: { in: affectedSectionIds } },
          include: { parent: { include: { user: true } } }
        });

        for (const student of students) {
          if (student.parent?.user?.id) {
            await notifyUser(
              student.parent.user.id,
              'Exam Scheduled for Your Child',
              `${student.name}'s exam has been scheduled: "${examData.name}" (${subject.name}) on ${examDate.toLocaleDateString('en-IN')}`,
              'EXAM_SCHEDULED'
            );
          }
        }
      }
    } catch (err) {
      console.error('[ExamExtractor] Error processing exam:', examData, err);
    }
  }

  console.log('[ExamExtractor] Exam extraction complete.');
}

async function upsertExam(data: {
  name: string;
  subjectId: string;
  classId: string;
  sectionId: string;
  examDate: Date;
  maxMarks: number;
  documentId?: string;
}): Promise<any> {
  try {
    // Check for existing exam with same identifying fields
    const existing = await prisma.exams.findFirst({
      where: {
        name: data.name,
        subjectId: data.subjectId,
        classId: data.classId,
        sectionId: data.sectionId,
        examDate: data.examDate,
      }
    });
    if (existing) {
      console.log(`[ExamExtractor] Exam already exists, skipping: ${data.name}`);
      return null; // null = already existed, no notification needed
    }
    return await prisma.exams.create({ data });
  } catch (err) {
    console.error('[ExamExtractor] Failed to create exam:', err);
    return null;
  }
}

async function notifyUser(userId: string, title: string, message: string, type: string): Promise<void> {
  try {
    const { notificationService } = await import('../../services/notification-service');
    await notificationService.dispatch({ userId, title, message, type });
  } catch (err) {
    console.error('[ExamExtractor] Failed to send notification:', err);
  }
}
