import { Router, type Request, type Response } from 'express';
import { prisma } from '../../database';
import { runAgentOrchestrator } from '../agents/agentOrchestrator';
import { generateSchoolSummary } from '../workflows/schoolSummaryWorkflow';
import { generateParentInsights } from '../workflows/parentInsightsWorkflow';
import { requireAuth, requireRole } from '../../middleware/auth-middleware';
import { Role } from '@prisma/client';

const router = Router();

/**
 * GET /api/ai/management/summary
 * Aggregates all cached AI results to supply the AI Monitoring screen offline metrics.
 */
router.get('/management/summary', requireAuth, requireRole([Role.ADMIN]), async (req: Request, res: Response) => {
  try {
    const { classId, sectionId } = req.query;

    const schoolSummary = await generateSchoolSummary();

    // 2. Fetch all student dashboard insights
    const activeStudents = await prisma.students.findMany({ 
      where: { 
        status: 'ACTIVE',
        ...(classId ? { classId: String(classId) } : {}),
        ...(sectionId ? { sectionId: String(sectionId) } : {})
      } 
    });
    
    let totalAttendance = 0;
    let attendanceCount = 0;
    let totalGPA = 0;
    let gpaCount = 0;
    const riskStudents: any[] = [];
    const ptmRecommendations: any[] = [];

    for (const student of activeStudents) {
      const report = await prisma.ai_reports.findFirst({
        where: { studentId: student.id, type: 'DASHBOARD_INSIGHTS' },
        orderBy: { generatedAt: 'desc' }
      });

      if (report) {
        const metadata = typeof report.metadata === 'string' ? JSON.parse(report.metadata) : report.metadata;
        if (metadata) {
          if (metadata.attendanceAnalysis) {
            totalAttendance += metadata.attendanceAnalysis.percentage;
            attendanceCount++;
          }
          if (metadata.academicAnalysis) {
            totalGPA += metadata.academicAnalysis.gpa;
            gpaCount++;
          }
          if (metadata.riskPrediction && (metadata.riskPrediction.level === 'HIGH' || metadata.riskPrediction.level === 'CRITICAL')) {
            riskStudents.push({
              id: student.id,
              name: student.name,
              level: metadata.riskPrediction.level,
              reason: metadata.riskPrediction.reasons.join(', ')
            });
          }
          if (metadata.ptmRecommendation && metadata.ptmRecommendation.recommended) {
            ptmRecommendations.push({
              id: student.id,
              name: student.name,
              reason: metadata.ptmRecommendation.reasons.join(', ')
            });
          }
        }
      }
    }

    // 3. Fee status
    const studentIds = activeStudents.map(s => s.id);
    const fees = await prisma.student_fees.findMany({
      where: studentIds.length > 0 ? { studentId: { in: studentIds } } : {}
    });
    
    let totalExpected = 0;
    let totalCollected = 0;
    let pending = 0;
    for (const f of fees) {
      totalExpected += f.totalFee;
      totalCollected += f.paidAmount;
      pending += f.pendingAmount;
    }

    // 4. Teacher activity
    const recentRemarksCount = await prisma.teacher_remarks.count({
      where: { createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } } // last 7 days
    });

    // 5. Active alerts
    const activeAlerts = await prisma.notifications.findMany({
      where: { type: 'ALERT', isRead: false },
      orderBy: { createdAt: 'desc' },
      take: 10
    });

    return res.json({
      success: true,
      data: {
        summary: schoolSummary, // for backward compatibility with the home dashboard overview card
        monitoring: {
          schoolSummary,
          attendanceOverview: {
            averageRate: attendanceCount > 0 ? Math.round(totalAttendance / attendanceCount) : 100,
            totalStudents: activeStudents.length
          },
          academicOverview: {
            averageGPA: gpaCount > 0 ? parseFloat((totalGPA / gpaCount).toFixed(2)) : 4.0
          },
          riskStudents,
          ptmRecommendations,
          teacherActivity: {
            recentRemarksCount
          },
          feeStatus: {
            totalExpected,
            totalCollected,
            pending
          },
          activeAlerts: activeAlerts.map(a => ({
            id: a.id,
            title: a.title,
            message: a.message,
            createdAt: a.createdAt
          }))
        }
      }
    });
  } catch (error) {
    console.error('AI Management Summary Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to aggregate monitoring insights' });
  }
});

/**
 * GET /api/ai/parent/insights/:studentId
 * Returns personalized JSON insights fetched from database caches without invoking LLM on-the-fly.
 */
router.get('/parent/insights/:studentId', requireAuth, requireRole([Role.PARENT]), async (req: Request, res: Response) => {
  try {
    const { studentId } = req.params;
    const sid = String(studentId);
    if (!sid) {
      return res.status(400).json({ success: false, error: 'Student ID is required' });
    }

    const userId = (req as any).user.id;
    
    // Validate parent ownership
    const student = await prisma.students.findUnique({
      where: { id: sid },
      include: { parent: true }
    });
    
    if (!student || student.parent?.userId !== userId) {
      return res.status(403).json({ success: false, error: 'Unauthorized to view this student\'s insights' });
    }

    const insights = await generateParentInsights(sid);
    return res.json({ success: true, data: { ...insights, generatedAt: new Date() } });
  } catch (error) {
    console.error('AI Parent Insights Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to retrieve insights' });
  }
});

import { runAIWorkflow } from '../workflows/mainWorkflow';
import { HumanMessage, AIMessage, BaseMessage } from '@langchain/core/messages';

/**
 * POST /api/ai/chat
 * Integrates the Parent Chatbot with LangGraph, RAG, and Analytics.
 */
router.post('/chat', requireAuth, async (req: Request, res: Response) => {
  try {
    const { question, studentId, conversationId } = req.body;
    if (!question || !studentId) {
      return res.status(400).json({ success: false, error: 'Question and Student ID are required' });
    }

    const userId = (req as any).user.id;
    let convoId = conversationId;
    let chatHistory: BaseMessage[] = [];
    let savedMessages: any[] = [];

    // 1. Fetch or create conversation
    if (convoId) {
      const convo = await prisma.aIConversation.findUnique({ where: { id: convoId } });
      if (convo && convo.messages) {
        savedMessages = convo.messages as any[];
        // Map saved JSON to LangChain messages
        chatHistory = savedMessages.map(m => 
          m.role === 'user' ? new HumanMessage(m.content) : new AIMessage(m.content)
        );
      }
    } else {
      const newConvo = await prisma.aIConversation.create({
        data: {
          userId,
          title: question.substring(0, 30) + '...',
          messages: []
        }
      });
      convoId = newConvo.id;
    }

    // 2. Execute AI workflow
    const chatResult = await runAIWorkflow(question, studentId as string, chatHistory);
    
    // 3. Append interaction to saved messages
    savedMessages.push({ role: 'user', content: question, timestamp: new Date().toISOString() });
    savedMessages.push({ role: 'assistant', content: chatResult.answer, timestamp: new Date().toISOString() });

    // 4. Update DB
    await prisma.aIConversation.update({
      where: { id: convoId },
      data: { messages: savedMessages }
    });

    // 5. Return structured result
    return res.json({ 
      success: true, 
      data: { 
        reply: chatResult.answer,
        suggestedQuestions: chatResult.suggestedQuestions,
        citations: chatResult.citations,
        conversationId: convoId
      } 
    });
  } catch (error) {
    console.error('AI Chat Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to process chat message' });
  }
});

import { generateAIRemark, generateTeacherDashboardInsights, generateClassSummary } from '../workflows/teacherInsightsWorkflow';

/**
 * POST /api/ai/teacher/remark/generate
 * Drafts a professional/constructive teacher remark for a student.
 */
router.post('/teacher/remark/generate', requireAuth, requireRole([Role.TEACHER]), async (req: Request, res: Response) => {
  try {
    const { studentId, context } = req.body;
    if (!studentId || !context) {
      return res.status(400).json({ success: false, error: 'Student ID and context are required' });
    }
    const remark = await generateAIRemark(studentId, context);
    
    // Fetch teacher profile to get the correct teacherId
    const teacherProfile = await prisma.teachers.findUnique({
      where: { userId: (req as any).user.id }
    });
    
    if (!teacherProfile) {
      return res.status(404).json({ success: false, error: 'Teacher profile not found' });
    }

    // Save as DRAFT in teacher_remarks
    const newRemark = await prisma.teacher_remarks.create({
      data: {
        teacherId: teacherProfile.id,
        studentId,
        remark: remark, // remark is a string
        priority: 'NORMAL',
        status: 'DRAFT',
        aiGeneratedVersion: remark
      }
    });

    return res.json({ success: true, data: { remark: newRemark } });
  } catch (error) {
    console.error('AI Generate Remark Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to generate AI remark' });
  }
});

/**
 * GET /api/ai/teacher/dashboard-insights
 * Evaluates all students under a teacher's classes and sections for dashboard highlights.
 */
router.get('/teacher/dashboard-insights', requireAuth, requireRole([Role.TEACHER]), async (req: Request, res: Response) => {
  try {
    const teacherUserId = (req as any).user.id;
    const insights = await generateTeacherDashboardInsights(teacherUserId);
    return res.json({ success: true, data: insights });
  } catch (error) {
    console.error('AI Teacher Insights Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to generate teacher insights' });
  }
});

/**
 * GET /api/ai/teacher/class-summary
 * Generates an aggregated AI class health summary by reading cached student reports.
 */
router.get('/teacher/class-summary', requireAuth, requireRole([Role.TEACHER]), async (req: Request, res: Response) => {
  try {
    const { classId, sectionId } = req.query;
    if (!classId || !sectionId) {
      return res.status(400).json({ success: false, error: 'classId and sectionId are required' });
    }

    const teacherUserId = (req as any).user.id;
    const summary = await generateClassSummary(teacherUserId, String(classId), String(sectionId));
    return res.json({ success: true, data: summary });
  } catch (error) {
    console.error('AI Class Summary Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to generate class summary' });
  }
});

/**
 * GET /api/ai/reports
 * Returns the most recent ai_report for a studentId and type.
 */
router.get('/reports', requireAuth, async (req: Request, res: Response) => {
  try {
    const { studentId, type } = req.query;
    if (!studentId || !type) {
      return res.status(400).json({ success: false, error: 'studentId and type are required' });
    }

    const report = await prisma.ai_reports.findFirst({
      where: {
        studentId: String(studentId),
        type: String(type),
      },
      orderBy: { generatedAt: 'desc' },
    });

    if (!report) {
      return res.json({ success: true, data: null });
    }

    return res.json({ success: true, data: report });
  } catch (error) {
    console.error('AI Reports Error:', error);
    return res.status(500).json({ success: false, error: 'Failed to retrieve ai report' });
  }
});

let refreshJob = {
  status: 'idle' as 'idle' | 'running',
  startedAt: null as Date | null,
  studentsProcessed: 0,
  total: 0,
  error: null as string | null
};

/**
 * POST /api/ai/management/refresh
 * Triggers a background refresh of the AI Engine for all/scoped students.
 */
router.post('/management/refresh', requireAuth, requireRole([Role.ADMIN]), (req: Request, res: Response) => {
  const { classId, sectionId } = req.body || {};

  if (refreshJob.status === 'running') {
    return res.status(409).json({ success: false, error: 'A refresh is already running' });
  }

  const jobId = `refresh-${Date.now()}`;
  refreshJob = {
    status: 'running',
    startedAt: new Date(),
    studentsProcessed: 0,
    total: 0,
    error: null
  };

  res.status(202).json({ success: true, message: 'Refresh started', jobId });

  // Run in background
  (async () => {
    try {
      const activeStudents = await prisma.students.findMany({
        where: {
          status: 'ACTIVE',
          ...(classId ? { classId: String(classId) } : {}),
          ...(sectionId ? { sectionId: String(sectionId) } : {})
        },
        select: { id: true }
      });

      refreshJob.total = activeStudents.length;

      // Process in batches of 5
      const batchSize = 5;
      for (let i = 0; i < activeStudents.length; i += batchSize) {
        const batch = activeStudents.slice(i, i + batchSize);
        await Promise.allSettled(batch.map(student => runAgentOrchestrator(student.id)));
        refreshJob.studentsProcessed += batch.length;
      }

      // After all students, run the school summary for the management dashboard
      await generateSchoolSummary();

      refreshJob.status = 'idle';
    } catch (err: any) {
      console.error('[AI Refresh] Error:', err);
      refreshJob.status = 'idle';
      refreshJob.error = err.message || 'Unknown error';
    }
  })();
});

/**
 * GET /api/ai/management/refresh/status
 * Polled by frontend to check refresh progress.
 */
router.get('/management/refresh/status', requireAuth, requireRole([Role.ADMIN]), (req: Request, res: Response) => {
  res.json({ success: true, data: refreshJob });
});

export default router;
