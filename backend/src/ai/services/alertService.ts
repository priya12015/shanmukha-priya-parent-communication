import { prisma } from '@/database';
import { sendNotificationWithTracking } from './notificationService';
import { getAllStudentData } from '../tools/studentTool';
import { buildAnalyticsSummary } from './analytics';

export async function checkAndCreateAlerts(studentId: string) {
  try {
    const studentData = await getAllStudentData(studentId);
    
    if (!studentData.profile) return;

    const analytics = buildAnalyticsSummary({
      attendance: studentData.attendance,
      marks: studentData.marks,
      examResults: studentData.examResults,
      remarks: studentData.remarks,
      fees: studentData.fees,
      pendingAssignmentCount: studentData.pendingAssignments.length
    });

    const alertsToCreate: { title: string, message: string }[] = [];

    // 1. Attendance Alert
    if (analytics.attendanceSummary.percentage < 80) {
      alertsToCreate.push({
        title: 'Low Attendance Alert',
        message: `Attendance has dropped to ${analytics.attendanceSummary.percentage}%. Please ensure regular attendance.`,
        priority: 'HIGH',
      } as any);
    }

    // 2. Academic Risk Alert
    if (analytics.riskScore.level === 'HIGH' || analytics.riskScore.level === 'CRITICAL') {
      alertsToCreate.push({
        title: 'Academic Risk Alert',
        message: `Student risk level is currently ${analytics.riskScore.level}. Please review recent grades in ${analytics.weakSubjects.join(', ')}.`,
        priority: analytics.riskScore.level,
      } as any);
    }

    // 3. Fee Alert
    let pendingFee = 0;
    for (const fee of studentData.fees) {
      pendingFee += fee.pendingAmount;
    }
    if (pendingFee > 5000) {
      alertsToCreate.push({
        title: 'Fee Payment Pending',
        message: `You have an outstanding fee balance of ₹${pendingFee}. Please clear it at the earliest.`,
        priority: 'HIGH',
      } as any);
    }

    // Fetch notification preferences
    const prefs = await prisma.notification_preferences.findUnique({
      where: { userId: studentData.profile.parentUserId }
    });

    // Create notifications for the parent
    for (const alert of alertsToCreate) {
      // Check preferences to see if we should skip this alert
      if (alert.title === 'Low Attendance Alert' && prefs?.attendanceAlerts === false) continue;
      if (alert.title === 'Fee Payment Pending' && prefs?.feeReminders === false) continue;

      // Check if a similar alert already exists to avoid spam (regardless of read status)
      const existing = await prisma.notifications.findFirst({
        where: {
          userId: studentData.profile.parentUserId,
          title: alert.title,
          createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } // Last 7 days
        }
      });

      if (!existing) {
        const priority = (alert as any).priority || 'LOW';
        
        // Standard neat templates
        const smsBody = `EduConnect Alert: ${alert.title}. ${alert.message}`;
        const email = {
          subject: `EduConnect Alert: ${alert.title}`,
          html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px;">
              <h2 style="color: #d32f2f;">${alert.title}</h2>
              <p style="font-size: 16px; color: #333; line-height: 1.5;">${alert.message}</p>
              <br/>
              <p style="font-size: 14px; color: #777;">Please log in to the EduConnect portal for more details.</p>
              <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
              <p style="font-size: 12px; color: #aaa; text-align: center;">EduConnect - Empowering Student Success</p>
            </div>
          `
        };

        await sendNotificationWithTracking({
          userId: studentData.profile.parentUserId,
          title: alert.title,
          message: alert.message,
          type: 'ALERT',
          priority,
          smsBody,
          email,
        });
      }
    }
  } catch (err) {
    console.error(`[AlertService] Failed to check alerts for student ${studentId}:`, err);
  }
}
