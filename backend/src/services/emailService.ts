/**
 * Email Service — Nodemailer + Gmail SMTP
 *
 * Sends professional HTML emails using pre-built templates.
 * Integrates with deliveryService to track per-notification delivery status.
 *
 * Env required:
 *   SMTP_USER   (Gmail address, e.g. csahithi1225@gmail.com)
 *   SMTP_PASS   (Gmail App Password, 16 chars with spaces)
 */

// Nodemailer has been removed in favor of Brevo HTTP API

import { markSent, markFailed, markSkipped, shouldSendViaChannel } from './deliveryService';
import type { DeliveryChannel } from '@prisma/client';
import {
  buildDailySummaryEmail,
  buildWeeklyReportEmail,
  buildAttendanceWarningEmail,
  buildPTMReminderEmail,
  buildAchievementEmail,
  buildFeeReminderEmail,
} from './emailTemplates';

// ─────────────────────────────────────────────────────────────
// Core send function
// ─────────────────────────────────────────────────────────────

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  notificationId?: string;
  channel?: DeliveryChannel;
}

/**
 * Send a single HTML email.
 * Returns true on success, false on failure.
 */
export async function sendEmail(opts: EmailOptions): Promise<boolean> {
  const { to, subject, html, notificationId, channel = 'EMAIL' } = opts;

  try {
    if (!to) {
      console.warn('[EmailService] No recipient address — skipping email');
      if (notificationId) await markSkipped(notificationId, channel, 'No email address on record');
      return false;
    }

    if (notificationId && !(await shouldSendViaChannel(notificationId, 'EMAIL'))) {
      return false;
    }

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
            "accept": "application/json",
            "api-key": process.env.EMAIL_PASS || "",
            "content-type": "application/json"
        },
        body: JSON.stringify({
            sender: {
                name: "EduConnect School Portal",
                email: process.env.ADMIN_EMAIL
            },
            to: [{ email: to }],
            subject: subject,
            htmlContent: html
        })
    });

    if (!response.ok) {
        const errorData = await response.text();
        throw new Error(`HTTP ${response.status} ${errorData}`);
    }

    console.log(`[EmailService] Sent "${subject}" to ${to}`);
    if (notificationId) await markSent(notificationId, channel);
    return true;
  } catch (err: any) {
    const errorMsg = err?.message ?? String(err);
    console.error(`[EmailService] Failed to send to ${to}:`, errorMsg);
    if (notificationId) await markFailed(notificationId, channel, errorMsg);
    return false;
  }
}

// ─────────────────────────────────────────────────────────────
// Typed email senders (use templates)
// ─────────────────────────────────────────────────────────────

export async function sendDailySummaryEmail(
  to: string,
  parentName: string,
  studentName: string,
  summaryText: string,
  date: string,
  notificationId?: string
): Promise<void> {
  await sendEmail({
    to,
    subject: `📋 Daily Summary for ${studentName} – ${date}`,
    html: buildDailySummaryEmail({ parentName, studentName, summaryText, date }),
    notificationId,
  });
}

export async function sendWeeklyReportEmail(
  to: string,
  parentName: string,
  studentName: string,
  report: {
    attendanceTrend: string;
    academicTrend: string;
    teacherFeedback: string;
    assignmentCompletion: string;
    recommendations: string;
    weekLabel: string;
  },
  notificationId?: string
): Promise<void> {
  await sendEmail({
    to,
    subject: `📊 Weekly Progress Report – ${studentName} (${report.weekLabel})`,
    html: buildWeeklyReportEmail({ parentName, studentName, ...report }),
    notificationId,
  });
}

export async function sendAttendanceWarningEmail(
  to: string,
  parentName: string,
  studentName: string,
  attendancePercent: number,
  absentDays: number,
  notificationId?: string
): Promise<void> {
  await sendEmail({
    to,
    subject: `⚠️ Attendance Warning – ${studentName}`,
    html: buildAttendanceWarningEmail({ parentName, studentName, attendancePercent, absentDays }),
    notificationId,
  });
}

export async function sendPTMReminderEmail(
  to: string,
  parentName: string,
  studentName: string,
  teacherName: string,
  dateStr: string,
  timeStr: string,
  notificationId?: string
): Promise<void> {
  await sendEmail({
    to,
    subject: `📅 PTM Confirmed – ${studentName} with ${teacherName}`,
    html: buildPTMReminderEmail({ parentName, studentName, teacherName, dateStr, timeStr }),
    notificationId,
  });
}

export async function sendAchievementEmail(
  to: string,
  parentName: string,
  studentName: string,
  achievementTitle: string,
  achievementDetail: string,
  notificationId?: string
): Promise<void> {
  await sendEmail({
    to,
    subject: `🏆 ${studentName} earned a new Achievement!`,
    html: buildAchievementEmail({ parentName, studentName, achievementTitle, achievementDetail }),
    notificationId,
  });
}

export async function sendFeeReminderEmail(
  to: string,
  parentName: string,
  studentName: string,
  pendingAmount: number,
  dueDate: string,
  notificationId?: string
): Promise<void> {
  await sendEmail({
    to,
    subject: `🔔 Fee Reminder – ₹${pendingAmount.toLocaleString('en-IN')} due for ${studentName}`,
    html: buildFeeReminderEmail({ parentName, studentName, pendingAmount, dueDate }),
    notificationId,
  });
}

export async function sendAnnouncementEmail(
  to: string,
  userName: string,
  title: string,
  content: string,
  notificationId?: string
): Promise<void> {
  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #eaeaea; border-radius: 8px; padding: 20px;">
      <h2 style="color: #2563eb;">New School Announcement</h2>
      <p>Dear ${userName},</p>
      <div style="background-color: #f8fafc; padding: 15px; border-left: 4px solid #3b82f6; margin: 20px 0;">
        <h3 style="margin-top: 0; color: #1e293b;">${title}</h3>
        <p style="white-space: pre-wrap; color: #334155; margin-bottom: 0;">${content}</p>
      </div>
      <p>Please log in to your EduConnect portal for more details.</p>
    </div>
  `;
  await sendEmail({
    to,
    subject: `📢 School Announcement: ${title}`,
    html,
    notificationId,
  });
}

