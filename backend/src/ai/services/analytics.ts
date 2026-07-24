/**
 * Step 4 — Analytics Functions
 * Pure TypeScript calculations — no Prisma, no AI, no side effects.
 * Accept raw data from studentTool and return structured summaries.
 */

import type { AttendanceRecord, MarkRecord, RemarkRecord, FeeRecord } from '../tools/studentTool';

/** Minimal exam result shape needed by analytics (matches getExamResults return type) */
export interface ExamResultRecord {
  examName: string;
  subjectName: string;
  marks: number;
  maxMarks: number;
  grade: string | null;
  examDate: Date;
}

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export interface AttendanceSummary {
  total: number;
  present: number;
  absent: number;
  leave: number;
  percentage: number;
}

export interface AttendanceTrendBucket {
  weekLabel: string; // e.g. "Week 1"
  presentDays: number;
  absentDays: number;
  percentage: number;
}

export interface SubjectAverage {
  subjectName: string;
  average: number;
  maxMarks: number;
  percentage: number;
}

export interface ExamComparison {
  examName: string;
  subjectName: string;
  marks: number;
  maxMarks: number;
  percentage: number;
  grade: string;
}

export interface RiskScore {
  score: number; // 0–100 (higher = more at risk)
  level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  reasons: string[];
}

/**
 * Behaviour score: 0–100.
 * Starts at 100, penalised for negative remarks, boosted for positive language.
 */
export interface BehaviourScore {
  score: number; // 0–100 (higher = better behaviour)
  /** Counts used to derive the score */
  highPriorityCount: number;
  normalPriorityCount: number;
  positiveCount: number;
}

// ─────────────────────────────────────────────
// Functions
// ─────────────────────────────────────────────

/**
 * Attendance summary: present / absent / leave counts + percentage.
 */
export function calculateAttendance(records: AttendanceRecord[]): AttendanceSummary {
  const total = records.length;
  const present = records.filter((r) => r.status === 'P' || r.status === 'L').length;
  const absent = records.filter((r) => r.status === 'A').length;
  const leave = records.filter((r) => r.status === 'L').length;
  const percentage = total > 0 ? Math.round((present / total) * 100 * 10) / 10 : 0;

  return { total, present, absent, leave, percentage };
}

/**
 * Simple average score across all mark records (as percentage of maxMarks).
 */
export function calculateAverage(marks: MarkRecord[]): number {
  if (marks.length === 0) return 0;
  const totalPercent = marks.reduce((sum, m) => sum + (m.score / m.assignment.maxMarks) * 100, 0);
  return Math.round((totalPercent / marks.length) * 10) / 10;
}

/**
 * GPA on a 4.0 scale derived from average percentage.
 * 90–100 → 4.0, 80–89 → 3.5, 70–79 → 3.0, 60–69 → 2.5,
 * 50–59 → 2.0, 40–49 → 1.5, <40 → 1.0
 */
export function calculateGPA(marks: MarkRecord[]): number {
  const avg = calculateAverage(marks);
  if (avg >= 90) return 4.0;
  if (avg >= 80) return 3.5;
  if (avg >= 70) return 3.0;
  if (avg >= 60) return 2.5;
  if (avg >= 50) return 2.0;
  if (avg >= 40) return 1.5;
  return 1.0;
}

/**
 * Per-subject average percentages — useful for radar / bar charts.
 */
export function calculateSubjectAverages(marks: MarkRecord[]): SubjectAverage[] {
  const bySubject: Record<string, { totalScore: number; totalMax: number; count: number }> = {};

  for (const m of marks) {
    const subjectName = m.assignment.subject.name;
    if (!bySubject[subjectName]) {
      bySubject[subjectName] = { totalScore: 0, totalMax: 0, count: 0 };
    }
    bySubject[subjectName].totalScore += m.score;
    bySubject[subjectName].totalMax += m.assignment.maxMarks;
    bySubject[subjectName].count += 1;
  }

  return Object.entries(bySubject).map(([subjectName, data]) => ({
    subjectName,
    average: Math.round((data.totalScore / data.count) * 10) / 10,
    maxMarks: Math.round(data.totalMax / data.count),
    percentage: Math.round((data.totalScore / data.totalMax) * 100 * 10) / 10,
  }));
}

/**
 * Exam results comparison — returns percentage + letter grade per exam.
 */
export function compareExams(
  results: { examName: string; subjectName: string; marks: number; maxMarks: number; grade: string | null }[],
): ExamComparison[] {
  return results.map((r) => {
    const percentage = Math.round((r.marks / r.maxMarks) * 100 * 10) / 10;
    const grade =
      r.grade ??
      (percentage >= 90
        ? 'A+'
        : percentage >= 80
          ? 'A'
          : percentage >= 70
            ? 'B+'
            : percentage >= 60
              ? 'B'
              : percentage >= 50
                ? 'C'
                : 'F');

    return { examName: r.examName, subjectName: r.subjectName, marks: r.marks, maxMarks: r.maxMarks, percentage, grade };
  });
}

/**
 * Attendance trend — splits records into weekly buckets over the last 30 days.
 */
export function calculateAttendanceTrend(records: AttendanceRecord[]): AttendanceTrendBucket[] {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const recent = records.filter((r) => r.date >= thirtyDaysAgo);

  // Split into 4 weekly buckets (week 1 = oldest)
  const buckets: AttendanceTrendBucket[] = [];
  for (let week = 0; week < 4; week++) {
    const weekStart = new Date(thirtyDaysAgo.getTime() + week * 7 * 24 * 60 * 60 * 1000);
    const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000);

    const weekRecords = recent.filter((r) => r.date >= weekStart && r.date < weekEnd);
    const presentDays = weekRecords.filter((r) => r.status === 'P' || r.status === 'L').length;
    const absentDays = weekRecords.filter((r) => r.status === 'A').length;
    const total = weekRecords.length;

    buckets.push({
      weekLabel: `Week ${week + 1}`,
      presentDays,
      absentDays,
      percentage: total > 0 ? Math.round((presentDays / total) * 100) : 0,
    });
  }

  return buckets;
}

/**
 * Find subjects where the student scored below 50% on average.
 */
export function findWeakSubjects(marks: MarkRecord[]): string[] {
  const averages = calculateSubjectAverages(marks);
  return averages.filter((s) => s.percentage < 50).map((s) => s.subjectName);
}

/**
 * Detailed assignment performance metrics.
 */
export function getAssignmentPerformance(marks: MarkRecord[]) {
  const enhancedMarks = marks.map(m => ({
    ...m,
    scorePercentage: Math.round((m.score / m.assignment.maxMarks) * 100 * 10) / 10
  }));

  const averageBySubject: Record<string, number> = {};
  const averageByType = { HOMEWORK: 0, TEST: 0, PROJECT: 0 };
  const typeCounts = { HOMEWORK: 0, TEST: 0, PROJECT: 0 };

  const subjectTotals: Record<string, { score: number, max: number }> = {};

  for (const m of enhancedMarks) {
    // Subject averages
    const subjectName = m.assignment.subject.name;
    if (!subjectTotals[subjectName]) {
      subjectTotals[subjectName] = { score: 0, max: 0 };
    }
    subjectTotals[subjectName].score += m.score;
    subjectTotals[subjectName].max += m.assignment.maxMarks;

    // Type averages
    const type = m.assignment.type as keyof typeof averageByType;
    if (averageByType[type] !== undefined) {
      averageByType[type] += m.scorePercentage;
      typeCounts[type]++;
    }
  }

  for (const [subject, totals] of Object.entries(subjectTotals)) {
    averageBySubject[subject] = Math.round((totals.score / totals.max) * 100 * 10) / 10;
  }

  for (const type of ['HOMEWORK', 'TEST', 'PROJECT'] as const) {
    if (typeCounts[type] > 0) {
      averageByType[type] = Math.round((averageByType[type] / typeCounts[type]) * 10) / 10;
    }
  }

  const lowScoreAssignments = enhancedMarks.filter(m => m.scorePercentage < 50);

  return {
    marks: enhancedMarks,
    averageBySubject,
    averageByType,
    lowScoreAssignments
  };
}

/**
 * Insights on fee payment patterns.
 */
export function getFeeInsights(fees: FeeRecord[], feeDeadlines?: any[]) {
  let totalDue = 0;
  let totalPaid = 0;
  let totalPending = 0;

  const allPayments: { amount: number; paymentDate: Date }[] = [];

  for (const fee of fees) {
    totalDue += fee.totalFee;
    totalPaid += fee.paidAmount;
    totalPending += fee.pendingAmount;

    for (const p of fee.payments) {
      allPayments.push(p);
    }
  }

  // Sort descending by date
  allPayments.sort((a, b) => b.paymentDate.getTime() - a.paymentDate.getTime());

  let lastPaymentDate: Date | null = null;
  let lastPaymentAmount: number | null = null;

  if (allPayments.length > 0) {
    lastPaymentDate = allPayments[0].paymentDate;
    lastPaymentAmount = allPayments[0].amount;
  }

  let monthsWithMissedPayment = 0;
  if (totalPending > 0) {
    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);

      const paymentInMonth = allPayments.some(
        (p) => p.paymentDate >= monthStart && p.paymentDate <= monthEnd
      );

      if (!paymentInMonth) {
        monthsWithMissedPayment++;
      }
    }
  }

  let paymentPattern: 'REGULAR' | 'IRREGULAR' | 'NO_HISTORY' = 'NO_HISTORY';

  if (allPayments.length === 0) {
    paymentPattern = totalPending === 0 ? 'REGULAR' : 'NO_HISTORY';
  } else {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const hasRecentPayment = lastPaymentDate && lastPaymentDate >= thirtyDaysAgo;

    if (totalPending === 0 || hasRecentPayment) {
      paymentPattern = 'REGULAR';
    } else if (monthsWithMissedPayment >= 2) {
      paymentPattern = 'IRREGULAR';
    } else {
      paymentPattern = 'REGULAR';
    }
  }

  // Process deadlines
  const deadlineAlerts: string[] = [];
  if (feeDeadlines && feeDeadlines.length > 0) {
    for (const fee of fees) {
      if (fee.breakdown && fee.pendingAmount > 0) {
        let breakdownArr = [];
        try {
          breakdownArr = typeof fee.breakdown === 'string' 
            ? JSON.parse(fee.breakdown) 
            : fee.breakdown;
        } catch(e) {}
        
        if (Array.isArray(breakdownArr)) {
          breakdownArr.forEach((comp: any) => {
            const pending = Number(comp.amount || 0) - Number(comp.paid || 0);
            if (pending > 0) {
              const matchedDeadline = feeDeadlines.find((d: any) => d.feeComponent === comp.name);
              if (matchedDeadline) {
                const dateObj = new Date(matchedDeadline.deadlineDate);
                const isPast = dateObj.getTime() < new Date().getTime();
                const isApproaching = !isPast && (dateObj.getTime() - new Date().getTime()) < 7 * 24 * 60 * 60 * 1000;
                
                if (isPast) {
                  deadlineAlerts.push(`OVERDUE: ₹${pending.toLocaleString()} for ${comp.name} (was due ${dateObj.toISOString().split('T')[0]})`);
                } else if (isApproaching) {
                  deadlineAlerts.push(`APPROACHING DEADLINE: ₹${pending.toLocaleString()} for ${comp.name} (due ${dateObj.toISOString().split('T')[0]})`);
                }
              }
            }
          });
        }
      }
    }
  }

  return {
    totalDue,
    totalPaid,
    totalPending,
    lastPaymentDate,
    lastPaymentAmount,
    monthsWithMissedPayment,
    paymentPattern,
    deadlineAlerts,
  };
}

/**
 * Behaviour score (0–100). Higher = better behaviour.
 *
 * Scoring:
 *   Start at 100
 *   −10 per HIGH priority remark in last 30 days
 *   −5 per NORMAL priority remark in last 30 days
 *   +5 per remark containing a positive keyword
 *   (clamp to 0–100)
 *
 * Positive keywords: excellent, good, improved, great, outstanding
 */
export function calculateBehaviourScore(remarks: RemarkRecord[]): BehaviourScore {
  const POSITIVE_KEYWORDS = ['excellent', 'good', 'improved', 'great', 'outstanding'];
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const recent = remarks.filter((r) => r.createdAt >= cutoff);

  const highPriorityCount = recent.filter((r) => ['HIGH', 'URGENT', 'IMPORTANT'].includes(r.priority)).length;
  const normalPriorityCount = recent.filter((r) => r.priority === 'NORMAL').length;
  const positiveCount = remarks.filter((r) =>
    POSITIVE_KEYWORDS.some((kw) => r.remark.toLowerCase().includes(kw)),
  ).length;

  const raw =
    100 - highPriorityCount * 10 - normalPriorityCount * 5 + positiveCount * 5;

  return {
    score: Math.max(0, Math.min(100, raw)),
    highPriorityCount,
    normalPriorityCount,
    positiveCount,
  };
}

/**
 * Risk score (0–100). Higher = student needs more attention.
 * Components:
 *   - Attendance < 75%            → +30 pts
 *   - Avg marks < 50%             → +30 pts
 *   - Weak subjects ≥ 2           → +20 pts
 *   - Pending assigns ≥ 3         → +20 pts
 *   - Avg exam score < 40% max    → +20 pts
 *   - Failed exams > 2 (< 35%)    → +15 pts additional
 *   - Total capped at 100
 */
export function calculateRiskScore(data: {
  attendancePercentage: number;
  averageMarks: number;
  weakSubjectCount: number;
  pendingAssignmentCount: number;
  /** Raw exam results used for exam-based risk factors */
  examResults?: ExamResultRecord[];
}): RiskScore {
  let score = 0;
  const reasons: string[] = [];

  if (data.attendancePercentage < 75) {
    score += 30;
    reasons.push(`Attendance is low at ${data.attendancePercentage}% (minimum 75% required)`);
  } else if (data.attendancePercentage < 85) {
    score += 10;
    reasons.push(`Attendance at ${data.attendancePercentage}% — slightly below ideal`);
  }

  if (data.averageMarks < 50) {
    score += 30;
    reasons.push(`Average score is ${data.averageMarks}% — below passing threshold`);
  } else if (data.averageMarks < 65) {
    score += 15;
    reasons.push(`Average score at ${data.averageMarks}% — needs improvement`);
  }

  if (data.weakSubjectCount >= 2) {
    score += 20;
    reasons.push(`Struggling in ${data.weakSubjectCount} subjects`);
  } else if (data.weakSubjectCount === 1) {
    score += 8;
    reasons.push('1 subject below 50% average');
  }

  if (data.pendingAssignmentCount >= 3) {
    score += 20;
    reasons.push(`${data.pendingAssignmentCount} assignments pending submission`);
  } else if (data.pendingAssignmentCount >= 1) {
    score += 8;
    reasons.push(`${data.pendingAssignmentCount} assignment(s) due soon`);
  }

  // ── Exam-based risk factors ──────────────────────────────────────────────
  const exams = data.examResults ?? [];
  if (exams.length > 0) {
    // Factor 1: Average exam score below 40% of maxMarks → +20 pts
    const avgExamPct =
      exams.reduce((sum, e) => sum + (e.marks / e.maxMarks) * 100, 0) / exams.length;
    if (avgExamPct < 40) {
      score += 20;
      reasons.push(
        `Average exam score is ${avgExamPct.toFixed(1)}% — below 40% threshold`,
      );
    }

    // Factor 2: More than 2 exams failed (score < 35% of maxMarks) → +15 pts
    const failedExams = exams.filter((e) => (e.marks / e.maxMarks) * 100 < 35);
    if (failedExams.length > 2) {
      score += 15;
      reasons.push(
        `Failed ${failedExams.length} exams (scored below 35% of max marks)`,
      );
    }
  }

  const level: RiskScore['level'] =
    score >= 70 ? 'CRITICAL' : score >= 45 ? 'HIGH' : score >= 20 ? 'MEDIUM' : 'LOW';

  return { score: Math.min(score, 100), level, reasons };
}

/**
 * Full analytics bundle — runs all functions and returns a complete summary.
 * This is what the LangGraph workflow uses as context for the LLM.
 */
export function buildAnalyticsSummary(data: {
  attendance: AttendanceRecord[];
  marks: MarkRecord[];
  examResults: ExamResultRecord[];
  remarks: RemarkRecord[];
  fees?: FeeRecord[];
  feeDeadlines?: any[];
  pendingAssignmentCount: number;
}) {
  const attendanceSummary = calculateAttendance(data.attendance);
  const averageMarks = calculateAverage(data.marks);
  const gpa = calculateGPA(data.marks);
  const subjectAverages = calculateSubjectAverages(data.marks);
  const weakSubjects = findWeakSubjects(data.marks);
  const examComparisons = compareExams(data.examResults);
  const attendanceTrend = calculateAttendanceTrend(data.attendance);
  const behaviourScore = calculateBehaviourScore(data.remarks);
  const assignmentPerformance = getAssignmentPerformance(data.marks);
  const feeInsights = data.fees ? getFeeInsights(data.fees, data.feeDeadlines) : null;
  
  const riskScore = calculateRiskScore({
    attendancePercentage: attendanceSummary.percentage,
    averageMarks,
    weakSubjectCount: weakSubjects.length,
    pendingAssignmentCount: data.pendingAssignmentCount,
    examResults: data.examResults,
  });

  return {
    attendanceSummary,
    averageMarks,
    gpa,
    subjectAverages,
    weakSubjects,
    examComparisons,
    attendanceTrend,
    behaviourScore,
    assignmentPerformance,
    feeInsights,
    riskScore,
  };
}
