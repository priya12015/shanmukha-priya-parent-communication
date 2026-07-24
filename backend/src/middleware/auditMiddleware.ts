/**
 * Audit Logging Middleware
 *
 * Automatically records who did what to which entity on every
 * mutating HTTP request (POST, PUT, PATCH, DELETE).
 *
 * The `audit_logs` table already exists in the schema:
 *   id, userId, action, entity, entityId, timestamp
 *
 * Usage: mount AFTER auth middleware so req.user is available.
 *
 *   app.use('/api', auditMiddleware);   // or mount per-router
 *
 * The middleware is fire-safe — it never blocks the response
 * even if the DB write fails.
 */

import type { Request, Response, NextFunction } from 'express';
import { prisma } from '../database';

// ─────────────────────────────────────────────────────────────
// Config — which routes to audit
// ─────────────────────────────────────────────────────────────

/** Only audit these HTTP methods */
const AUDITED_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Maps URL path segment → entity name stored in audit_logs.
 * First matching segment wins.
 * Extend as new features are added.
 */
const ENTITY_MAP: Record<string, string> = {
  marks:        'MARKS',
  attendance:   'ATTENDANCE',
  remarks:      'TEACHER_REMARK',
  assignments:  'ASSIGNMENT',
  'ai-reports': 'AI_REPORT',
  documents:    'DOCUMENT',
  students:     'STUDENT',
  teachers:     'TEACHER',
  parents:      'PARENT',
  fees:         'FEE',
  exams:        'EXAM',
  results:      'EXAM_RESULT',
  notifications:'NOTIFICATION',
  ptm:          'PTM',
  complaints:   'COMPLAINT',
  announcements:'ANNOUNCEMENT',
};

/** Routes to skip (health checks, auth, static assets) */
const SKIP_PATTERNS = [
  /^\/api\/auth/,
  /^\/api\/health/,
  /^\/api\/ai\/chat/,        // high-frequency chatbot, not worth logging
  /\.(js|css|png|ico)$/,
];

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

function resolveEntity(path: string): string {
  const segments = path.split('/').filter(Boolean);
  for (const seg of segments) {
    const entity = ENTITY_MAP[seg.toLowerCase()];
    if (entity) return entity;
  }
  return 'UNKNOWN';
}

function resolveEntityId(path: string): string {
  // Typical patterns: /api/students/:id  or  /api/marks/:id/approve
  const segments = path.split('/').filter(Boolean);
  // Find the first segment after a known entity key
  for (let i = 0; i < segments.length - 1; i++) {
    if (ENTITY_MAP[segments[i].toLowerCase()]) {
      const next = segments[i + 1];
      // Treat it as an ID only if it doesn't look like a sub-resource keyword
      if (next && !ENTITY_MAP[next.toLowerCase()] && !/^(create|list|search|bulk|export)$/.test(next)) {
        return next;
      }
    }
  }
  return 'BULK';
}

function resolveAction(method: string, path: string): string {
  const m = method.toUpperCase();
  if (m === 'POST')   return 'CREATE';
  if (m === 'DELETE') return 'DELETE';
  // PUT / PATCH — try to detect sub-action from path
  const last = path.split('/').filter(Boolean).pop()?.toUpperCase() ?? '';
  if (['READ', 'READ-ALL', 'APPROVE', 'REJECT', 'ACCEPT', 'RESOLVE', 'ESCALATE'].includes(last)) {
    return last.replace('-', '_');
  }
  return 'UPDATE';
}

// ─────────────────────────────────────────────────────────────
// Middleware
// ─────────────────────────────────────────────────────────────

export function auditMiddleware(req: Request, res: Response, next: NextFunction): void {
  // Skip non-mutating methods
  if (!AUDITED_METHODS.has(req.method)) {
    next();
    return;
  }

  // Skip excluded patterns
  const path = req.path;
  if (SKIP_PATTERNS.some((p) => p.test(path))) {
    next();
    return;
  }

  // Capture userId from Better Auth session (attached by auth middleware)
  const userId: string | undefined = (req as any).user?.id;
  if (!userId) {
    next();
    return;
  }

  const action   = resolveAction(req.method, path);
  const entity   = resolveEntity(path);
  const entityId = resolveEntityId(path);

  // Write audit log AFTER response finishes (fire-and-forget)
  res.on('finish', () => {
    // Only log successful mutating responses (2xx)
    if (res.statusCode < 200 || res.statusCode >= 300) return;

    prisma.audit_logs
      .create({ data: { userId, action, entity, entityId } })
      .catch((err) => console.error('[AuditMiddleware] Failed to write audit log:', err));
  });

  next();
}

// ─────────────────────────────────────────────────────────────
// Manual audit logger (for use inside service functions)
// ─────────────────────────────────────────────────────────────

/**
 * Directly write an audit log entry from a service/cron job.
 *
 * @example
 * await writeAuditLog(teacherId, 'GENERATE', 'AI_REMARK', studentId);
 */
export async function writeAuditLog(
  userId: string,
  action: string,
  entity: string,
  entityId: string
): Promise<void> {
  try {
    await prisma.audit_logs.create({ data: { userId, action, entity, entityId } });
  } catch (err) {
    console.error('[AuditMiddleware] writeAuditLog failed:', err);
  }
}
