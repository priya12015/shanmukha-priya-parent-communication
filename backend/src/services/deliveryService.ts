/**
 * Notification Delivery Tracking Service
 *
 * Responsibilities:
 *  1. Create a PORTAL delivery record every time a notification is saved.
 *  2. Create SMS / EMAIL / PUSH delivery records and update their status
 *     as each provider succeeds or fails.
 *  3. Mark PORTAL delivery as READ when the user reads the notification.
 *  4. Expose retry helpers for the cron/queue to re-attempt failed deliveries.
 *
 * All methods are fire-safe — they never throw. Errors are logged and
 * the caller continues normally, so a delivery tracking failure never
 * breaks the main notification flow.
 */

import { prisma } from '@/database';
import type { DeliveryChannel, DeliveryStatus } from '@prisma/client';

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────

export interface DeliveryRecord {
  id: string;
  notificationId: string;
  channel: DeliveryChannel;
  status: DeliveryStatus;
  sentAt: Date | null;
  deliveredAt: Date | null;
  readAt: Date | null;
  errorMessage: string | null;
  retryCount: number;
  createdAt: Date;
  updatedAt: Date;
}

// ─────────────────────────────────────────────────────────────
// Preference Guards
// ─────────────────────────────────────────────────────────────

/**
 * Checks if a specific notification should be sent via the specified channel
 * based on the user's preferences. If false, it also marks the delivery as SKIPPED.
 */
export async function shouldSendViaChannel(
  notificationId: string,
  channel: 'SMS' | 'EMAIL'
): Promise<boolean> {
  try {
    const notification = await prisma.notifications.findUnique({
      where: { id: notificationId },
      include: { user: { include: { notificationPreferences: true } } }
    });

    if (!notification) return false;

    // EMERGENCY is a special case — it bypasses all preferences
    if (notification.type === 'EMERGENCY') return true;

    const prefs = notification.user.notificationPreferences;
    
    // If no preferences row exists, default is true for everything
    if (!prefs) return true;

    // 1. Check global channel toggle
    if (channel === 'SMS' && !prefs.smsEnabled) {
      await markSkipped(notificationId, channel, 'User disabled SMS notifications');
      return false;
    }
    if (channel === 'EMAIL' && !prefs.emailEnabled) {
      await markSkipped(notificationId, channel, 'User disabled Email notifications');
      return false;
    }

    // 2. Check specific topic toggles
    let topicAllowed = true;
    let skipReason = '';

    switch (notification.type) {
      case 'DAILY_SUMMARY':
        topicAllowed = prefs.dailySummary;
        skipReason = 'User disabled Daily Summary';
        break;
      case 'WEEKLY_REPORT':
        topicAllowed = prefs.weeklyReport;
        skipReason = 'User disabled Weekly Report';
        break;
      case 'ATTENDANCE':
        topicAllowed = prefs.attendanceAlerts;
        skipReason = 'User disabled Attendance Alerts';
        break;
      case 'FEE':
        topicAllowed = prefs.feeReminders;
        skipReason = 'User disabled Fee Reminders';
        break;
      case 'ACHIEVEMENT':
        topicAllowed = prefs.achievements;
        skipReason = 'User disabled Achievements';
        break;
    }

    if (!topicAllowed) {
      await markSkipped(notificationId, channel, skipReason);
      return false;
    }

    return true;
  } catch (err) {
    console.error('[DeliveryService] shouldSendViaChannel failed:', err);
    return true; // Fail open — send anyway if we can't check
  }
}

// ─────────────────────────────────────────────────────────────
// Core Helpers
// ─────────────────────────────────────────────────────────────

/**
 * Called immediately after a notification row is inserted.
 * Creates a PORTAL delivery record (PENDING → auto-marks SENT because
 * portal delivery is synchronous with DB write) and placeholder rows
 * for SMS, EMAIL, and PUSH channels set to PENDING.
 *
 * @param notificationId  The newly created notification's ID
 * @param channels        Which external channels to pre-create (default: all)
 */
export async function initDeliveryRecords(
  notificationId: string,
  channels: DeliveryChannel[] = ['PORTAL', 'SMS', 'EMAIL', 'PUSH']
): Promise<void> {
  try {
    const now = new Date();

    await prisma.notification_deliveries.createMany({
      data: channels.map((channel) => ({
        notificationId,
        channel,
        // PORTAL is delivered the moment we write to DB
        status: channel === 'PORTAL' ? 'SENT' : 'PENDING',
        sentAt: channel === 'PORTAL' ? now : null,
        deliveredAt: channel === 'PORTAL' ? now : null,
      })),
      skipDuplicates: true, // safe to call multiple times
    });
  } catch (err) {
    console.error('[DeliveryService] initDeliveryRecords failed:', err);
  }
}

/**
 * Mark a channel delivery as SENT (dispatched to provider successfully).
 */
export async function markSent(
  notificationId: string,
  channel: DeliveryChannel
): Promise<void> {
  try {
    await prisma.notification_deliveries.update({
      where: { notificationId_channel: { notificationId, channel } },
      data: { status: 'SENT', sentAt: new Date() },
    });
  } catch (err) {
    console.error(`[DeliveryService] markSent failed (${channel}):`, err);
  }
}

/**
 * Mark a channel delivery as DELIVERED (provider confirmed receipt).
 * Use this when a provider webhook confirms delivery (e.g. Twilio status callback).
 */
export async function markDelivered(
  notificationId: string,
  channel: DeliveryChannel
): Promise<void> {
  try {
    await prisma.notification_deliveries.update({
      where: { notificationId_channel: { notificationId, channel } },
      data: { status: 'DELIVERED', deliveredAt: new Date() },
    });
  } catch (err) {
    console.error(`[DeliveryService] markDelivered failed (${channel}):`, err);
  }
}

/**
 * Mark a channel delivery as FAILED and record the error.
 * Automatically increments retryCount.
 */
export async function markFailed(
  notificationId: string,
  channel: DeliveryChannel,
  errorMessage: string
): Promise<void> {
  try {
    await prisma.notification_deliveries.update({
      where: { notificationId_channel: { notificationId, channel } },
      data: {
        status: 'FAILED',
        errorMessage,
        retryCount: { increment: 1 },
      },
    });
  } catch (err) {
    console.error(`[DeliveryService] markFailed failed (${channel}):`, err);
  }
}

/**
 * Mark a channel delivery as SKIPPED.
 * Use when: no phone number, user opted out, etc.
 */
export async function markSkipped(
  notificationId: string,
  channel: DeliveryChannel,
  reason: string
): Promise<void> {
  try {
    await prisma.notification_deliveries.update({
      where: { notificationId_channel: { notificationId, channel } },
      data: { status: 'SKIPPED', errorMessage: reason },
    });
  } catch (err) {
    console.error(`[DeliveryService] markSkipped failed (${channel}):`, err);
  }
}

/**
 * Mark the PORTAL channel as READ.
 * Call this when the user reads the notification in the portal.
 */
export async function markPortalRead(notificationId: string): Promise<void> {
  try {
    await prisma.notification_deliveries.update({
      where: { notificationId_channel: { notificationId, channel: 'PORTAL' } },
      data: { status: 'READ', readAt: new Date() },
    });
  } catch (err) {
    console.error('[DeliveryService] markPortalRead failed:', err);
  }
}

// ─────────────────────────────────────────────────────────────
// Query Helpers
// ─────────────────────────────────────────────────────────────

/**
 * Get all delivery records for a single notification (all channels).
 */
export async function getDeliveryStatus(
  notificationId: string
): Promise<DeliveryRecord[]> {
  try {
    return await prisma.notification_deliveries.findMany({
      where: { notificationId },
      orderBy: { channel: 'asc' },
    });
  } catch (err) {
    console.error('[DeliveryService] getDeliveryStatus failed:', err);
    return [];
  }
}

/**
 * Get all FAILED delivery records across all notifications.
 * Used by a retry cron job.
 *
 * @param maxRetries  Skip records that have already been retried this many times
 */
export async function getFailedDeliveries(
  maxRetries = 3,
  channel?: DeliveryChannel
): Promise<DeliveryRecord[]> {
  try {
    return await prisma.notification_deliveries.findMany({
      where: {
        status: 'FAILED',
        retryCount: { lt: maxRetries },
        ...(channel ? { channel } : {}),
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
  } catch (err) {
    console.error('[DeliveryService] getFailedDeliveries failed:', err);
    return [];
  }
}

/**
 * Get delivery summary stats for management dashboard.
 * Returns counts grouped by channel and status.
 */
export async function getDeliverySummary(): Promise<{
  channel: string;
  status: string;
  count: number;
}[]> {
  try {
    const rows = await prisma.notification_deliveries.groupBy({
      by: ['channel', 'status'],
      _count: { id: true },
      orderBy: [{ channel: 'asc' }, { status: 'asc' }],
    });

    return rows.map((r) => ({
      channel: r.channel,
      status: r.status,
      count: r._count.id,
    }));
  } catch (err) {
    console.error('[DeliveryService] getDeliverySummary failed:', err);
    return [];
  }
}

/**
 * Reset a FAILED delivery back to PENDING so it can be retried.
 * Used by the admin "Retry" action.
 */
export async function resetForRetry(
  notificationId: string,
  channel: DeliveryChannel
): Promise<void> {
  try {
    await prisma.notification_deliveries.update({
      where: { notificationId_channel: { notificationId, channel } },
      data: { status: 'PENDING', errorMessage: null },
    });
  } catch (err) {
    console.error('[DeliveryService] resetForRetry failed:', err);
  }
}
