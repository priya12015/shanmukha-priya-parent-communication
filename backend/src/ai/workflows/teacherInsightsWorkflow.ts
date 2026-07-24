import { ChatOpenAI } from '@langchain/openai';
import { SystemMessage } from '@langchain/core/messages';
import { prisma } from '@/database';
import { getAllStudentData } from '../tools/studentTool';
import { buildAnalyticsSummary } from '../services/analytics';

const llm = new ChatOpenAI({
  model: 'llama-3.1-8b-instant',
  temperature: 0.3,
  apiKey: process.env.GROQ_API_KEY,
  configuration: {
    baseURL: 'https://api.groq.com/openai/v1',
  },
});

export interface TeacherInsights {
  classSummary: string;
  todaySummary: string;
  atRiskStudents: {
    studentId: string;
    studentName: string;
    reason: string;
  }[];
  ptmSuggestions: {
    studentId: string;
    studentName: string;
    reason: string;
  }[];
}

/**
 * Drafts a professional, constructive teacher remark for a student based on teacher context.
 */
export async function generateAIRemark(studentId: string, context: string): Promise<string> {
  try {
    const studentData = await getAllStudentData(studentId);
    if (!studentData.profile) {
      throw new Error("Student profile not found");
    }

    const analytics = buildAnalyticsSummary({
      attendance: studentData.attendance,
      marks: studentData.marks,
      examResults: studentData.examResults,
      remarks: studentData.remarks,
      fees: studentData.fees,
      pendingAssignmentCount: studentData.pendingAssignments.length,
    });

    const systemPrompt = `You are a teacher's AI writing assistant. You take quick, unformatted thoughts 
from a teacher and turn them into a polished, professional remark for a parent.

Student Profile:
- Name: ${studentData.profile.name}
- Class: ${studentData.profile.className}
- Attendance: ${analytics.attendanceSummary.percentage}%
- GPA/Marks Average: ${analytics.averageMarks}%
- Risk Level: ${analytics.riskScore.level}

Teacher's Raw Input: "${context}"

Drafting Rules:
- Keep the exact core message the teacher intended
- Polish the grammar and tone to be highly professional but warm
- If the teacher's input is very short (e.g., "talking too much"), expand it into a constructive sentence ("Needs to focus more during class discussions.")
- Maintain the original severity (don't soften a severe warning, don't exaggerate a minor issue)
- Output EXACTLY the polished text. No greetings, no quotes, no conversational filler.`;

    const startTime = Date.now();
    const response = await llm.invoke([new SystemMessage(systemPrompt)]);
    const endTime = Date.now();
    
    // @ts-ignore
    prisma.ai_logs.create({
      data: {
        prompt: JSON.stringify([{ role: 'system', content: systemPrompt }]),
        response: typeof response.content === 'string' ? response.content : JSON.stringify(response.content),
        model: "gpt-4o-mini",
        timingMs: endTime - startTime,
        functionName: "generateAIRemark",
      }
    }).catch((e: any) => console.error("Failed to log AI call:", e));

    return (typeof response.content === 'string' ? response.content : JSON.stringify(response.content)).trim();
  } catch (err) {
    console.error('[TeacherInsightsWorkflow] generateAIRemark failed:', err);
    return "The student has been working diligently. Let's continue supporting their learning journey.";
  }
}

/**
 * Evaluates all students under a teacher's classes/sections and returns dashboard insights.
 */
export async function generateTeacherDashboardInsights(teacherUserId: string): Promise<TeacherInsights> {
  try {
    const teacher = await prisma.teachers.findUnique({
      where: { userId: teacherUserId },
      include: {
        teacher_class_sections: {
          include: {
            class: true,
            section: true,
          }
        }
      }
    });

    if (!teacher || teacher.teacher_class_sections.length === 0) {
      return {
        classSummary: "No classes assigned to this teacher yet.",
        todaySummary: "Nothing scheduled for today.",
        atRiskStudents: [],
        ptmSuggestions: [],
      };
    }

    // Collect all unique students across the teacher's assigned classes and sections
    const studentQueries = teacher.teacher_class_sections.map(tcs => 
      prisma.students.findMany({
        where: {
          classId: tcs.classId,
          sectionId: tcs.sectionId,
          status: 'ACTIVE'
        },
        include: {
          classes: true,
          sections: true,
          attendance: {
            orderBy: { date: 'desc' },
            take: 30, // Last 30 records
          },
          marks: {
            include: {
              assignment: true
            }
          }
        }
      })
    );

    const studentGroups = await Promise.all(studentQueries);
    // Flatten and deduplicate by student ID
    const uniqueStudentsMap = new Map<string, any>();
    for (const group of studentGroups) {
      for (const student of group) {
        uniqueStudentsMap.set(student.id, student);
      }
    }
    const allStudents = Array.from(uniqueStudentsMap.values());

    if (allStudents.length === 0) {
      return {
        classSummary: "No active students found in your assigned classes.",
        todaySummary: "Nothing scheduled for today.",
        atRiskStudents: [],
        ptmSuggestions: [],
      };
    }

    // Prepare a concise dataset for LLM analysis
    const studentSummaries = allStudents.map(student => {
      const totalDays = student.attendance.length;
      const presentDays = student.attendance.filter((a: any) => a.status === 'P' || a.status === 'L').length;
      const attendancePct = totalDays > 0 ? Math.round((presentDays / totalDays) * 100) : 100;

      const marksScores = student.marks.map((m: any) => (m.score / m.assignment.maxMarks) * 100);
      const avgMark = marksScores.length > 0 
        ? Math.round(marksScores.reduce((a: number, b: number) => a + b, 0) / marksScores.length) 
        : null;

      return {
        id: student.id,
        name: student.name,
        class: `${student.classes.name} - ${student.sections.name}`,
        attendancePct,
        avgMark,
      };
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const classIds = teacher.teacher_class_sections.map(tcs => tcs.classId);
    const sectionIds = teacher.teacher_class_sections.map(tcs => tcs.sectionId);

    const [todayExams, todayAssignments, todayAttendance] = await Promise.all([
      prisma.exams.findMany({
        where: {
          classId: { in: classIds },
          sectionId: { in: sectionIds },
          examDate: { gte: today, lt: tomorrow }
        }
      }),
      prisma.assignments.findMany({
        where: {
          classId: { in: classIds },
          sectionId: { in: sectionIds },
          dueDate: { gte: today, lt: tomorrow }
        }
      }),
      prisma.attendance.findMany({
        where: {
          sectionId: { in: sectionIds },
          date: { gte: today, lt: tomorrow }
        }
      })
    ]);

    const todayStats = {
      examsCount: todayExams.length,
      assignmentsDueCount: todayAssignments.length,
      attendanceMarkedCount: todayAttendance.length,
      totalStudents: allStudents.length
    };

    const systemPrompt = `You are an educational dashboard analyzer.
Your job is to read students' statistics (attendance and marks) along with today's schedule and generate a summary report for the teacher.

You must output a strictly formatted JSON object with the following fields:
{
  "classSummary": "A concise 2-3 sentence summary of the teacher's classes' overall standing, highlighting general attendance and academic trends.",
  "todaySummary": "A concise 1-2 sentence summary of what's happening today based on the provided todayStats (e.g. 'You have 2 exams and 1 assignment due today. Attendance has been marked for 15/30 students.').",
  "atRiskStudents": [
    {
      "studentId": "the student's unique ID",
      "studentName": "the student's name",
      "reason": "1 sentence describing why they are at risk (e.g., low attendance < 80%, or low average marks < 60%)."
    }
  ],
  "ptmSuggestions": [
    {
      "studentId": "the student's unique ID",
      "studentName": "the student's name",
      "reason": "1 sentence describing why a Parent-Teacher Meeting is suggested."
    }
  ]
}

Here are the students' details:
${JSON.stringify(studentSummaries, null, 2)}

Here are today's stats:
${JSON.stringify(todayStats, null, 2)}

Instructions:
- Keep the number of "atRiskStudents" and "ptmSuggestions" highly selective (only pick the students who actually have issues: e.g. attendance < 80% or marks average < 60%).
- Max 5 students for each list.
- Return ONLY the raw JSON object. No markdown formatting or extra text.`;

    const startTime = Date.now();
    const response = await llm.invoke([new SystemMessage(systemPrompt)], {
      response_format: { type: "json_object" }
    });
    const endTime = Date.now();

    const contentStr = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);

    // @ts-ignore
    prisma.ai_logs.create({
      data: {
        prompt: JSON.stringify([{ role: 'system', content: systemPrompt }]),
        response: contentStr,
        model: "gpt-4o-mini",
        timingMs: endTime - startTime,
        functionName: "generateTeacherDashboardInsights",
      }
    }).catch((e: any) => console.error("Failed to log AI call:", e));

    return JSON.parse(contentStr) as TeacherInsights;
  } catch (err) {
    console.error('[TeacherInsightsWorkflow] generateTeacherDashboardInsights failed:', err);
    return {
      classSummary: "Unable to analyze student data at this time.",
      todaySummary: "Unable to load today's schedule.",
      atRiskStudents: [],
      ptmSuggestions: [],
    };
  }
}

// ─────────────────────────────────────────────────────────────
// Class-level AI summary (one LLM call, reads cached DB reports)
// ─────────────────────────────────────────────────────────────

export interface ClassSummaryResult {
  summary: string;
  actionItems: string[];
  ptmRecommended: boolean;
  stats: {
    totalStudents: number;
    averageAttendancePct: number;
    atRiskCount: number;           // risk score > 60
    averageMarksPct: number;
    pendingFeesCount: number;
  };
}

/**
 * Generates an AI class-health summary for a teacher by reading ONLY cached ai_reports.
 * One LLM call total — no per-student LLM invocations.
 *
 * @param teacherId  - used for access-check logging only (not DB filter here)
 * @param classId    - Prisma classId
 * @param sectionId  - Prisma sectionId
 */
export async function generateClassSummary(
  teacherId: string,
  classId: string,
  sectionId: string,
): Promise<ClassSummaryResult> {
  // ── 1. Fetch all active students in the class/section ──────────────────
  const students = await prisma.students.findMany({
    where: { classId, sectionId, status: 'ACTIVE' },
    select: { id: true, name: true },
  });

  if (students.length === 0) {
    return {
      summary: 'No active students found in this class and section.',
      actionItems: [],
      ptmRecommended: false,
      stats: { totalStudents: 0, averageAttendancePct: 0, atRiskCount: 0, averageMarksPct: 0, pendingFeesCount: 0 },
    };
  }

  const studentIds = students.map((s) => s.id);

  // ── 2. Read cached ai_reports (DASHBOARD_INSIGHTS + RISK_ANALYSIS) ──────
  //    One batched query per type — no per-student queries, no LLM calls here.
  const [dashboardReports, riskReports] = await Promise.all([
    prisma.ai_reports.findMany({
      where: { studentId: { in: studentIds }, type: 'DASHBOARD_INSIGHTS' },
      orderBy: { generatedAt: 'desc' },
      distinct: ['studentId'],   // latest per student
      select: { studentId: true, metadata: true },
    }),
    prisma.ai_reports.findMany({
      where: { studentId: { in: studentIds }, type: 'RISK_ANALYSIS' },
      orderBy: { generatedAt: 'desc' },
      distinct: ['studentId'],
      select: { studentId: true, metadata: true },
    }),
  ]);

  // Index by studentId for O(1) lookups
  const dashMap = new Map(
    dashboardReports.map((r) => [r.studentId, r.metadata as any]),
  );
  const riskMap = new Map(
    riskReports.map((r) => [r.studentId, r.metadata as any]),
  );

  // ── 3. Compute aggregate stats (pure arithmetic — no LLM) ───────────────
  let totalAttendancePct = 0;
  let attendanceCount = 0;
  let totalMarksPct = 0;
  let marksCount = 0;
  let atRiskCount = 0;

  for (const student of students) {
    const dash = dashMap.get(student.id);
    const risk = riskMap.get(student.id);

    // Attendance — stored in DASHBOARD_INSIGHTS metadata
    const attPct =
      dash?.percentage ??
      dash?.attendanceAnalysis?.percentage ??
      null;
    if (typeof attPct === 'number') {
      totalAttendancePct += attPct;
      attendanceCount++;
    }

    // Marks average — stored in DASHBOARD_INSIGHTS metadata
    const marksPct =
      dash?.gpa ? (dash.gpa / 4) * 100 : // fallback if only gpa exists
      dash?.averageMarks ??
      dash?.academicAnalysis?.averageMarks ??
      null;
    if (typeof marksPct === 'number') {
      totalMarksPct += marksPct;
      marksCount++;
    }

    // At-risk: risk score > 60
    const riskScore =
      risk?.score ??
      risk?.riskScore?.score ??
      null;
    if (typeof riskScore === 'number' && riskScore > 60) {
      atRiskCount++;
    }
  }

  // Pending fees — batch query across all students in one shot
  const pendingFeeRows = await prisma.student_fees.findMany({
    where: {
      studentId: { in: studentIds },
      pendingAmount: { gt: 0 },
    },
    distinct: ['studentId'],
    select: { studentId: true },
  });
  const pendingFeesCount = pendingFeeRows.length;

  const averageAttendancePct =
    attendanceCount > 0 ? Math.round(totalAttendancePct / attendanceCount) : 0;
  const averageMarksPct =
    marksCount > 0 ? Math.round(totalMarksPct / marksCount) : 0;

  const stats = {
    totalStudents: students.length,
    averageAttendancePct,
    atRiskCount,
    averageMarksPct,
    pendingFeesCount,
  };

  // ── 4. One LLM call with aggregated context ─────────────────────────────
  const systemPrompt = `You are an educational analytics assistant helping a class teacher understand their class health at a glance.

Class Statistics:
- Total students: \${stats.totalStudents}
- Average attendance: \${stats.averageAttendancePct}%
- Students with risk score > 60 (high/critical): \${stats.atRiskCount} of \${stats.totalStudents}
- Average marks across all subjects: \${stats.averageMarksPct}%
- Students with pending fee dues: \${stats.pendingFeesCount}

Based on these statistics, respond with a JSON object in exactly this structure:
{
  "summary": "3 sentences describing the overall class health, highlighting attendance trends, academic performance, and any concerning patterns.",
  "actionItems": ["Action item 1 for this week.", "Action item 2 for this week."],
  "ptmRecommended": true
}

Rules:
- Keep the summary factual and teacher-facing (not parent-facing).
- actionItems must be concrete, specific, and limited to exactly 2 items.
- ptmRecommended should be true if risk count > 20% of students OR average attendance < 80% OR average marks < 55%.
- Return ONLY the raw JSON object, no markdown.`;

  try {
    const startTime = Date.now();
    const response = await llm.invoke([new SystemMessage(systemPrompt)], {
      response_format: { type: 'json_object' },
    });
    const timingMs = Date.now() - startTime;

    const contentStr =
      typeof response.content === 'string'
        ? response.content
        : JSON.stringify(response.content);

    const parsed = JSON.parse(contentStr) as {
      summary: string;
      actionItems: string[];
      ptmRecommended: boolean;
    };

    // Fire-and-forget AI log
    prisma.ai_logs
      .create({
        data: {
          prompt: JSON.stringify([{ role: 'system', content: systemPrompt }]),
          response: contentStr,
          model: 'llama-3.1-8b-instant',
          timingMs,
          functionName: 'generateClassSummary',
        },
      })
      .catch((e: any) => console.error('[ClassSummary] Failed to log AI call:', e));

    return {
      summary: parsed.summary ?? 'Summary unavailable.',
      actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems.slice(0, 2) : [],
      ptmRecommended: Boolean(parsed.ptmRecommended),
      stats,
    };
  } catch (llmErr) {
    console.error('[ClassSummary] LLM call failed:', llmErr);
    // Return stats-only fallback without an LLM summary
    return {
      summary: `Class has ${stats.totalStudents} students. Average attendance: ${stats.averageAttendancePct}%. Average marks: ${stats.averageMarksPct}%.`,
      actionItems: [
        stats.atRiskCount > 0 ? `Follow up with ${stats.atRiskCount} at-risk students.` : 'Maintain current engagement levels.',
        stats.pendingFeesCount > 0 ? `Remind ${stats.pendingFeesCount} families about pending fees.` : 'Fee collection is up to date.',
      ],
      ptmRecommended:
        stats.atRiskCount / stats.totalStudents > 0.2 ||
        stats.averageAttendancePct < 80 ||
        stats.averageMarksPct < 55,
      stats,
    };
  }
}
