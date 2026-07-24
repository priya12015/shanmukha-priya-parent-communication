/**
 * Step 3 — Document Upload Route
 * POST /ai/documents/upload
 * Admin-only. Accepts PDF, saves document record, triggers RAG processing.
 */

import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import { prisma } from '@/database';
import { processDocument } from './documentProcessor';
import { requireAuth, requireRole } from '../../middleware/auth-middleware';
import { Role } from '@prisma/client';
import { adminService } from '../../features/admin/services/admin-service';
import { clearFeeCache } from '../../features/admin/services/fee-rag-service';

const router = Router();

// Memory storage — we only need the buffer for text extraction
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB max
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are supported'));
    }
  },
});

/**
 * POST /ai/documents/upload
 * Body (multipart/form-data):
 *   - file       : PDF file (required)
 *   - title      : Document title (required)
 *   - category   : DocumentCategory enum value (optional, default: GENERAL)
 *   - description: Short description (optional)
 */
router.post('/upload', requireAuth, requireRole([Role.ADMIN]), upload.single('file'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF file uploaded' });
    }

    const { title, category = 'GENERAL', description } = req.body as {
      title: string;
      category?: string;
      description?: string;
    };

    if (!title?.trim()) {
      return res.status(400).json({ error: 'Document title is required' });
    }

    // Get uploader userId from session (injected by auth middleware)
    const userId = (req as unknown as { user?: { id: string } }).user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Save document record
    const document = await prisma.documents.create({
      data: {
        title: title.trim(),
        category: category as 'POLICY' | 'CALENDAR' | 'HOLIDAY' | 'CIRCULAR' | 'PTM' | 'GENERAL',
        description: description?.trim(),
        fileUrl: `memory:${req.file.originalname}`, // Phase 2: replace with S3 URL
        uploadedBy: userId,
      },
    });

    // Process in background — don't await so the response is fast
    processDocument(document.id, req.file.buffer)
      .then(({ chunksCreated }) => {
        console.log(`[RAG] Document "${document.title}" processed: ${chunksCreated} chunks`);
        
        // Always trigger global fee recalculation to ensure everything stays in sync
        clearFeeCache();
        adminService.recalculateAllStudentFees().catch(err => {
           console.error('[RAG] Failed to run background fee recalculation:', err);
        });
      })
      .catch((err: unknown) => {
        console.error(`[RAG] Failed to process document "${document.title}":`, err);
      });

    return res.status(201).json({
      documentId: document.id,
      title: document.title,
      category: document.category,
      status: 'processing',
      message: 'Document uploaded successfully. Text extraction and embedding is running in the background.',
    });
  } catch (err) {
    console.error('[RAG] Upload error:', err);
    return res.status(500).json({ error: 'Failed to upload document' });
  }
});

/**
 * GET /ai/documents
 * Returns list of all uploaded documents with chunk counts.
 */
router.get('/', requireAuth, requireRole([Role.ADMIN]), async (_req: Request, res: Response) => {
  try {
    const documents = await prisma.documents.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { chunks: true } },
        uploader: { select: { name: true } },
      },
    });

    return res.json(
      documents.map((d) => ({
        id: d.id,
        title: d.title,
        category: d.category,
        description: d.description,
        uploadedBy: d.uploader.name,
        chunksIndexed: d._count.chunks,
        createdAt: d.createdAt,
      })),
    );
  } catch (err) {
    console.error('[RAG] List error:', err);
    return res.status(500).json({ error: 'Failed to list documents' });
  }
});

export default router;
