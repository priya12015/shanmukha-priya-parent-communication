/**
 * Email HTML Templates
 *
 * Each function returns a complete HTML string ready to send.
 * Design: clean card layout, school branding colours, responsive.
 * No external dependencies — pure HTML + inline CSS.
 */

// ─────────────────────────────────────────────────────────────
// Shared layout wrapper
// ─────────────────────────────────────────────────────────────

function wrap(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f0f4f8;font-family:'Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f0f4f8;padding:32px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#1e3a5f 0%,#2563eb 100%);border-radius:12px 12px 0 0;padding:28px 32px;text-align:center;">
            <h1 style="color:#ffffff;margin:0;font-size:22px;font-weight:700;letter-spacing:-0.5px;">
              🎓 EduConnect
            </h1>
            <p style="color:#bfdbfe;margin:6px 0 0;font-size:13px;">School Parent Communication Portal</p>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="background:#ffffff;padding:32px;border-left:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">
            ${body}
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f8fafc;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 12px 12px;padding:20px 32px;text-align:center;">
            <p style="color:#94a3b8;font-size:12px;margin:0;">
              This email was sent by EduConnect. To manage your notification preferences,
              <a href="#" style="color:#2563eb;text-decoration:none;">log in to the portal</a>.
            </p>
            <p style="color:#cbd5e1;font-size:11px;margin:8px 0 0;">
              © ${new Date().getFullYear()} EduConnect. All rights reserved.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function greeting(parentName: string): string {
  return `<p style="color:#1e293b;font-size:16px;margin:0 0 20px;">Dear <strong>${parentName}</strong>,</p>`;
}

function divider(): string {
  return `<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;" />`;
}

function card(bg: string, content: string): string {
  return `<div style="background:${bg};border-radius:10px;padding:20px 24px;margin:16px 0;">${content}</div>`;
}

function badge(text: string, color: string): string {
  return `<span style="display:inline-block;background:${color};color:#fff;font-size:11px;font-weight:600;padding:3px 10px;border-radius:20px;letter-spacing:0.5px;">${text}</span>`;
}

// ─────────────────────────────────────────────────────────────
// 1. Daily Summary
// ─────────────────────────────────────────────────────────────

export function buildDailySummaryEmail(data: {
  parentName: string;
  studentName: string;
  summaryText: string;
  date: string;
}): string {
  const body = `
    ${greeting(data.parentName)}
    <h2 style="color:#1e3a5f;font-size:20px;margin:0 0 4px;">Daily Summary</h2>
    <p style="color:#64748b;font-size:14px;margin:0 0 24px;">${data.date} · ${data.studentName}</p>

    ${card('#f0f9ff', `
      <p style="color:#0369a1;font-size:13px;font-weight:600;margin:0 0 8px;">📋 TODAY'S UPDATE</p>
      <p style="color:#1e293b;font-size:15px;line-height:1.7;margin:0;">${data.summaryText}</p>
    `)}

    ${divider()}
    <p style="color:#64748b;font-size:14px;margin:0;">
      Log in to the <a href="#" style="color:#2563eb;text-decoration:none;font-weight:600;">EduConnect Portal</a>
      to view full attendance records, marks, and teacher remarks.
    </p>
  `;
  return wrap(`Daily Summary – ${data.studentName}`, body);
}

// ─────────────────────────────────────────────────────────────
// 2. Weekly Report
// ─────────────────────────────────────────────────────────────

export function buildWeeklyReportEmail(data: {
  parentName: string;
  studentName: string;
  weekLabel: string;
  attendanceTrend: string;
  academicTrend: string;
  teacherFeedback: string;
  assignmentCompletion: string;
  recommendations: string;
}): string {
  const body = `
    ${greeting(data.parentName)}
    <h2 style="color:#1e3a5f;font-size:20px;margin:0 0 4px;">Weekly Progress Report</h2>
    <p style="color:#64748b;font-size:14px;margin:0 0 24px;">${data.weekLabel} · ${data.studentName}</p>

    ${card('#f0fdf4', `
      <p style="color:#15803d;font-size:12px;font-weight:700;margin:0 0 6px;letter-spacing:0.5px;">📅 ATTENDANCE</p>
      <p style="color:#1e293b;font-size:14px;line-height:1.6;margin:0;">${data.attendanceTrend}</p>
    `)}

    ${card('#fefce8', `
      <p style="color:#a16207;font-size:12px;font-weight:700;margin:0 0 6px;letter-spacing:0.5px;">📚 ACADEMICS</p>
      <p style="color:#1e293b;font-size:14px;line-height:1.6;margin:0;">${data.academicTrend}</p>
    `)}

    ${card('#fdf4ff', `
      <p style="color:#7e22ce;font-size:12px;font-weight:700;margin:0 0 6px;letter-spacing:0.5px;">🗣 TEACHER FEEDBACK</p>
      <p style="color:#1e293b;font-size:14px;line-height:1.6;margin:0;">${data.teacherFeedback}</p>
    `)}

    ${card('#fff7ed', `
      <p style="color:#c2410c;font-size:12px;font-weight:700;margin:0 0 6px;letter-spacing:0.5px;">📝 ASSIGNMENTS</p>
      <p style="color:#1e293b;font-size:14px;line-height:1.6;margin:0;">${data.assignmentCompletion}</p>
    `)}

    ${card('#f0f9ff', `
      <p style="color:#0369a1;font-size:12px;font-weight:700;margin:0 0 6px;letter-spacing:0.5px;">💡 RECOMMENDATIONS</p>
      <p style="color:#1e293b;font-size:14px;line-height:1.6;margin:0;">${data.recommendations}</p>
    `)}

    ${divider()}
    <p style="color:#64748b;font-size:14px;margin:0;">
      Download the full PDF report from your
      <a href="#" style="color:#2563eb;text-decoration:none;font-weight:600;">EduConnect Parent Portal</a>.
    </p>
  `;
  return wrap(`Weekly Report – ${data.studentName}`, body);
}

// ─────────────────────────────────────────────────────────────
// 3. Attendance Warning
// ─────────────────────────────────────────────────────────────

export function buildAttendanceWarningEmail(data: {
  parentName: string;
  studentName: string;
  attendancePercent: number;
  absentDays: number;
}): string {
  const isCritical = data.attendancePercent < 75;

  const body = `
    ${greeting(data.parentName)}
    <div style="text-align:center;margin-bottom:24px;">
      ${badge(isCritical ? '⚠️ CRITICAL ALERT' : '⚠️ ATTENDANCE WARNING', isCritical ? '#dc2626' : '#d97706')}
    </div>

    <h2 style="color:#1e3a5f;font-size:20px;margin:0 0 16px;text-align:center;">Attendance Alert for ${data.studentName}</h2>

    ${card(isCritical ? '#fef2f2' : '#fffbeb', `
      <table width="100%" cellpadding="0" cellspacing="0">
        <tr>
          <td style="text-align:center;padding:16px;">
            <p style="font-size:48px;font-weight:700;color:${isCritical ? '#dc2626' : '#d97706'};margin:0;">${data.attendancePercent}%</p>
            <p style="font-size:13px;color:#64748b;margin:4px 0 0;">Current Attendance Rate</p>
          </td>
          <td style="text-align:center;padding:16px;border-left:1px solid #fee2e2;">
            <p style="font-size:48px;font-weight:700;color:#475569;margin:0;">${data.absentDays}</p>
            <p style="font-size:13px;color:#64748b;margin:4px 0 0;">Days Absent</p>
          </td>
        </tr>
      </table>
    `)}

    <p style="color:#475569;font-size:14px;line-height:1.7;margin:20px 0;">
      ${isCritical
        ? `<strong style="color:#dc2626;">Immediate action required.</strong> Attendance below 75% may affect ${data.studentName}'s academic progress and exam eligibility. Please contact the school immediately.`
        : `Please ensure ${data.studentName} attends school regularly. Consistent attendance is critical for academic success.`}
    </p>

    ${divider()}
    <p style="color:#64748b;font-size:14px;margin:0;">
      View detailed attendance logs in the
      <a href="#" style="color:#2563eb;text-decoration:none;font-weight:600;">EduConnect Parent Portal</a>.
    </p>
  `;
  return wrap(`Attendance Warning – ${data.studentName}`, body);
}

// ─────────────────────────────────────────────────────────────
// 4. PTM Reminder
// ─────────────────────────────────────────────────────────────

export function buildPTMReminderEmail(data: {
  parentName: string;
  studentName: string;
  teacherName: string;
  dateStr: string;
  timeStr: string;
}): string {
  const body = `
    ${greeting(data.parentName)}
    <h2 style="color:#1e3a5f;font-size:20px;margin:0 0 4px;">PTM Meeting Confirmed</h2>
    <p style="color:#64748b;font-size:14px;margin:0 0 24px;">Your Parent-Teacher Meeting has been scheduled.</p>

    ${card('#f0f9ff', `
      <table width="100%" cellpadding="8" cellspacing="0">
        <tr>
          <td style="color:#64748b;font-size:13px;width:40%;">👤 Student</td>
          <td style="color:#1e293b;font-size:14px;font-weight:600;">${data.studentName}</td>
        </tr>
        <tr>
          <td style="color:#64748b;font-size:13px;">🧑‍🏫 Teacher</td>
          <td style="color:#1e293b;font-size:14px;font-weight:600;">${data.teacherName}</td>
        </tr>
        <tr>
          <td style="color:#64748b;font-size:13px;">📅 Date</td>
          <td style="color:#1e293b;font-size:14px;font-weight:600;">${data.dateStr}</td>
        </tr>
        <tr>
          <td style="color:#64748b;font-size:13px;">🕐 Time</td>
          <td style="color:#1e293b;font-size:14px;font-weight:600;">${data.timeStr}</td>
        </tr>
      </table>
    `)}

    <p style="color:#475569;font-size:14px;line-height:1.7;margin:20px 0;">
      Please arrive 5 minutes early. If you need to reschedule, contact the school office or
      use the <a href="#" style="color:#2563eb;text-decoration:none;font-weight:600;">Parent Portal</a>.
    </p>
  `;
  return wrap(`PTM Confirmed – ${data.studentName}`, body);
}

// ─────────────────────────────────────────────────────────────
// 5. Achievement
// ─────────────────────────────────────────────────────────────

export function buildAchievementEmail(data: {
  parentName: string;
  studentName: string;
  achievementTitle: string;
  achievementDetail: string;
}): string {
  const body = `
    ${greeting(data.parentName)}
    <div style="text-align:center;margin-bottom:8px;">
      <span style="font-size:64px;">🏆</span>
    </div>
    <h2 style="color:#1e3a5f;font-size:22px;margin:0 0 4px;text-align:center;">Congratulations!</h2>
    <p style="color:#64748b;font-size:15px;margin:0 0 24px;text-align:center;">
      ${data.studentName} has earned a new achievement
    </p>

    ${card('linear-gradient(135deg,#fef9c3 0%,#fde68a 100%)', `
      <p style="color:#92400e;font-size:18px;font-weight:700;margin:0 0 8px;text-align:center;">${data.achievementTitle}</p>
      <p style="color:#78350f;font-size:14px;line-height:1.6;margin:0;text-align:center;">${data.achievementDetail}</p>
    `)}

    <p style="color:#475569;font-size:14px;line-height:1.7;margin:20px 0;text-align:center;">
      Keep up the great work! View all achievements in the
      <a href="#" style="color:#2563eb;text-decoration:none;font-weight:600;">EduConnect Parent Portal</a>.
    </p>
  `;
  return wrap(`🏆 Achievement – ${data.studentName}`, body);
}

// ─────────────────────────────────────────────────────────────
// 6. Fee Reminder
// ─────────────────────────────────────────────────────────────

export function buildFeeReminderEmail(data: {
  parentName: string;
  studentName: string;
  pendingAmount: number;
  dueDate: string;
}): string {
  const body = `
    ${greeting(data.parentName)}
    <h2 style="color:#1e3a5f;font-size:20px;margin:0 0 4px;">Fee Payment Reminder</h2>
    <p style="color:#64748b;font-size:14px;margin:0 0 24px;">For ${data.studentName}</p>

    ${card('#fff7ed', `
      <table width="100%" cellpadding="12" cellspacing="0">
        <tr>
          <td style="color:#64748b;font-size:13px;width:50%;">Outstanding Amount</td>
          <td style="color:#c2410c;font-size:24px;font-weight:700;text-align:right;">
            ₹${data.pendingAmount.toLocaleString('en-IN')}
          </td>
        </tr>
        <tr style="border-top:1px solid #fed7aa;">
          <td style="color:#64748b;font-size:13px;padding-top:12px;">Due Date</td>
          <td style="color:#1e293b;font-size:14px;font-weight:600;text-align:right;padding-top:12px;">${data.dueDate}</td>
        </tr>
      </table>
    `)}

    <p style="color:#475569;font-size:14px;line-height:1.7;margin:20px 0;">
      Please clear the outstanding dues before the due date to avoid any disruption to ${data.studentName}'s schooling.
      For queries, contact the school accounts office or visit the
      <a href="#" style="color:#2563eb;text-decoration:none;font-weight:600;">Parent Portal</a>.
    </p>
  `;
  return wrap(`Fee Reminder – ${data.studentName}`, body);
}
