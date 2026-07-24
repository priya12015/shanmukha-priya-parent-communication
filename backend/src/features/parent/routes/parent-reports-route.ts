/**
 * Parent Timeline & Reports Routes
 *
 * GET /api/parent/timeline/:studentId        — last 30 days of DAILY_SUMMARY reports
 * GET /api/parent/weekly-reports/:studentId  — all WEEKLY_REPORT records, newest first
 * GET /api/parent/weekly-reports/pdf/:id     — download a single weekly report as PDF
 * GET /api/parent/insights-history/:studentId?month=YYYY-MM — historical AI insights for a month
 */

import { Router, type Request, type Response } from 'express';
import { prisma } from '../../../database';
import { requireAuth } from '../../../middleware/auth-middleware';
import PDFDocument from 'pdfkit';

const router = Router();
router.use(requireAuth);

// ─────────────────────────────────────────────────────────────
// Helper — verify parent owns this student
// ─────────────────────────────────────────────────────────────

async function verifyOwnership(userId: string, studentId: string): Promise<boolean> {
  const student = await prisma.students.findFirst({
    where: { id: studentId, parent: { userId } },
    select: { id: true },
  });
  return !!student;
}

// ─────────────────────────────────────────────────────────────
// GET /api/parent/timeline/:studentId
// Returns last 30 days of DAILY_SUMMARY reports grouped by date
// ─────────────────────────────────────────────────────────────

router.get('/timeline/:studentId', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const studentId = req.params.studentId as string;

    if (!(await verifyOwnership(userId, studentId))) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const since = new Date();
    since.setDate(since.getDate() - 30);

    const reports = await prisma.ai_reports.findMany({
      where: {
        studentId,
        type: 'DAILY_SUMMARY',
        generatedAt: { gte: since },
      },
      orderBy: { generatedAt: 'desc' },
      select: {
        id: true,
        content: true,
        metadata: true,
        generatedAt: true,
      },
    });

    // Group by date (YYYY-MM-DD)
    const grouped: Record<string, any[]> = {};
    for (const r of reports) {
      const key = r.generatedAt.toISOString().split('T')[0];
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(r);
    }

    const timeline = Object.entries(grouped)
      .map(([date, items]) => ({ date, reports: items }))
      .sort((a, b) => b.date.localeCompare(a.date));

    return res.json({ success: true, data: timeline });
  } catch (err) {
    console.error('[Timeline] GET failed:', err);
    return res.status(500).json({ success: false, error: 'Failed to load timeline' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/parent/weekly-reports/:studentId
// Returns all weekly reports, newest first
// ─────────────────────────────────────────────────────────────

router.get('/weekly-reports/:studentId', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const studentId = req.params.studentId as string;

    if (!(await verifyOwnership(userId, studentId))) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const student = await prisma.students.findUnique({
      where: { id: studentId },
      select: { name: true, classes: { select: { name: true } } },
    });

    const reports = await prisma.ai_reports.findMany({
      where: { studentId, type: 'WEEKLY_REPORT' },
      orderBy: { generatedAt: 'desc' },
      select: { id: true, content: true, metadata: true, generatedAt: true },
    });

    const formatted = reports.map((r, idx) => ({
      id: r.id,
      weekNumber: reports.length - idx,
      weekLabel: buildWeekLabel(r.generatedAt),
      generatedAt: r.generatedAt,
      summary: safeParseContent(r.content),
    }));

    return res.json({ success: true, data: { student, reports: formatted } });
  } catch (err) {
    console.error('[WeeklyReports] GET failed:', err);
    return res.status(500).json({ success: false, error: 'Failed to load weekly reports' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/parent/weekly-reports/pdf/:id
// Streams a PDF of one weekly report
// ─────────────────────────────────────────────────────────────

router.get('/weekly-reports/pdf/:id', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const reportId = req.params.id as string;

    const report = await prisma.ai_reports.findUnique({
      where: { id: reportId },
      include: {
        student: {
          include: {
            parent: { include: { user: { select: { id: true } } } },
            classes: { select: { name: true } },
          },
        },
      },
    });

    if (!report) {
      return res.status(404).json({ success: false, error: 'Report not found' });
    }
    if (report.student.parent?.user?.id !== userId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const parsed = safeParseContent(report.content);
    const studentName = report.student.name;
    const className = report.student.classes?.name ?? '';
    const weekLabel = buildWeekLabel(report.generatedAt);

    // Stream PDF response
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="weekly-report-${studentName.replace(/\s/g, '-')}-${weekLabel}.pdf"`);

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    doc.pipe(res);

    // ── Cover ──
    doc.rect(0, 0, doc.page.width, 120).fill('#1e3a5f');
    doc.fillColor('#ffffff').fontSize(24).font('Helvetica-Bold')
      .text('EduConnect', 50, 30);
    doc.fontSize(12).font('Helvetica')
      .text('Weekly Progress Report', 50, 62);
    doc.fontSize(10)
      .text(weekLabel, 50, 82);

    doc.moveDown(5);

    // ── Student Info Box ──
    doc.fillColor('#1e293b').fontSize(14).font('Helvetica-Bold')
      .text('Student Information', 50, 140);
    doc.moveTo(50, 158).lineTo(doc.page.width - 50, 158).strokeColor('#e2e8f0').stroke();
    doc.fontSize(11).font('Helvetica').fillColor('#475569');
    doc.text(`Name: ${studentName}`, 50, 168);
    doc.text(`Class: ${className}`, 50, 186);
    doc.text(`Report Generated: ${report.generatedAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}`, 50, 204);

    doc.moveDown(2);

    // ── Sections ──
    const sections = [
      { label: '📅 Attendance', key: 'attendanceTrend' },
      { label: '📚 Academics', key: 'academicTrend' },
      { label: '🗣 Teacher Feedback', key: 'teacherFeedback' },
      { label: '📝 Assignment Completion', key: 'assignmentCompletion' },
      { label: '💡 Recommendations', key: 'recommendations' },
    ];

    let y = 240;
    for (const section of sections) {
      const value = typeof parsed === 'object' ? (parsed as any)[section.key] ?? 'N/A' : String(parsed);

      doc.fillColor('#1e3a5f').fontSize(12).font('Helvetica-Bold')
        .text(section.label, 50, y);
      y += 18;
      doc.fillColor('#475569').fontSize(10).font('Helvetica')
        .text(value, 50, y, { width: doc.page.width - 100, lineGap: 4 });
      y += doc.heightOfString(value, { width: doc.page.width - 100 }) + 20;

      // Page break guard
      if (y > doc.page.height - 100) {
        doc.addPage();
        y = 50;
      }
    }

    // ── Footer ──
    doc.fontSize(9).fillColor('#94a3b8')
      .text('Generated by EduConnect · Confidential', 50, doc.page.height - 60, {
        align: 'center',
        width: doc.page.width - 100,
      });

    doc.end();
  } catch (err) {
    console.error('[WeeklyPDF] GET failed:', err);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, error: 'Failed to generate PDF' });
    }
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/parent/insights-history/:studentId?month=YYYY-MM
// Returns DASHBOARD_INSIGHTS + RISK_ANALYSIS for a given month
// ─────────────────────────────────────────────────────────────

router.get('/insights-history/:studentId', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user.id;
    const studentId = req.params.studentId as string;
    const month = (req.query.month as string) || new Date().toISOString().slice(0, 7);

    if (!(await verifyOwnership(userId, studentId))) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const [year, monthNum] = month.split('-').map(Number);
    const from = new Date(year, monthNum - 1, 1);
    const to   = new Date(year, monthNum, 0, 23, 59, 59);

    const reports = await prisma.ai_reports.findMany({
      where: {
        studentId,
        type: { in: ['DASHBOARD_INSIGHTS', 'RISK_ANALYSIS', 'ATTENDANCE_SUMMARY', 'ACADEMIC_SUMMARY'] },
        generatedAt: { gte: from, lte: to },
      },
      orderBy: { generatedAt: 'desc' },
      select: { id: true, type: true, content: true, generatedAt: true },
    });

    // Group by type for easy consumption
    const byType: Record<string, any> = {};
    for (const r of reports) {
      if (!byType[r.type]) byType[r.type] = r; // keep latest per type
    }

    // Available months for the date picker (last 6 months)
    const availableMonths: string[] = [];
    for (let i = 0; i < 6; i++) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      availableMonths.push(d.toISOString().slice(0, 7));
    }

    return res.json({
      success: true,
      data: {
        month,
        insights: byType,
        availableMonths,
      },
    });
  } catch (err) {
    console.error('[InsightsHistory] GET failed:', err);
    return res.status(500).json({ success: false, error: 'Failed to load insights history' });
  }
});

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

function safeParseContent(content: string): object | string {
  try { return JSON.parse(content); } catch { return content; }
}

function buildWeekLabel(date: Date): string {
  const end = new Date(date);
  const start = new Date(date);
  start.setDate(start.getDate() - 6);
  return `${start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

export default router;
