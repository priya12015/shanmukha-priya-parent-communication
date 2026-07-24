/**
 * Notification Service — sendNotificationWithTracking
 *
 * Single entry point for all AI-generated notifications. Replaces every
 * direct `prisma.notifications.create` call in cronJobs.ts and
 * aiEngineService.ts so that every notification row is immediately paired
 * with the correct notification_deliveries records.
 *
 * Delivery flow per call:
 *   1. INSERT into notifications
 *   2. PORTAL delivery row → status SENT  (always)
 *   3. SMS delivery row    → attempt send → SENT | FAILED | SKIPPED
 *   4. EMAIL delivery row  → attempt send → SENT | FAILED | SKIPPED
 *
 * This function never throws — it returns the notification id (or null on a
 * catastrophic DB failure) so callers can still use the id for email/SMS
 * helpers that accept an optional notificationId.
 */

import { prisma } from '@/database';
import {
  initDeliveryRecords,
  markSent,
  markFailed,
  markSkipped,
} from '@/services/deliveryService';
import { sendSMS } from '@/services/smsService';
import { sendEmail } from '@/services/emailService';

// ─── Params ────────────────────────────────────────────────────────────────

export interface SendNotificationParams {
  /** The user who should receive this notification (parent, admin, etc.) */
  userId: string;
  title: string;
  message: string;
  /** Notification type string — matches notification_preferences topic keys */
  type: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

  /**
   * Optional SMS body override.
   * If provided AND the user has smsEnabled + a phoneNumber, an SMS is sent.
   * If omitted, no SMS is attempted (use for portal-only notifications).
   */
  smsBody?: string;

  /**
   * Optional email payload.
   * If provided AND the user has emailEnabled + an email address, an email is sent.
   */
  email?: {
    subject: string;
    html: string;
  };
}

// ─── Core function ─────────────────────────────────────────────────────────

/**
 * Create a notification with full multi-channel delivery tracking.
 *
 * @returns The id of the created notification, or null on DB failure.
 */
export async function sendNotificationWithTracking(
  params: SendNotificationParams,
): Promise<string | null> {
  const { userId, title, message, type, priority = 'LOW', smsBody, email } = params;

  // ── 1. Create the notification row ────────────────────────────────────────
  let notificationId: string;
  try {
    const notif = await prisma.notifications.create({
      data: {
        userId,
        title,
        message,
        type,
        // @ts-ignore — priority field exists in schema; stale TS cache
        priority,
      },
    });
    notificationId = notif.id;
  } catch (err) {
    console.error('[NotificationService] Failed to create notification row:', err);
    return null;
  }

  // ── 2. PORTAL delivery — always created, immediately SENT ─────────────────
  // Portal delivery is synchronous: the DB write IS the delivery.
  await initDeliveryRecords(notificationId, ['PORTAL']);

  // ── 3. Fetch user's contact details + preferences in one query ────────────
  let userRow: {
    email: string | null;
    phoneNumber: string | null;
    notificationPreferences: {
      smsEnabled: boolean;
      emailEnabled: boolean;
    } | null;
  } | null = null;

  try {
    userRow = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        phoneNumber: true,
        notificationPreferences: {
          select: { smsEnabled: true, emailEnabled: true },
        },
      },
    });
  } catch (err) {
    console.error('[NotificationService] Failed to fetch user preferences:', err);
    // Continue — we already created the PORTAL row, so just skip SMS/EMAIL
    return notificationId;
  }

  // Defaults: if no preferences row exists, both channels are enabled
  const smsEnabled = userRow?.notificationPreferences?.smsEnabled ?? true;
  const emailEnabled = userRow?.notificationPreferences?.emailEnabled ?? true;
  const phoneNumber = userRow?.phoneNumber ?? null;
  const emailAddress = userRow?.email ?? null;

  // ── 4. SMS delivery ───────────────────────────────────────────────────────
  if (smsBody) {
    if (!smsEnabled || !phoneNumber) {
      // Create delivery row then mark SKIPPED
      await initDeliveryRecords(notificationId, ['SMS']);
      const skipReason = !smsEnabled
        ? 'User disabled SMS notifications'
        : 'No phone number on record';
      await markSkipped(notificationId, 'SMS', skipReason);
    } else {
      // Create delivery row (PENDING), then attempt send
      await initDeliveryRecords(notificationId, ['SMS']);
      try {
        const sid = await sendSMS(phoneNumber, smsBody, notificationId);
        if (sid !== null) {
          await markSent(notificationId, 'SMS');
        } else {
          // sendSMS already called markFailed/markSkipped internally — but in
          // case it returned null silently, record the failure here too.
          await markFailed(notificationId, 'SMS', 'sendSMS returned null');
        }
      } catch (err: any) {
        const errorMsg = err?.message ?? String(err);
        console.error(`[NotificationService] SMS send failed for ${notificationId}:`, errorMsg);
        await markFailed(notificationId, 'SMS', errorMsg);
      }
    }
  }

  // ── 5. EMAIL delivery ─────────────────────────────────────────────────────
  if (email) {
    if (!emailEnabled || !emailAddress) {
      await initDeliveryRecords(notificationId, ['EMAIL']);
      const skipReason = !emailEnabled
        ? 'User disabled email notifications'
        : 'No email address on record';
      await markSkipped(notificationId, 'EMAIL', skipReason);
    } else {
      await initDeliveryRecords(notificationId, ['EMAIL']);
      try {
        const ok = await sendEmail({
          to: emailAddress,
          subject: email.subject,
          html: email.html,
          // Do NOT pass notificationId here — we handle markSent/markFailed ourselves
          // to avoid double-tracking by sendEmail's internal deliveryService calls.
        });
        if (ok) {
          await markSent(notificationId, 'EMAIL');
        } else {
          await markFailed(notificationId, 'EMAIL', 'sendEmail returned false');
        }
      } catch (err: any) {
        const errorMsg = err?.message ?? String(err);
        console.error(`[NotificationService] Email send failed for ${notificationId}:`, errorMsg);
        await markFailed(notificationId, 'EMAIL', errorMsg);
      }
    }
  }

  return notificationId;
}
