/**
 * SMS Service — Twilio Integration
 *
 * Sends SMS messages via Twilio REST API.
 * Only used for HIGH and CRITICAL priority alerts.
 * Emergency alerts (medical, bus, closure) cannot be disabled by parent preferences.
 *
 * Env required:
 *   TWILIO_ACCOUNT_SID
 *   TWILIO_API_KEY_SID   (API Key SID — used instead of auth token)
 *   TWILIO_API_SECRET    (API Key Secret)
 *   TWILIO_PHONE_NUMBER  (Twilio sender number, e.g. +13502270659)
 */

import { markSent, markFailed, markSkipped, shouldSendViaChannel } from './deliveryService';

// ─────────────────────────────────────────────────────────────
// Lazy-initialise Twilio client (avoids crashing if keys missing in dev)
// ─────────────────────────────────────────────────────────────

let _twilioClient: any = null;

function getTwilioClient() {
  if (_twilioClient) return _twilioClient;

  const accountSid  = process.env.TWILIO_ACCOUNT_SID;
  const apiKeySid   = process.env.TWILIO_API_KEY_SID;
  const apiSecret   = process.env.TWILIO_API_SECRET;
  const authToken   = process.env.TWILIO_AUTH_TOKEN;

  const twilio = require('twilio');

  if (accountSid && apiKeySid && apiSecret) {
    // Use API Key auth
    _twilioClient = twilio(apiKeySid, apiSecret, { accountSid });
  } else if (accountSid && authToken) {
    // Fallback to standard Auth Token
    _twilioClient = twilio(accountSid, authToken);
  } else {
    throw new Error('Twilio credentials missing. Set TWILIO_ACCOUNT_SID and either (TWILIO_API_KEY_SID + TWILIO_API_SECRET) or TWILIO_AUTH_TOKEN.');
  }

  return _twilioClient;
}

const FROM = process.env.TWILIO_PHONE_NUMBER ?? '';

// ─────────────────────────────────────────────────────────────
// Core send function
// ─────────────────────────────────────────────────────────────

/**
 * Send a raw SMS message to a phone number.
 * Returns the Twilio message SID if successful, null on failure.
 */
export async function sendSMS(
  to: string,
  body: string,
  notificationId?: string
): Promise<string | null> {
  try {
    if (!to) {
      console.warn('[SMSService] No phone number provided — skipping SMS');
      if (notificationId) await markSkipped(notificationId, 'SMS', 'No phone number on record');
      return null;
    }

    let formattedTo = to.trim();
    // Strip any non-digit characters except +
    formattedTo = formattedTo.replace(/[^\d+]/g, '');
    if (formattedTo.startsWith('91') && formattedTo.length === 12) {
      formattedTo = '+' + formattedTo;
    } else if (!formattedTo.startsWith('+')) {
      formattedTo = '+91' + formattedTo;
    }

    if (notificationId && !(await shouldSendViaChannel(notificationId, 'SMS'))) {
      return null;
    }

    const client = getTwilioClient();
    const message = await client.messages.create({ from: FROM, to: formattedTo, body });

    console.log(`[SMSService] Sent to ${formattedTo} — SID: ${message.sid}`);
    if (notificationId) await markSent(notificationId, 'SMS');

    return message.sid as string;
  } catch (err: any) {
    const errorMsg = err?.message ?? String(err);
    console.error(`[SMSService] Failed to send to ${to}:`, errorMsg);
    if (notificationId) await markFailed(notificationId, 'SMS', errorMsg);
    return null;
  }
}

// ─────────────────────────────────────────────────────────────
// Typed alert senders
// ─────────────────────────────────────────────────────────────

/**
 * Send a critical attendance alert SMS.
 * Triggered when attendance drops below 75% or 3+ consecutive absences.
 */
export async function sendAttendanceAlertSMS(
  phone: string,
  studentName: string,
  attendancePercent: number,
  notificationId?: string
): Promise<void> {
  const body =
    `[EduConnect ALERT] ${studentName}'s attendance has dropped to ` +
    `${attendancePercent}%. Immediate action required. ` +
    `Log in to the parent portal for details.`;

  await sendSMS(phone, body, notificationId);
}

/**
 * Send a consecutive absence alert SMS.
 */
export async function sendConsecutiveAbsenceSMS(
  phone: string,
  studentName: string,
  count: number,
  notificationId?: string
): Promise<void> {
  const body =
    `[EduConnect ALERT] ${studentName} has missed ${count} consecutive ` +
    `school days. Please contact the school immediately.`;

  await sendSMS(phone, body, notificationId);
}

/**
 * Send a fee overdue alert SMS.
 */
export async function sendFeeAlertSMS(
  phone: string,
  studentName: string,
  pendingAmount: number,
  notificationId?: string
): Promise<void> {
  const body =
    `[EduConnect] Fee Reminder: ₹${pendingAmount.toLocaleString('en-IN')} ` +
    `is outstanding for ${studentName}. Please clear dues to avoid disruption.`;

  await sendSMS(phone, body, notificationId);
}

/**
 * Send a PTM confirmation SMS.
 */
export async function sendPTMConfirmationSMS(
  phone: string,
  parentName: string,
  teacherName: string,
  studentName: string,
  dateStr: string,
  notificationId?: string
): Promise<void> {
  const body =
    `[EduConnect] PTM Confirmed: Dear ${parentName}, your meeting with ` +
    `${teacherName} for ${studentName} is scheduled on ${dateStr}. ` +
    `Log in to the portal for time details.`;

  await sendSMS(phone, body, notificationId);
}

/**
 * Send an emergency broadcast SMS.
 * This CANNOT be disabled by parent notification preferences.
 */
export async function sendEmergencySMS(
  phone: string,
  message: string,
  notificationId?: string
): Promise<void> {
  const body = `[EduConnect EMERGENCY] ${message}`;
  await sendSMS(phone, body, notificationId);
}

/**
 * Send an announcement SMS.
 * Automatically prepends +91 if the phone number doesn't have a country code.
 */
export async function sendAnnouncementSMS(
  phone: string,
  title: string,
  notificationId?: string
): Promise<void> {
  let formattedPhone = phone.trim();
  if (formattedPhone.startsWith('91') && formattedPhone.length === 12) {
    formattedPhone = '+' + formattedPhone;
  } else if (!formattedPhone.startsWith('+')) {
    formattedPhone = '+91' + formattedPhone;
  }
  const body = `[EduConnect] Notice: ${title}. Log in to the portal for details.`;
  await sendSMS(formattedPhone, body, notificationId);
}
