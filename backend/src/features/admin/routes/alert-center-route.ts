/**
 * Alert Center Routes — Management Portal
 *
 * GET  /api/management/alerts          — paginated alert list with filters
 * PUT  /api/management/alerts/:id      — update alert status (resolve, escalate, assign)
 * GET  /api/management/alerts/stats    — summary counts by status and type
 * GET  /api/admin/audit-logs           — paginated audit log viewer
 */

import { Router, type Request, type Response } from 'express';
import { prisma } from '../../../database';
import { requireAuth } from '../../../middleware/auth-middleware';

const router = Router();
router.use(requireAuth);

// Admin-only guard
function requireAdmin(req: Request, res: Response, next: Function) {
  const role = (req as any).user?.role;
  if (role !== 'ADMIN') {
    return res.status(403).json({ success: false, error: 'Admin access required' });
  }
  next();
}

// ─────────────────────────────────────────────────────────────
// GET /api/management/alerts
// Query params: status, type, priority, page, limit
// ─────────────────────────────────────────────────────────────

router.get('/', requireAdmin, async (req: Request, res: Response) => {
  try {
    const {
      status,
      type,
      priority,
      page = '1',
      limit = '20',
    } = req.query as Record<string, string>;

    const where: any = {};
    if (status)   where.alertStatus = status;
    if (type)     where.type = type;
    if (priority) where.priority = priority;

    const pageNum  = Math.max(1, parseInt(page));
    const pageSize = Math.min(100, parseInt(limit));
    const skip = (pageNum - 1) * pageSize;

    const [total, alerts] = await Promise.all([
      prisma.notifications.count({ where }),
      prisma.notifications.findMany({
        where,
        orderBy: [
          { priority: 'desc' },
          { createdAt: 'desc' },
        ],
        skip,
        take: pageSize,
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
          deliveries: { select: { channel: true, status: true, sentAt: true, errorMessage: true } },
        },
      }),
    ]);

    return res.json({
      success: true,
      data: {
        alerts,
        pagination: {
          total,
          page: pageNum,
          limit: pageSize,
          pages: Math.ceil(total / pageSize),
        },
      },
    });
  } catch (err) {
    console.error('[AlertCenter] GET failed:', err);
    return res.status(500).json({ success: false, error: 'Failed to load alerts' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/management/alerts/stats
// ─────────────────────────────────────────────────────────────

router.get('/stats', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const [byStatus, byType, byPriority, recentFailed] = await Promise.all([
      // Group by alertStatus
      prisma.notifications.groupBy({
        by: ['alertStatus'],
        _count: { id: true },
      }),
      // Group by type
      prisma.notifications.groupBy({
        by: ['type'],
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 8,
      }),
      // Group by priority
      prisma.notifications.groupBy({
        by: ['priority'],
        _count: { id: true },
      }),
      // Failed deliveries in last 24h
      prisma.notification_deliveries.count({
        where: {
          status: 'FAILED',
          updatedAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      }),
    ]);

    return res.json({
      success: true,
      data: {
        byStatus: byStatus.map(r => ({ status: r.alertStatus, count: r._count.id })),
        byType:   byType.map(r => ({ type: r.type, count: r._count.id })),
        byPriority: byPriority.map(r => ({ priority: r.priority, count: r._count.id })),
        recentFailedDeliveries: recentFailed,
      },
    });
  } catch (err) {
    console.error('[AlertCenter] STATS failed:', err);
    return res.status(500).json({ success: false, error: 'Failed to load stats' });
  }
});

// ─────────────────────────────────────────────────────────────
// PUT /api/management/alerts/:id
// Body: { alertStatus, assignedTo? }
// ─────────────────────────────────────────────────────────────

router.put('/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { alertStatus, assignedTo } = req.body;

    const VALID_STATUSES = ['OPEN', 'RESOLVED', 'ESCALATED', 'ASSIGNED'];
    if (alertStatus && !VALID_STATUSES.includes(alertStatus)) {
      return res.status(400).json({ success: false, error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` });
    }

    const updated = await prisma.notifications.update({
      where: { id },
      data: {
        ...(alertStatus ? { alertStatus } : {}),
        ...(assignedTo  ? { assignedTo }  : {}),
      },
    });

    return res.json({ success: true, data: updated });
  } catch (err) {
    console.error('[AlertCenter] PUT failed:', err);
    return res.status(500).json({ success: false, error: 'Failed to update alert' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/management/audit-logs
// Query: userId, entity, action, page, limit
// ─────────────────────────────────────────────────────────────

router.get('/audit-logs', requireAdmin, async (req: Request, res: Response) => {
  try {
    const {
      userId,
      entity,
      action,
      page  = '1',
      limit = '50',
    } = req.query as Record<string, string>;

    const where: any = {};
    if (userId) where.userId = userId;
    if (entity) where.entity = entity;
    if (action) where.action = action;

    const pageNum  = Math.max(1, parseInt(page));
    const pageSize = Math.min(200, parseInt(limit));
    const skip = (pageNum - 1) * pageSize;

    const [total, logs] = await Promise.all([
      prisma.audit_logs.count({ where }),
      prisma.audit_logs.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        skip,
        take: pageSize,
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
    ]);

    return res.json({
      success: true,
      data: {
        logs,
        pagination: {
          total,
          page: pageNum,
          limit: pageSize,
          pages: Math.ceil(total / pageSize),
        },
      },
    });
  } catch (err) {
    console.error('[AuditLogs] GET failed:', err);
    return res.status(500).json({ success: false, error: 'Failed to load audit logs' });
  }
});

export default router;
