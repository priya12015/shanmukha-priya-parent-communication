/**
 * Notification Preferences Routes
 * GET  /api/preferences        — get current user's preferences (creates defaults if none)
 * PUT  /api/preferences        — update preferences
 *
 * Emergency SMS is always enabled and cannot be changed.
 */

import { Router, type Request, type Response } from 'express';
import { prisma } from '../../../database';
import { requireAuth } from '../../../middleware/auth-middleware';

const router = Router();

router.use(requireAuth);

/** GET /api/preferences — returns the preferences for the logged-in user */
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;

    // Upsert defaults so every user always has a row
    const prefs = await prisma.notification_preferences.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });

    return res.json({
      success: true,
      data: {
        ...prefs,
        emergencySms: true, // always true — informational only
      },
    });
  } catch (err) {
    console.error('[Preferences] GET failed:', err);
    return res.status(500).json({ success: false, error: 'Failed to load preferences' });
  }
});

/** PUT /api/preferences — update preferences for the logged-in user */
router.put('/', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const {
      smsEnabled,
      emailEnabled,
      pushEnabled,
      dailySummary,
      weeklyReport,
      achievements,
      attendanceAlerts,
      feeReminders,
    } = req.body;

    // Validate — only accept known boolean fields
    const updates: Record<string, boolean> = {};
    const allowed = ['smsEnabled', 'emailEnabled', 'pushEnabled', 'dailySummary', 'weeklyReport', 'achievements', 'attendanceAlerts', 'feeReminders'];
    for (const key of allowed) {
      const val = req.body[key];
      if (typeof val === 'boolean') updates[key] = val;
    }

    const prefs = await prisma.notification_preferences.upsert({
      where: { userId },
      update: updates,
      create: { userId, ...updates },
    });

    return res.json({
      success: true,
      data: { ...prefs, emergencySms: true },
      message: 'Preferences saved',
    });
  } catch (err) {
    console.error('[Preferences] PUT failed:', err);
    return res.status(500).json({ success: false, error: 'Failed to save preferences' });
  }
});

export default router;
