import { invokeLLMWithLogging, cleanAndParseJSON } from './llmService';
import { prisma } from '@/database';
import { getAllStudentData } from '../tools/studentTool';
import { buildAnalyticsSummary } from './analytics';
import { sendNotificationWithTracking } from './notificationService';
import {
  buildAttendanceWarningEmail,
} from '@/services/emailTemplates';

/**
 * Main Orchestrator: runStudentAIEngine(studentId)
 * Coordinates modular services to perform analysis and save caching reports.
 */
export async function runStudentAIEngine(studentId: string): Promise<boolean> {
  console.log(`[AIEngine] Orchestrating analysis for student ${studentId}...`);
  try {
    const studentData = await getAllStudentData(studentId);
    if (!studentData.profile) {
      console.warn(`[AIEngine] Student profile not found for ${studentId}`);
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

    // Run modular generator services in order
    await generateDashboardInsights(studentId, studentData, analytics);
    await generateRiskAnalysis(studentId, studentData, analytics);
    await generateBehaviourAnalysis(studentId, studentData, analytics);
    await generatePTMRecommendation(studentId, studentData, analytics);
    await generateDailySummary(studentId, studentData, analytics);
    await generateAchievementReport(studentId, studentData, analytics);
    await generateParentRecommendations(studentId, studentData, analytics);
    await generateAlerts(studentId, studentData, analytics);

    console.log(`[AIEngine] Finished orchestrating all tasks for student ${studentId}.`);
    return true;
  } catch (err) {
    console.error(`[AIEngine] Orchestrator failed for student ${studentId}:`, err);
    return false;
  }
}

/**
 * 1. generateDashboardInsights()
 * Generates general dashboard summary insights for the parent.
 */
export async function generateDashboardInsights(studentId: string, studentData: any, analytics: any) {
  try {
    const assignmentStats = analytics.assignmentPerformance;
    const avgBySubjectStr = Object.entries(assignmentStats.averageBySubject)
      .map(([sub, avg]) => `${sub}: ${avg}%`)
      .join(', ');
    
    const weakSubjectsSet = new Set(
      assignmentStats.lowScoreAssignments.map((a: any) => a.assignment.subject.name)
    );
    const weakAreasStr = Array.from(weakSubjectsSet).join(', ') || 'None';

    const systemPrompt = `You are a school AI auditor. Generate a 1-2 sentence dashboard performance overview for the parent of ${studentData.profile.name}.
Class: ${studentData.profile.className} ${studentData.profile.sectionName}
Attendance: ${analytics.attendanceSummary.percentage}%
GPA: ${analytics.gpa}
Assignment performance by subject: ${avgBySubjectStr || 'N/A'}. Weak areas (below 50%): ${weakAreasStr}.`;

    const content = await invokeLLMWithLogging(systemPrompt, 'generateDashboardInsights');

    await prisma.ai_reports.create({
      data: {
        studentId,
        type: 'DASHBOARD_INSIGHTS',
        content,
        metadata: { percentage: analytics.attendanceSummary.percentage, gpa: analytics.gpa }
      }
    });
  } catch (err) {
    console.error(`[AIEngine] generateDashboardInsights failed:`, err);
  }
}

/**
 * 2. generateRiskAnalysis()
 * Performs attendance and academic risk classification and score prediction.
 */
export async function generateRiskAnalysis(studentId: string, studentData: any, analytics: any) {
  try {
    // Build a concise exam results context string for the LLM
    const examResults: Array<{ examName: string; subjectName: string; marks: number; maxMarks: number; grade: string | null }> =
      studentData.examResults ?? [];

    const examContext =
      examResults.length === 0
        ? 'No exam results recorded.'
        : examResults
            .map((e) => {
              const pct = Math.round((e.marks / e.maxMarks) * 100);
              const pass = pct >= 35 ? 'PASS' : 'FAIL';
              return `  • ${e.examName} (${e.subjectName}): ${e.marks}/${e.maxMarks} (${pct}%) — ${pass}`;
            })
            .join('\n');

    const examSummary =
      examResults.length === 0
        ? ''
        : (() => {
            const failed = examResults.filter((e) => (e.marks / e.maxMarks) * 100 < 35).length;
            const avgPct =
              Math.round(examResults.reduce((s, e) => s + (e.marks / e.maxMarks) * 100, 0) / examResults.length);
            return `Exam Summary: ${examResults.length} total, ${failed} failed, avg ${avgPct}%`;
          })();

    const systemPrompt = `You are an academic risk analyst for a school. You receive computed risk metrics AND raw student data. Your job is to validate the computed risk level and provide a nuanced classification that a computed score alone cannot capture.

Student Name: ${studentData.profile.name}
Attendance: ${analytics.attendanceSummary.percentage}%
GPA: ${analytics.gpa}
Weak Subjects: ${analytics.weakSubjects.join(', ') || 'None'}
Risk Score (computed): ${analytics.riskScore.score}/100 (${analytics.riskScore.level})
Pending Assignments: ${studentData.pendingAssignments.length}
High Priority Remarks: ${analytics.behaviourScore?.highPriorityCount ?? 0}

Exam Results:
${examContext}
${examSummary}

1. Review the computed score — does it feel right given the full context?
2. Consider trajectory and concentration of failing subjects.
3. Adjust the level if warranted, and explain why.

Return strict JSON:
{
  "level": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "score": ${analytics.riskScore.score},
  "adjustedFromComputed": true | false,
  "adjustmentReason": "Why you changed the level, or null if unchanged",
  "reasons": ["Specific reason 1 with exact data"],
  "trajectory": "IMPROVING" | "STABLE" | "DECLINING",
  "primaryConcern": "The single most important thing to address right now"
}`;

    const content = await invokeLLMWithLogging(systemPrompt, 'generateRiskAnalysis');
    const parsed = cleanAndParseJSON(content);

    await prisma.ai_reports.create({
      data: {
        studentId,
        type: 'RISK_ANALYSIS',
        content: parsed.level,
        metadata: parsed
      }
    });

    // Also cache separate summaries for simple reads
    await prisma.ai_reports.create({
      data: {
        studentId,
        type: 'ATTENDANCE_SUMMARY',
        content: `Attendance rate is ${analytics.attendanceSummary.percentage}% with ${analytics.attendanceSummary.absent} absences.`,
        metadata: { percentage: analytics.attendanceSummary.percentage, absentCount: analytics.attendanceSummary.absent }
      }
    });

    await prisma.ai_reports.create({
      data: {
        studentId,
        type: 'ACADEMIC_SUMMARY',
        content: `GPA is ${analytics.gpa} / 4.0. Weak subjects: ${analytics.weakSubjects.join(', ') || 'None'}.`,
        metadata: { gpa: analytics.gpa, weakSubjects: analytics.weakSubjects }
      }
    });

  } catch (err) {
    console.error(`[AIEngine] generateRiskAnalysis failed:`, err);
  }
}

/**
 * 2b. generateBehaviourAnalysis()
 * Classifies student behaviour from teacher remarks and saves a BEHAVIOUR_REPORT.
 * Sends a HIGH-priority parent notification when classification is CONCERNING.
 */
export async function generateBehaviourAnalysis(
  studentId: string,
  studentData: any,
  analytics: any,
) {
  try {
    const remarks: Array<{ remark: string; priority: string; createdAt: Date }> =
      studentData.remarks ?? [];

    // Cutoff for "recent" HIGH priority remarks (14 days)
    const recentCutoff = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const recentHighPriority = remarks.filter(
      (r) => r.priority === 'HIGH' && r.createdAt >= recentCutoff,
    );
    const hasRecentHighPriorityRemark = recentHighPriority.length > 0;

    // Build formatted remark list for the LLM
    const remarkContext =
      remarks.length === 0
        ? 'No teacher remarks on record.'
        : remarks
            .map(
              (r) =>
                `  [${r.priority}] ${r.remark} (${new Date(r.createdAt).toLocaleDateString('en-IN')})`,
            )
            .join('\n');

    const systemPrompt = `You are a school behaviour analyst reviewing teacher remarks to assess a student's conduct pattern and prepare a parent-facing summary.

Teacher Remarks:
${remarkContext}

Behaviour Score (computed): ${analytics.behaviourScore?.score ?? 'N/A'}/100
High-priority remarks in last 30 days: ${analytics.behaviourScore?.highPriorityCount ?? 0}
Positive mentions: ${analytics.behaviourScore?.positiveCount ?? 0}
Recent HIGH priority remark in last 14 days: ${hasRecentHighPriorityRemark ? 'YES' : 'NO'}

Classification rules:
- POSITIVE: Score >= 75, no HIGH priority remarks in last 14 days, at least 1 positive keyword
- NEEDS_ATTENTION: Score 45-74 OR 1 HIGH priority remark in last 30 days
- CONCERNING: Score < 45 OR 2+ HIGH priority remarks in last 14 days OR any URGENT remark

Identify recurring themes and trend. The parent summary must be constructive.

Return strict JSON:
{
  "classification": "POSITIVE" | "NEEDS_ATTENTION" | "CONCERNING",
  "themes": ["theme 1", "theme 2"],
  "trend": "IMPROVING" | "STABLE" | "WORSENING",
  "summary": "2-3 sentence parent-facing summary. Warm, constructive, specific.",
  "recentHighPriorityFlag": true | false,
  "parentAction": "One specific thing the parent can do at home to support improvement, or null if POSITIVE"
}`;

    const content = await invokeLLMWithLogging(systemPrompt, 'generateBehaviourAnalysis');
    const parsed = cleanAndParseJSON(content) as {
      classification: 'POSITIVE' | 'NEEDS_ATTENTION' | 'CONCERNING';
      themes: string[];
      summary: string;
      recentHighPriorityFlag: boolean;
    };

    // Save BEHAVIOUR_REPORT to ai_reports
    await prisma.ai_reports.create({
      data: {
        studentId,
        type: 'BEHAVIOUR_REPORT',
        content: parsed.summary,
        metadata: {
          classification: parsed.classification,
          themes: parsed.themes,
          behaviourScore: analytics.behaviourScore?.score ?? null,
          recentHighPriorityFlag: parsed.recentHighPriorityFlag,
          remarkCount: remarks.length,
        },
      },
    });

    // Notify parent when behaviour is CONCERNING
    if (parsed.classification === 'CONCERNING' && studentData.profile.parentUserId) {
      const recentThemes = parsed.themes.slice(0, 2).join(', ');
      await sendNotificationWithTracking({
        userId: studentData.profile.parentUserId,
        title: `Behaviour Concern — ${studentData.profile.name}`,
        message:
          `Recent teacher feedback indicates a concern: ${recentThemes}. ` +
          parsed.summary,
        type: 'BEHAVIOUR',
        priority: 'HIGH',
      });
    }

    console.log(
      `[AIEngine] Behaviour analysis for ${studentData.profile.name}: ` +
        `${parsed.classification} (score ${analytics.behaviourScore?.score ?? '?'})`,
    );
  } catch (err) {
    console.error('[AIEngine] generateBehaviourAnalysis failed:', err);
  }
}

/**
 * 3. generatePTMRecommendation()
 * Calculates Parent-Teacher Meeting recommendations.
 */
export async function generatePTMRecommendation(studentId: string, studentData: any, analytics: any) {
  try {
    const systemPrompt = `You are deciding whether a Parent-Teacher Meeting (PTM) should be recommended for a student.
This decision has real consequences — over-recommending causes alarm, under-recommending misses genuine needs.

Student Name: ${studentData.profile.name}
Attendance: ${analytics.attendanceSummary.percentage}%
GPA: ${analytics.gpa}
Teacher Remarks: ${studentData.remarks.map((r: any) => r.remark).join('; ')}
Risk Level (computed): ${analytics.riskScore.level}
Behaviour Score: ${analytics.behaviourScore?.score ?? 'N/A'}

Decision criteria — recommend PTM if ANY of these apply:
- Attendance < 80% with declining trend
- GPA below 2.0
- 2+ subjects with average below 40%
- Behaviour classified as CONCERNING
- 2+ HIGH or URGENT teacher remarks in last 30 days
- Risk level is HIGH or CRITICAL

When you recommend: be specific about WHY and WHICH teacher to meet.
When you don't recommend: give a brief reassurance.

Return strict JSON:
{
  "recommended": true | false,
  "urgency": "NONE" | "LOW" | "MEDIUM" | "HIGH",
  "reasons": ["Specific reason with data"],
  "suggestedTeacher": "Subject teacher name or class teacher, or null",
  "suggestedFocus": "What the meeting should cover, or null",
  "parentMessage": "1 sentence to show parent in the portal about the PTM status"
}`;

    const content = await invokeLLMWithLogging(systemPrompt, 'generatePTMRecommendation');
    const parsed = cleanAndParseJSON(content);

    await prisma.ai_reports.create({
      data: {
        studentId,
        type: 'PTM_RECOMMENDATION',
        content: parsed.recommended ? `PTM Suggested: ${parsed.reasons.join(', ')}` : "No PTM recommended.",
        metadata: parsed
      }
    });
  } catch (err) {
    console.error(`[AIEngine] generatePTMRecommendation failed:`, err);
  }
}

/**
 * 4. generateDailySummary()
 * Calculates the daily performance summary for the student.
 */
export async function generateDailySummary(studentId: string, studentData: any, analytics: any) {
  try {
    const todayStr = new Date().toISOString().split('T')[0];
    
    // Find updates today
    const attendanceToday = studentData.attendance.find((a: any) => a.date.toISOString().startsWith(todayStr));
    const marksToday = studentData.marks.filter((m: any) => m.dueDate && m.dueDate.toISOString().startsWith(todayStr));
    const remarksToday = studentData.remarks.filter((r: any) => r.createdAt && r.createdAt.toISOString().startsWith(todayStr));

    const systemPrompt = `You are writing a brief end-of-day summary for a parent about their child's school day.
Keep it to exactly 2 sentences. Be warm and specific.

Student Name: ${studentData.profile.name}
Class: ${studentData.profile.className} ${studentData.profile.sectionName}
Attendance Today: ${attendanceToday ? attendanceToday.status : 'Not marked'} (P = Present, A = Absent, L = Leave)
Marks Added Today: ${marksToday.map((m: any) => `${m.assignmentTitle}: ${m.score}`).join(', ') || 'None'}
Remarks Added Today: ${remarksToday.map((r: any) => r.remark).join(', ') || 'None'}

Sentence 1: Cover attendance + any academic activity (marks or exams) today.
Sentence 2: Cover remarks OR assignments OR end with a positive note about tomorrow.

Rules:
- If the student was absent, express gentle concern and remind parent to inform school
- If no data was recorded today at all, write: "${studentData.profile.name} had a regular school day today. Keep encouraging them to stay consistent with their studies."
- Never use bullet points — flowing sentences only
- Do not mention scores as fractions (not "45/100") — use percentages ("45%")
- Maximum 60 words total`;

    const content = await invokeLLMWithLogging(systemPrompt, 'generateDailySummary');

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const existingSummary = await prisma.ai_reports.findFirst({
      where: {
        studentId,
        type: 'DAILY_SUMMARY',
        createdAt: {
          gte: todayStart,
          lte: todayEnd
        }
      }
    });

    if (existingSummary) {
      await prisma.ai_reports.update({
        where: { id: existingSummary.id },
        data: {
          content,
          generatedAt: new Date()
        }
      });
    } else {
      await prisma.ai_reports.create({
        data: {
          studentId,
          type: 'DAILY_SUMMARY',
          content,
          metadata: { date: todayStr }
        }
      });
    }
  } catch (err) {
    console.error(`[AIEngine] generateDailySummary failed:`, err);
  }
}

/**
 * 5. generateAchievementReport()
 * Scan data for milestones (Attendance > 98%, Marks Improvement, Good behavior remarks)
 * and publishes ACHIEVEMENT reports and prioritized notifications.
 */
export async function generateAchievementReport(studentId: string, studentData: any, analytics: any) {
  try {
    const achievements: string[] = [];

    // Check 1: Attendance
    if (analytics.attendanceSummary.percentage >= 98 && studentData.attendance.length > 5) {
      achievements.push("Perfect Attendance: Maintained a stellar attendance rate of 98%+ this term!");
    }

    // Check 2: Academic Excellence
    if (analytics.gpa >= 3.8) {
      achievements.push("Academic Master: Secured an exceptional GPA of 3.8+!");
    }

    // Check 3: Behavior remark priority
    const positiveRemarks = studentData.remarks.filter((r: any) => 
      r.remark.toLowerCase().includes('excellent') || 
      r.remark.toLowerCase().includes('outstanding') ||
      r.remark.toLowerCase().includes('brilliant')
    );
    if (positiveRemarks.length > 0) {
      achievements.push("Model Behaviour: Praised by teachers for outstanding conduct in class!");
    }

    if (achievements.length > 0) {
      for (const achievement of achievements) {
        // Save report
        await prisma.ai_reports.create({
          data: {
            studentId,
            type: 'ACHIEVEMENT',
            content: achievement,
            metadata: { timestamp: new Date() }
          }
        });

        // Check if content contains any of the target phrases
        const lowerContent = achievement.toLowerCase();
        const triggers = ['excellent', 'top performer', '100%', 'perfect attendance', 'improved significantly'];
        const shouldNotify = triggers.some(t => lowerContent.includes(t));

        // Trigger notification with delivery tracking
        if (shouldNotify && studentData.profile?.parentUserId) {
          await sendNotificationWithTracking({
            userId: studentData.profile.parentUserId,
            title: `Achievement unlocked for ${studentData.profile.name}`,
            message: achievement.substring(0, 150),
            type: 'ACHIEVEMENT',
            priority: 'MEDIUM',
          });
        }
      }
    }
  } catch (err) {
    console.error(`[AIEngine] generateAchievementReport failed:`, err);
  }
}

/**
 * 6. generateParentRecommendations()
 * Generates custom tips and recommendations for parents to help their child.
 */
export async function generateParentRecommendations(studentId: string, studentData: any, analytics: any) {
  try {
    const systemPrompt = `Suggest 2 custom, actionable study tips or support recommendations for the parents of ${studentData.profile.name}.
GPA: ${analytics.gpa}
Weak Subjects: ${analytics.weakSubjects.join(', ') || 'None'}
Pending Assignments: ${studentData.pendingAssignments.length}`;

    const content = await invokeLLMWithLogging(systemPrompt, 'generateParentRecommendations');

    await prisma.ai_reports.create({
      data: {
        studentId,
        type: 'PARENT_RECOMMENDATION',
        content,
        metadata: { timestamp: new Date() }
      }
    });
  } catch (err) {
    console.error(`[AIEngine] generateParentRecommendations failed:`, err);
  }
}

/**
 * 7. generateAlerts()
 * Checks alert rules against AI findings and saves alerts to notifications with prioritized categories.
 * Categories: ACADEMIC, ATTENDANCE, ASSIGNMENT, FEE, BEHAVIOUR, PTM
 * Priority levels: LOW, MEDIUM, HIGH, CRITICAL
 */
export async function generateAlerts(studentId: string, studentData: any, analytics: any) {
  try {
    const parentUserId = studentData.profile.parentUserId;
    if (!parentUserId) return;

    // Get parent phone + email for SMS/email delivery
    const parentUser = await prisma.user.findUnique({
      where: { id: parentUserId },
      select: { email: true, phoneNumber: true, name: true }
    });

    const alerts: { title: string; message: string; type: string; priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' }[] = [];

    // Rule 1: Attendance drops below 75% → CRITICAL → SMS + Email
    if (analytics.attendanceSummary.percentage < 75) {
      alerts.push({
        title: 'Critical Attendance Alert',
        message: `${studentData.profile.name}'s attendance has dropped to ${analytics.attendanceSummary.percentage}%.`,
        type: 'ATTENDANCE',
        priority: 'CRITICAL'
      });
    }

    // Rule 2: Consecutive Absences → HIGH → SMS
    const recentAttendance = await prisma.attendance.findMany({
      where: { studentId },
      orderBy: { date: 'desc' },
      take: 3
    });
    const consecutiveAbsences = recentAttendance.filter(a => a.status === 'A').length;
    if (consecutiveAbsences >= 3) {
      alerts.push({
        title: 'Consecutive Absences Alert',
        message: `${studentData.profile.name} has missed 3 consecutive school days.`,
        type: 'ATTENDANCE',
        priority: 'HIGH'
      });
    }

    const pendingFee = analytics.feeInsights?.totalPending ?? 0;

    // Rule 3: Pending Fees & Payment Patterns
    if (analytics.feeInsights) {
      const { paymentPattern, lastPaymentDate } = analytics.feeInsights;
      
      if (pendingFee > 5000) {
        alerts.push({
          title: 'Pending Fee Alert',
          message: `Outstanding school fees balance of ₹${pendingFee} requires payment.`,
          type: 'FEE',
          priority: 'HIGH'
        });
      }

      const fortyFiveDaysAgo = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
      const isOverdue45Days = lastPaymentDate && lastPaymentDate < fortyFiveDaysAgo;

      if (pendingFee > 0 && isOverdue45Days) {
        alerts.push({
          title: 'Fee Overdue Alert',
          message: `No fee payment received in the last 45 days. Outstanding balance is ₹${pendingFee}.`,
          type: 'FEE',
          priority: 'HIGH'
        });
      } else if (pendingFee > 0 && paymentPattern === 'IRREGULAR') {
        const dateStr = lastPaymentDate ? lastPaymentDate.toLocaleDateString('en-IN') : 'unknown';
        alerts.push({
          title: 'Irregular Fee Payment',
          message: `Fee payment pattern is irregular. Last payment was received on ${dateStr}. Outstanding balance is ₹${pendingFee}.`,
          type: 'FEE',
          priority: 'MEDIUM'
        });
      }
    }

    // Rule 4: Academic risk level
    const latestRiskReport = await prisma.ai_reports.findFirst({
      where: { studentId, type: 'RISK_ANALYSIS' },
      orderBy: { generatedAt: 'desc' }
    });
    if (latestRiskReport && (latestRiskReport.content === 'HIGH' || latestRiskReport.content === 'CRITICAL')) {
      alerts.push({
        title: 'Academic Risk Warning',
        message: `AI analysis flags academic standing at ${latestRiskReport.content} risk.`,
        type: 'ACADEMIC',
        priority: 'HIGH'
      });
    }

    // Rule 5: Behavior remark priority
    const urgentRemarks = studentData.remarks.filter((r: any) => r.priority === 'URGENT' || r.priority === 'IMPORTANT');
    if (urgentRemarks.length > 0) {
      alerts.push({
        title: 'Behavior Concern Alert',
        message: `Recent behavioral remark flagged as ${urgentRemarks[0].priority}.`,
        type: 'BEHAVIOUR',
        priority: 'HIGH'
      });
    }

    // Save alerts + trigger SMS/Email for high-priority ones
    for (const alert of alerts) {
      const duplicate = await prisma.notifications.findFirst({
        where: {
          userId: parentUserId,
          title: alert.title,
          isRead: false,
          createdAt: { gte: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000) },
        },
      });

      if (!duplicate) {
        const isHighPriority = alert.priority === 'CRITICAL' || alert.priority === 'HIGH';

        // Build SMS body for HIGH/CRITICAL alerts only
        let smsBody: string | undefined;
        if (isHighPriority) {
          if (alert.type === 'ATTENDANCE' && alert.priority === 'CRITICAL') {
            smsBody =
              `[EduConnect ALERT] ${studentData.profile.name}'s attendance has dropped to ` +
              `${analytics.attendanceSummary.percentage}%. Immediate action required. ` +
              `Log in to the parent portal for details.`;
          } else if (alert.type === 'ATTENDANCE' && consecutiveAbsences >= 3) {
            smsBody =
              `[EduConnect ALERT] ${studentData.profile.name} has missed ${consecutiveAbsences} consecutive ` +
              `school days. Please contact the school immediately.`;
          } else if (alert.type === 'FEE') {
            smsBody =
              `[EduConnect] Fee Reminder: ₹${pendingFee.toLocaleString('en-IN')} ` +
              `is outstanding for ${studentData.profile.name}. Please clear dues to avoid disruption.`;
          }
        }

        // Build email for CRITICAL attendance alerts only
        let emailPayload: { subject: string; html: string } | undefined;
        if (alert.type === 'ATTENDANCE' && alert.priority === 'CRITICAL') {
          emailPayload = {
            subject: `⚠️ Attendance Warning – ${studentData.profile.name}`,
            html: buildAttendanceWarningEmail({
              parentName: parentUser?.name ?? 'Parent',
              studentName: studentData.profile.name,
              attendancePercent: analytics.attendanceSummary.percentage,
              absentDays: analytics.attendanceSummary.absent,
            }),
          };
        }

        await sendNotificationWithTracking({
          userId: parentUserId,
          title: alert.title,
          message: alert.message,
          type: alert.type,
          priority: alert.priority,
          smsBody,
          email: emailPayload,
        });
      }
    }
  } catch (err) {
    console.error(`[AIEngine] generateAlerts failed:`, err);
  }
}
