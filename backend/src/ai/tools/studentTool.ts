/**
 * Step 2 — Database Tool
 * Pure async functions that read the database for a given student.
 * These are the single source of truth for all AI data access.
 * No AI logic here — just Prisma queries.
 */

import { prisma } from '@/database';

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export interface StudentProfile {
  id: string;
  name: string;
  rollNumber: string | null;
  admissionNumber: string | null;
  dob: Date | null;
  gender: string | null;
  bloodGroup: string | null;
  address: string | null;
  className: string;
  sectionName: string;
  parentName: string;
  parentEmail: string;
  parentPhone: string | null;
  parentId: string;
  parentUserId: string;
}

export interface AttendanceRecord {
  date: Date;
  status: string; // "P" | "A" | "L"
}

export interface MarkRecord {
  score: number;
  assignment: {
    title: string;
    maxMarks: number;
    subject: { name: string };
    dueDate: Date;
    type: string;
  };
}

export interface RemarkRecord {
  teacherName: string;
  remark: string;
  priority: string;
  createdAt: Date;
}

export interface AssignmentRecord {
  id: string;
  title: string;
  subjectName: string;
  dueDate: Date;
  maxMarks: number;
  type: string;
}

export interface FeeRecord {
  totalFee: number;
  paidAmount: number;
  pendingAmount: number;
  status: string;
  breakdown: any;
  payments: {
    amount: number;
    paymentMode: string;
    paymentDate: Date;
    receiptNumber: string;
  }[];
}

// ─────────────────────────────────────────────
// Functions
// ─────────────────────────────────────────────

/**
 * Full student profile including class, section, parent details.
 */
export async function getStudentProfile(studentId: string): Promise<StudentProfile | null> {
  const student = await prisma.students.findUnique({
    where: { id: studentId },
    include: {
      classes: true,
      sections: true,
      parent: {
        include: {
          user: {
            select: { name: true, email: true, phoneNumber: true },
          },
        },
      },
    },
  });

  if (!student) return null;

  return {
    id: student.id,
    name: student.name,
    rollNumber: student.rollNumber,
    admissionNumber: student.admissionNumber,
    dob: student.dob,
    gender: student.gender,
    bloodGroup: student.bloodGroup,
    address: student.address,
    className: student.classes.name,
    sectionName: student.sections.name,
    parentName: student.parent.user.name,
    parentEmail: student.parent.user.email,
    parentPhone: student.parent.user.phoneNumber ?? null,
    parentId: student.parentId,
    parentUserId: student.parent.userId,
  };
}

/**
 * All attendance records for a student, optionally filtered by date range.
 */
export async function getStudentAttendance(
  studentId: string,
  from?: Date,
  to?: Date,
): Promise<AttendanceRecord[]> {
  const records = await prisma.attendance.findMany({
    where: {
      studentId,
      ...(from || to
        ? {
            date: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
    },
    orderBy: { date: 'asc' },
  });

  return records.map((r) => ({
    date: r.date,
    status: r.status,
  }));
}

/**
 * All assignment marks for a student with subject and assignment info.
 */
export async function getStudentMarks(studentId: string): Promise<MarkRecord[]> {
  const marks = await prisma.marks.findMany({
    where: { studentId },
    include: {
      assignment: {
        include: {
          subject: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return marks.map((m) => ({
    score: m.score,
    assignment: {
      title: m.assignment.title,
      maxMarks: m.assignment.maxMarks,
      subject: { name: m.assignment.subject.name },
      dueDate: m.assignment.dueDate,
      type: m.assignment.type,
    },
  }));
}

/**
 * All teacher remarks for a student, sorted newest first.
 */
export async function getTeacherRemarks(studentId: string): Promise<RemarkRecord[]> {
  const remarks = await prisma.teacher_remarks.findMany({
    where: { studentId },
    include: {
      teacher: {
        include: { user: { select: { name: true } } },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return remarks.map((r) => ({
    teacherName: r.teacher.user.name,
    remark: r.remark,
    priority: r.priority,
    createdAt: r.createdAt,
  }));
}

/**
 * Pending assignments — in the student's class/section with no marks submitted yet.
 * Only returns assignments with dueDate >= today.
 */
export async function getPendingAssignments(studentId: string): Promise<AssignmentRecord[]> {
  // First get student's classId + sectionId
  const student = await prisma.students.findUnique({
    where: { id: studentId },
    select: { classId: true, sectionId: true },
  });
  if (!student) return [];

  // Get all submitted assignment IDs for this student
  const submitted = await prisma.marks.findMany({
    where: { studentId },
    select: { assignmentId: true },
  });
  const submittedIds = submitted.map((s) => s.assignmentId);

  // Assignments in same class/section, due today or later, not yet submitted
  const assignments = await prisma.assignments.findMany({
    where: {
      classId: student.classId,
      sectionId: student.sectionId,
      dueDate: { gte: new Date() },
      id: { notIn: submittedIds.length > 0 ? submittedIds : ['__none__'] },
    },
    include: {
      subject: { select: { name: true } },
    },
    orderBy: { dueDate: 'asc' },
  });

  return assignments.map((a) => ({
    id: a.id,
    title: a.title,
    subjectName: a.subject.name,
    dueDate: a.dueDate,
    maxMarks: a.maxMarks,
    type: a.type,
  }));
}

/**
 * Student fee details including all payment history.
 */
export async function getStudentFees(studentId: string): Promise<FeeRecord[]> {
  const fees = await prisma.student_fees.findMany({
    where: { studentId },
    include: {
      fee_payments: {
        orderBy: { paymentDate: 'desc' },
      },
    },
  });

  return fees.map((f) => ({
    totalFee: f.totalFee,
    paidAmount: f.paidAmount,
    pendingAmount: f.pendingAmount,
    status: f.status,
    breakdown: f.breakdown,
    payments: f.fee_payments.map((p) => ({
      amount: p.amount,
      paymentMode: p.paymentMode,
      paymentDate: p.paymentDate,
      receiptNumber: p.receiptNumber,
    })),
  }));
}

/**
 * Exam results for a student, joined with exam and subject info.
 */
export async function getExamResults(studentId: string) {
  const results = await prisma.exam_results.findMany({
    where: { studentId },
    include: {
      exam: {
        include: {
          subject: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return results.map((r) => ({
    examName: r.exam.name,
    subjectName: r.exam.subject.name,
    marks: r.marks,
    maxMarks: r.exam.maxMarks,
    grade: r.grade,
    examDate: r.exam.examDate,
  }));
}

export async function getUpcomingCalendarEvents(studentId: string) {
  const profile = await getStudentProfile(studentId);
  if (!profile) return [];

  const className = profile.className || 'ALL';
  const events = await prisma.calendar_events.findMany({
    where: {
      status: 'APPROVED',
      startDate: { gte: new Date() },
      OR: [
        { applicableClasses: { has: 'ALL' } },
        { applicableClasses: { has: className } },
      ],
    },
    orderBy: { startDate: 'asc' },
    take: 5,
  });

  return events.map((e: any) => ({
    title: e.title,
    description: e.description,
    eventType: e.eventType,
    startDate: e.startDate,
    endDate: e.endDate,
  }));
}

export async function getUpcomingExams(studentId: string) {
  const student = await prisma.students.findUnique({
    where: { id: studentId },
    select: { classId: true }
  });
  if (!student) return [];

  const exams = await prisma.exams.findMany({
    where: {
      classId: student.classId,
      examDate: { gte: new Date() },
    },
    orderBy: { examDate: 'asc' },
    take: 5,
  });

  return exams.map((e: any) => ({
    id: e.id,
    name: e.name,
    examDate: e.examDate,
    maxMarks: e.maxMarks,
  }));
}

/**
 * Fetch ALL student data in one call — used by the AI workflow.
 */
export async function getAllStudentData(studentId: string) {
  const [profile, attendance, marks, remarks, pendingAssignments, fees, examResults, feeDeadlines, upcomingExams, calendarEvents] =
    await Promise.all([
      getStudentProfile(studentId),
      getStudentAttendance(studentId),
      getStudentMarks(studentId),
      getTeacherRemarks(studentId),
      getPendingAssignments(studentId),
      getStudentFees(studentId),
      getExamResults(studentId),
      prisma.fee_deadlines.findMany({
        where: {
          OR: [
            { className: 'ALL' },
            { className: 'ALL' } // Fallback, will be overridden below if profile exists
          ]
        }
      }),
      getUpcomingExams(studentId),
      getUpcomingCalendarEvents(studentId),
    ]);

  // Adjust feeDeadlines query dynamically with student class name if profile exists
  let filteredFeeDeadlines = feeDeadlines;
  if (profile?.className) {
    filteredFeeDeadlines = await prisma.fee_deadlines.findMany({
      where: {
        OR: [
          { className: 'ALL' },
          { className: profile.className }
        ]
      }
    });
  }

  return {
    profile,
    attendance,
    marks,
    remarks,
    pendingAssignments,
    fees,
    feeDeadlines: filteredFeeDeadlines,
    examResults,
    upcomingExams,
    calendarEvents,
  };
}
