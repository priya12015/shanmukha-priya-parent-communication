import { z } from "zod";

export const markAttendanceSchema = z.object({
	studentId: z.string().min(1, "Student ID is required"),
	date: z.string().min(1, "Date is required (YYYY-MM-DD)"),
	status: z.enum(["P", "A", "L"]),
});

export const bulkAttendanceSchema = z.object({
	sectionId: z.string().min(1, "Section ID is required"),
	date: z.string().min(1, "Date is required (YYYY-MM-DD)"),
	records: z.array(
		z.object({
			studentId: z.string().min(1, "Student ID is required"),
			status: z.enum(["P", "A", "L"]),
		}),
	),
});

export type MarkAttendanceInput = z.infer<typeof markAttendanceSchema>;
export type BulkAttendanceInput = z.infer<typeof bulkAttendanceSchema>;

export const createAnnouncementSchema = z.object({
	title: z.string().min(1, "Title is required"),
	content: z.string().min(1, "Content is required"),
	classId: z.string().optional(),
	sectionId: z.string().optional(),
});

export const createAssignmentSchema = z.object({
	title: z.string().min(1, "Title is required"),
	description: z.string().optional(),
	dueDate: z.string().min(1, "Due date is required"),
	maxMarks: z.number().optional(),
	classId: z.string().min(1, "Class is required"),
	sectionId: z.string().min(1, "Section is required"),
	subjectId: z.string().min(1, "Subject is required"),
	type: z.string().optional(),
	attachmentUrl: z.string().optional(),
});

export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;
export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;

export const submitMarksSchema = z.object({
	assignmentId: z.string().min(1, "Assignment ID is required"),
	subjectId: z.string().min(1, "Subject ID is required"),
	records: z.array(
		z.object({
			studentId: z.string().min(1, "Student ID is required"),
			marksObtained: z.number(),
		}),
	),
});

export const submitRemarkSchema = z.object({
	studentId: z.string().min(1, "Student ID is required"),
	remark: z.string().min(1, "Remark is required"),
	priority: z.string().optional(),
});

export type SubmitMarksInput = z.infer<typeof submitMarksSchema>;
export type SubmitRemarkInput = z.infer<typeof submitRemarkSchema>;

export const createExamSchema = z.object({
	name: z.string().min(1, "Exam name is required"),
	subjectId: z.string().min(1, "Subject ID is required"),
	classId: z.string().min(1, "Class ID is required"),
	sectionId: z.string().min(1, "Section ID is required"),
	examDate: z.string().min(1, "Exam date is required"),
	maxMarks: z.number().min(1, "Maximum marks is required"),
	syllabusUrl: z.string().optional(),
	syllabusText: z.string().optional(),
});

export const submitResultsSchema = z.object({
	examId: z.string().min(1, "Exam ID is required"),
	records: z.array(
		z.object({
			studentId: z.string().min(1, "Student ID is required"),
			marks: z.number(),
			grade: z.string().optional(),
		}),
	),
});

export const createPtmSchema = z.object({
	studentId: z.string().min(1, "Student ID is required"),
	bookingTime: z.string().min(1, "Booking date & time is required"),
	durationMinutes: z.number().optional().default(15),
	notes: z.string().optional(),
});

export const updateProfileSchema = z.object({
	name: z.string().min(2, "Name must be at least 2 characters"),
	email: z.string().email("Invalid email address"),
	phone: z.string().regex(/^\d{10}$/, "Phone number must be exactly 10 digits"),
	designation: z.string().optional(),
});

export const updateAssignmentSchema = z.object({
	title: z.string().optional(),
	description: z.string().optional(),
	dueDate: z.string().optional(),
	maxMarks: z.number().optional(),
	classId: z.string().optional(),
	sectionId: z.string().optional(),
	subjectId: z.string().optional(),
	type: z.string().optional(),
	attachmentUrl: z.string().optional(),
});

export type CreateExamInput = z.infer<typeof createExamSchema>;
export type SubmitResultsInput = z.infer<typeof submitResultsSchema>;
export type CreatePtmInput = z.infer<typeof createPtmSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;
