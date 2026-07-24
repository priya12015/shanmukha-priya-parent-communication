import { getAllStudentData } from '../tools/studentTool';
import { buildAnalyticsSummary } from '../services/analytics';
import { prisma } from '@/database';

// Import our individual agent functions
import { generateDashboardInsights, generateRiskAnalysis, generateBehaviourAnalysis, generatePTMRecommendation, generateDailySummary, generateAchievementReport, generateParentRecommendations } from '../services/aiEngineService';
import { callAlertDecisionAgent } from './alertDecisionAgent';
import { sendNotificationWithTracking } from '../services/notificationService';
import { buildGenericAlertEmail } from '../utils/emailTemplates';

/**
 * Main Orchestrator: runAgentOrchestrator(studentId)
 * Replaces the old sequential runStudentAIEngine.
 * Runs non-dependent agents in parallel using Promise.allSettled.
 */
export async function runAgentOrchestrator(studentId: string): Promise<boolean> {
  console.log(`[AgentOrchestrator] Starting analysis for student ${studentId}...`);
  try {
    const studentData = await getAllStudentData(studentId);
    if (!studentData.profile) {
      console.warn(`[AgentOrchestrator] Student profile not found for ${studentId}`);
      return false;
    }

    const analytics = buildAnalyticsSummary({
      attendance: studentData.attendance,
      marks: studentData.marks,
      examResults: studentData.examResults,
      remarks: studentData.remarks,
      fees: studentData.fees,
      pendingAssignmentCount: studentData.pendingAssignments.length,
    });

    console.log(`[AgentOrchestrator] Firing agents in parallel...`);

    // Fire all report generation agents in parallel
    const agentTasks = [
      generateDashboardInsights(studentId, studentData, analytics),
      generateRiskAnalysis(studentId, studentData, analytics),
      generateBehaviourAnalysis(studentId, studentData, analytics),
      generatePTMRecommendation(studentId, studentData, analytics),
      generateDailySummary(studentId, studentData, analytics),
      generateAchievementReport(studentId, studentData, analytics),
      generateParentRecommendations(studentId, studentData, analytics)
    ];

    await Promise.allSettled(agentTasks);

    // After reports are generated, run the Alert Decision Agent
    // We fetch active alerts to pass to it for duplicate prevention
    if (studentData.profile.parentUserId) {
      const activeAlerts = await prisma.notifications.findMany({
        where: {
          userId: studentData.profile.parentUserId,
          isRead: false,
          createdAt: { gte: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) }
        },
        select: { type: true, priority: true, title: true, createdAt: true }
      });

      // Construct upcoming deadlines from fees, exams, and events
      // Only include fee deadlines if the parent actually has a pending fee balance
      const hasPendingFees = analytics.feeInsights && analytics.feeInsights.totalPending > 0;
      const upcomingDeadlines = [
        ...(hasPendingFees ? studentData.feeDeadlines.map((f: any) => ({ type: 'FEE', title: f.feeComponent, date: f.deadlineDate })) : []),
        ...studentData.upcomingExams.map((e: any) => ({ type: 'EXAM', title: e.name, date: e.examDate })),
        ...studentData.calendarEvents.map((e: any) => ({ type: 'EVENT', title: e.title, date: e.startDate })),
      ];

      const alerts = await callAlertDecisionAgent(studentData, analytics, activeAlerts, upcomingDeadlines);

      const prefs = await prisma.notification_preferences.findUnique({
        where: { userId: studentData.profile.parentUserId }
      });

      // Send the decided alerts
      for (const alert of alerts) {
        if (alert.type === 'ATTENDANCE' && prefs?.attendanceAlerts === false) continue;
        if (alert.type === 'FEE' && prefs?.feeReminders === false) continue;

        let emailPayload = undefined;
        if (alert.sendEmail && alert.emailSubject) {
          emailPayload = {
            subject: alert.emailSubject,
            html: buildGenericAlertEmail(alert.emailSubject, alert.portalMessage, alert.severity, studentData.profile.name)
          };
        }

        await sendNotificationWithTracking({
          userId: studentData.profile.parentUserId,
          title: alert.title,
          message: alert.portalMessage,
          type: alert.type as any,
          priority: alert.severity as any,
          smsBody: (alert.sendSms && alert.smsMessage) ? alert.smsMessage : undefined,
          email: emailPayload,
        });
      }
    }

    console.log(`[AgentOrchestrator] Finished orchestrating all tasks for student ${studentId}.`);
    return true;
  } catch (err) {
    console.error(`[AgentOrchestrator] Failed for student ${studentId}:`, err);
    return false;
  }
}
