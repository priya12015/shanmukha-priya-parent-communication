import cron from 'node-cron';
import { generateSchoolSummary } from '../workflows/schoolSummaryWorkflow';
import { prisma } from '@/database';
import { ChatOpenAI } from '@langchain/openai';
import { SystemMessage } from '@langchain/core/messages';
import { runAgentOrchestrator } from '../agents/agentOrchestrator';
import { generateWeeklyReport } from '../agents/weeklyReportAgent';
import { sendNotificationWithTracking } from '../services/notificationService';
import {
  buildDailySummaryEmail,
  buildWeeklyReportEmail,
} from '@/services/emailTemplates';

const llm = new ChatOpenAI({
  model: 'llama-3.1-8b-instant',
  temperature: 0.2,
  apiKey: process.env.GROQ_API_KEY,
  configuration: {
    baseURL: 'https://api.groq.com/openai/v1',
  },
});

export function initCronJobs() {
  console.log('[Cron] Initializing AI Scheduled Tasks...');

  // Workflow 6: Daily Summary (Runs at 6 PM daily)
  cron.schedule('0 18 * * *', async () => {
    console.log('[Cron] Running Daily School & Student Summaries...');
    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      // 1. Find all active students updated today (attendance, marks, or remarks changed)
      const updatedStudents = await prisma.students.findMany({
        where: {
          status: 'ACTIVE',
          OR: [
            { updatedAt: { gte: todayStart } },
            { attendance: { some: { updatedAt: { gte: todayStart } } } },
            { marks: { some: { updatedAt: { gte: todayStart } } } },
            { teacher_remarks: { some: { updatedAt: { gte: todayStart } } } }
          ]
        },
        include: { parent: true }
      });

      console.log(`[Cron] Found ${updatedStudents.length} students updated today. Running AI engine...`);
      for (const student of updatedStudents) {
        await runAgentOrchestrator(student.id).catch(err => {
          console.error(`Daily Engine failed for student ${student.id}:`, err);
        });

        // Fetch the generated Daily Summary to notify parent
        const dailyReport = await prisma.ai_reports.findFirst({
          where: { studentId: student.id, type: 'DAILY_SUMMARY' },
          orderBy: { generatedAt: 'desc' }
        });

        if (dailyReport && student.parent) {
          const dateStr = new Date().toLocaleDateString('en-IN', {
            day: 'numeric', month: 'long', year: 'numeric',
          });

          // Fetch parent user details for email
          const parentUser = await prisma.user.findUnique({
            where: { id: student.parent.userId },
            select: { email: true, name: true },
          });

          await sendNotificationWithTracking({
            userId: student.parent.userId,
            title: `Daily Summary Alert - ${student.name}`,
            message: dailyReport.content,
            type: 'DAILY_SUMMARY',
            priority: 'LOW',
            // Include email payload so an EMAIL delivery row is created + tracked
            email: parentUser?.email
              ? {
                  subject: `📋 Daily Summary for ${student.name} – ${dateStr}`,
                  html: buildDailySummaryEmail({
                    parentName: parentUser.name ?? 'Parent',
                    studentName: student.name,
                    summaryText: dailyReport.content,
                    date: dateStr,
                  }),
                }
              : undefined,
          });
        }
      }

      // 2. Generate school-wide summary for admins
      const summaryText = await generateSchoolSummary();
      const admins = await prisma.user.findMany({ where: { role: 'ADMIN' } });
      
      for (const admin of admins) {
        // Portal-only notification for admins (no SMS/email)
        await sendNotificationWithTracking({
          userId: admin.id,
          title: `Daily School Summary - ${new Date().toLocaleDateString()}`,
          message: summaryText,
          type: 'SUMMARY',
          priority: 'LOW',
        });
      }
      console.log('[Cron] Daily tasks completed.');
    } catch (err) {
      console.error('[Cron] Daily Summary tasks failed:', err);
    }
  });

  // Workflow 7: Weekly Reports (Runs every Sunday at 10 AM)
  cron.schedule('0 10 * * 0', async () => {
    console.log('[Cron] Running Weekly Parent Reports...');
    try {
      const students = await prisma.students.findMany({
        where: { status: 'ACTIVE' }
      });
      
      for (const student of students) {
        await generateAndSaveWeeklyReport(student.id).catch(err => {
          console.error(`[Cron] Weekly Report failed for student ${student.id}:`, err);
        });
      }
      console.log('[Cron] Weekly Parent Reports task finished.');
    } catch (err) {
      console.error('[Cron] Weekly Parent Reports scheduler failed:', err);
    }
  });

  // Workflow 8: Exam Reminders (Runs daily at 8 AM)
  cron.schedule('0 8 * * *', async () => {
    console.log('[Cron] Running Daily Exam Reminders...');
    try {
      const tomorrowStart = new Date();
      tomorrowStart.setDate(tomorrowStart.getDate() + 1);
      tomorrowStart.setHours(0, 0, 0, 0);

      const tomorrowEnd = new Date(tomorrowStart);
      tomorrowEnd.setHours(23, 59, 59, 999);

      const examsTomorrow = await prisma.exams.findMany({
        where: {
          examDate: {
            gte: tomorrowStart,
            lte: tomorrowEnd
          }
        },
        include: { subject: true, class: true, section: true }
      });

      if (examsTomorrow.length === 0) {
        console.log('[Cron] No exams scheduled for tomorrow.');
        return;
      }

      console.log(`[Cron] Found ${examsTomorrow.length} exams for tomorrow. Dispatching notifications...`);
      for (const exam of examsTomorrow) {
        const students = await prisma.students.findMany({
          where: { classId: exam.classId, sectionId: exam.sectionId },
          include: { parent: true }
        });

        for (const student of students) {
          if (student.parent?.userId) {
            const dateStr = exam.examDate.toLocaleDateString('en-IN');
            await sendNotificationWithTracking({
              userId: student.parent.userId,
              title: `REMINDER: Exam Tomorrow - ${exam.name}`,
              message: `${student.name} has the "${exam.name}" (${exam.subject.name}) exam tomorrow (${dateStr}). Please ensure they are prepared!`,
              type: 'EXAM_SCHEDULED',
              priority: 'HIGH',
              email: {
                subject: `URGENT: ${exam.name} Tomorrow`,
                html: `<p>Dear Parent,</p><p>This is a reminder that <b>${student.name}</b> has their <b>${exam.name}</b> for ${exam.subject.name} tomorrow (${dateStr}).</p><p>Best regards,<br>EduConnect Admin</p>`
              }
            });
            
            // Mock SMS
            console.log(`[Mock SMS] Sending to Parent ID ${student.parent.id} for Student ${student.name}: "Reminder: ${exam.name} tomorrow!"`);
          }
        }
      }
      console.log('[Cron] Exam Reminders task finished.');
    } catch (err) {
      console.error('[Cron] Exam Reminders scheduler failed:', err);
    }
  });
}

/**
 * Generates structured weekly report and saves it to ai_reports.
 */
async function generateAndSaveWeeklyReport(studentId: string) {
  const student = await prisma.students.findUnique({
    where: { id: studentId },
    include: {
      parent: true,
      classes: true,
      sections: true,
      attendance: {
        where: { date: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        orderBy: { date: 'asc' }
      },
      marks: {
        where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        include: { assignment: true }
      },
      teacher_remarks: {
        where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        include: { teacher: { include: { user: true } } }
      }
    }
  });

  if (!student) return;

  const attendanceData = student.attendance.map(a => `${a.date.toISOString().split('T')[0]}: ${a.status}`).join(', ');
  const marksData = student.marks.map(m => `${m.assignment.title}: ${m.score}/${m.assignment.maxMarks}`).join(', ');
  const remarksData = student.teacher_remarks.map(r => `${r.teacher.user.name}: ${r.remark}`).join(' | ');

  const systemPrompt = `You are an educational progress analyzer. Write a structured Weekly Report for the parent of ${student.name}.

Data for Past 7 Days:
- Attendance logs: ${attendanceData || 'No attendance logged'}
- Assignment scores: ${marksData || 'No scores logged'}
- Teacher feedback remarks: ${remarksData || 'No remarks logged'}

You must output a JSON object with this exact structure:
{
  "attendanceTrend": "1-2 sentences summarizing the attendance trend of the past week.",
  "academicTrend": "1-2 sentences summarizing the student's learning progress and scores.",
  "teacherFeedback": "1 sentence summarizing teacher feedback from the past week.",
  "assignmentCompletion": "1 sentence summarizing assignment submission consistency.",
  "recommendations": "1-2 actionable suggestions for improvement."
}`;

  const response = await llm.invoke([new SystemMessage(systemPrompt)], {
    response_format: { type: 'json_object' }
  });

  const contentStr = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
  const parsed = JSON.parse(contentStr);

  // Save report to database
  await prisma.ai_reports.create({
    data: {
      studentId,
      type: 'WEEKLY_REPORT',
      content: contentStr,
      metadata: parsed
    }
  });

  // Create parent notification + send email
  if (student.parent) {
    const weekLabel = `Week of ${new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;

    const parentUser = await prisma.user.findUnique({
      where: { id: student.parent.userId },
      select: { email: true, name: true },
    });

    await sendNotificationWithTracking({
      userId: student.parent.userId,
      title: `Weekly Report Available - ${student.name}`,
      message: `Weekly report is ready. Attendance: ${parsed.attendanceTrend} | Academics: ${parsed.academicTrend} | Feedback: ${parsed.teacherFeedback} | Recommendations: ${parsed.recommendations}`,
      type: 'WEEKLY_REPORT',
      priority: 'MEDIUM',
      email: parentUser?.email
        ? {
            subject: `📊 Weekly Progress Report – ${student.name} (${weekLabel})`,
            html: buildWeeklyReportEmail({
              parentName: parentUser.name ?? 'Parent',
              studentName: student.name,
              weekLabel,
              attendanceTrend: parsed.attendanceTrend,
              academicTrend: parsed.academicTrend,
              teacherFeedback: parsed.teacherFeedback,
              assignmentCompletion: parsed.assignmentCompletion,
              recommendations: parsed.recommendations,
            }),
          }
        : undefined,
    });
  }
}
