import type { NextFunction, Request, Response } from "express";
import { prisma } from "../../../database";
import { notificationService } from "../../../services/notification-service";
import { AppError } from "../../../utils/app-error";
import { sendSuccess } from "../../../utils/response";
import {
	bulkAttendanceSchema,
	createAnnouncementSchema,
	createAssignmentSchema,
	createExamSchema,
	submitResultsSchema,
	submitMarksSchema,
	submitRemarkSchema,
	createPtmSchema,
	updateProfileSchema,
	updateAssignmentSchema,
} from "../schemas/teacher-schemas";
import { teacherService } from "../services/teacher-service";

export async function getTeacherDashboard(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) {
			return res.status(401).json({ error: "Unauthorized" });
		}

		const data = await teacherService.getDashboardData(userId);
		return sendSuccess(res, data, "Teacher dashboard retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function getTeacherStudents(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { classId, sectionId, date } = req.query;
		if (!classId || !sectionId) {
			return next(new AppError("classId and sectionId are required", 400));
		}

		const dateStr = date ? String(date) : new Date().toISOString().split("T")[0];

		const students = await teacherService.getStudentsForSection(
			userId,
			String(classId),
			String(sectionId),
			dateStr
		);

		return sendSuccess(res, students, "Students retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function submitBulkAttendance(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) {
			return res.status(401).json({ error: "Unauthorized" });
		}

		const parsed = bulkAttendanceSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const result = await teacherService.submitBulkAttendance(userId, parsed.data);
		return sendSuccess(res, result, "Attendance submitted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function createAnnouncement(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parsed = createAnnouncementSchema.safeParse(req.body);
		if (!parsed.success)
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));

		const result = await teacherService.createAnnouncement(userId, parsed.data);
		return sendSuccess(res, result, "Announcement created successfully");
	} catch (error) {
		return next(error);
	}
}

export async function createAssignment(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parsed = createAssignmentSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const result = await teacherService.createAssignment(userId, parsed.data);
		return sendSuccess(res, result, "Assignment created successfully");
	} catch (error) {
		return next(error);
	}
}

export async function getTeacherAssignments(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const assignments = await teacherService.getAssignments(userId);
		return sendSuccess(res, assignments, "Assignments retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function updateTeacherAssignment(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid assignment ID", 400));
		}
		const parsed = updateAssignmentSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const result = await teacherService.updateAssignment(userId, id, parsed.data);
		return sendSuccess(res, result, "Assignment updated successfully");
	} catch (error) {
		return next(error);
	}
}

export async function deleteTeacherAssignment(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid assignment ID", 400));
		}
		await teacherService.deleteAssignment(userId, id);
		return sendSuccess(res, null, "Assignment deleted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function submitMarks(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parsed = submitMarksSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const result = await teacherService.submitMarks(userId, parsed.data);
		return sendSuccess(res, result, "Marks submitted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function submitRemark(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parsed = submitRemarkSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const result = await teacherService.submitRemark(userId, parsed.data);
		return sendSuccess(res, result, "Remark submitted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function updateTeacherRemark(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid remark ID", 400));
		}
		
		const { status, remark } = req.body;
		
		const result = await teacherService.updateRemark(userId, id, { status, remark });
		return sendSuccess(res, result, "Remark updated successfully");
	} catch (error) {
		return next(error);
	}
}

export async function getTeacherRemarks(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const remarks = await teacherService.getRemarks(userId);
		return sendSuccess(res, remarks, "Remarks retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function deleteTeacherRemark(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid remark ID", 400));
		}
		await teacherService.deleteRemark(userId, id);
		return sendSuccess(res, null, "Remark deleted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function getPtmRequests(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const result = await teacherService.getPtmRequests(userId);
		return sendSuccess(res, result, "PTM requests retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function createPtm(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parsed = createPtmSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const result = await teacherService.createPtm(userId, parsed.data);
		return sendSuccess(res, result, "PTM meeting scheduled successfully");
	} catch (error) {
		return next(error);
	}
}

export async function updatePtmStatus(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid PTM ID", 400));
		}
		const { status } = req.body;
		if (!status) return next(new AppError("Status is required", 400));

		const result = await teacherService.updatePtmStatus(userId, id, status);
		return sendSuccess(res, result, "PTM status updated successfully");
	} catch (error) {
		return next(error);
	}
}

export async function deleteTeacherPtm(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid PTM ID", 400));
		}

		await teacherService.deletePtm(userId, id);
		return sendSuccess(res, null, "PTM booking deleted successfully");
	} catch (error) {
		return next(error);
	}
}

// Exams
export async function getTeacherExams(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const exams = await teacherService.getExams(userId);
		return sendSuccess(res, exams, "Exams retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function createTeacherExam(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parsed = createExamSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const result = await teacherService.createExam(userId, parsed.data);
		return sendSuccess(res, result, "Exam created successfully");
	} catch (error) {
		return next(error);
	}
}

export async function deleteExam(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid exam ID", 400));
		}
		await teacherService.deleteExam(userId, id);
		return sendSuccess(res, null, "Exam deleted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function submitExamResults(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parsed = submitResultsSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const result = await teacherService.submitExamResults(userId, parsed.data);
		return sendSuccess(res, result, "Exam results published successfully");
	} catch (error) {
		return next(error);
	}
}

// Notifications
export async function getTeacherNotifications(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const notifications = await notificationService.getUserNotifications(userId);
		return sendSuccess(res, notifications, "Notifications retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function getTeacherUnreadCount(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const count = await notificationService.getUserUnreadCount(userId);
		return sendSuccess(res, { unreadCount: count }, "Unread count retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function markTeacherNotificationAsRead(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		const notificationId = req.params.notificationId as string;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const notification = await notificationService.markUserNotificationAsRead(notificationId, userId);
		return sendSuccess(res, notification, "Notification marked as read");
	} catch (error) {
		return next(error);
	}
}

export async function markAllTeacherNotificationsAsRead(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const result = await notificationService.markAllUserNotificationsAsRead(userId);
		return sendSuccess(res, result, "All notifications marked as read");
	} catch (error) {
		return next(error);
	}
}

// Profile
export async function getTeacherProfile(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const teacher = await prisma.teachers.findUnique({
			where: { userId },
			include: { user: true }
		});
		return sendSuccess(res, teacher, "Teacher profile retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function updateTeacherProfile(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parsed = updateProfileSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const result = await teacherService.updateProfile(userId, parsed.data);
		return sendSuccess(res, result, "Profile updated successfully");
	} catch (error) {
		return next(error);
	}
}

// Base64 Syllabus PDF upload
export async function uploadSyllabusPdf(req: Request, res: Response, next: NextFunction) {
	try {
		const fs = require("fs");
		const path = require("path");

		const { fileName, fileType, fileData } = req.body;
		if (!fileName || !fileData) {
			return next(new AppError("fileName and fileData are required", 400));
		}

		const uploadsDir = path.join(process.cwd(), "uploads");
		if (!fs.existsSync(uploadsDir)) {
			fs.mkdirSync(uploadsDir, { recursive: true });
		}

		const cleanFileName = `syllabus-${Date.now()}-${fileName.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`;
		const filePath = path.join(uploadsDir, cleanFileName);

		const buffer = Buffer.from(fileData, "base64");
		fs.writeFileSync(filePath, buffer);

		const fileUrl = `/uploads/${cleanFileName}`;
		return sendSuccess(res, { fileUrl }, "File uploaded successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * List teacher complaints (Teacher only)
 */
export async function listTeacherComplaints(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) return next(new AppError("Teacher profile not found", 404));

		const complaints = await prisma.complaints.findMany({
			where: { teacherId: teacher.id },
			include: {
				parent: {
					include: { user: { select: { name: true } } }
				},
				replies: {
					include: {
						user: { select: { name: true, role: true } },
					},
					orderBy: { createdAt: "asc" }
				}
			},
			orderBy: { createdAt: "desc" }
		});

		return sendSuccess(res, complaints, "Complaints retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function teacherReplyToComplaint(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { complaintId } = req.params;
		if (typeof complaintId !== "string") {
			return next(new AppError("Invalid complaint ID", 400));
		}
		const { message } = req.body;

		const reply = await prisma.complaint_replies.create({
			data: {
				complaintId,
				userId,
				message
			},
			include: {
				user: { select: { name: true, role: true } }
			}
		});

		// Notify parent that teacher replied (non-blocking)
		Promise.resolve().then(async () => {
			try {
				const complaint = await prisma.complaints.findUnique({
					where: { id: complaintId },
					include: { parent: { include: { user: true } } },
				});
				if (complaint?.parent?.user) {
					await notificationService.dispatch({
						userId: complaint.parent.user.id,
						title: "Teacher Replied on Grievance",
						message: `Teacher ${reply.user?.name || ""} replied to complaint: ${complaint.subject}`,
						type: "COMPLAINT_REPLY",
					});
				}
			} catch (err) {
				console.error("Failed to notify parent of complaint reply:", err);
			}
		});

		return sendSuccess(res, reply, "Reply posted successfully");
	} catch (error) {
		return next(error);
	}
}
export async function updateTeacherComplaintStatus(req: Request, res: Response, next: NextFunction) {
	try {
		const { complaintId } = req.params;
		if (typeof complaintId !== "string") {
			return next(new AppError("Invalid complaint ID", 400));
		}
		const { status } = req.body;

		const complaint = await prisma.complaints.update({
			where: { id: complaintId },
			data: { status }
		});

		return sendSuccess(res, complaint, "Complaint status updated successfully");
	} catch (error) {
		return next(error);
	}
}

export async function uploadAttendanceExcel(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { sectionId, date, csvText } = req.body;
		if (!sectionId || !date || !csvText) {
			return next(new AppError("sectionId, date and csvText are required", 400));
		}

		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const dateObj = new Date(date);

		const lines = csvText.split("\n").map((l: string) => l.trim()).filter(Boolean);
		let updatedCount = 0;

		for (const line of lines) {
			const parts = line.split(",");
			if (parts.length < 2) continue;
			const rollOrAdm = parts[0].trim();
			const status = parts[1].trim();

			// Find student
			const student = await prisma.students.findFirst({
				where: {
					sectionId,
					OR: [
						{ rollNumber: rollOrAdm },
						{ admissionNumber: rollOrAdm }
					]
				}
			});

			if (student) {
				await prisma.attendance.upsert({
					where: {
						studentId_date: { studentId: student.id, date: dateObj }
					},
					update: { status, markedByTeacher: teacher.id },
					create: { studentId: student.id, sectionId, date: dateObj, status, markedByTeacher: teacher.id }
				});
				updatedCount++;

				// Send notification for Absent or Late statuses (non-blocking)
				if (status === "A" || status === "L" || status === "Absent" || status === "Late") {
					Promise.resolve().then(async () => {
						try {
							const fullStudent = await prisma.students.findUnique({
								where: { id: student.id },
								include: { parent: { include: { user: true } } }
							});
							if (fullStudent?.parent?.user) {
								const statusText = (status === "A" || status === "Absent") ? "Absent" : "Late";
								await notificationService.dispatch({
									userId: fullStudent.parent.user.id,
									title: `Attendance Alert: ${statusText}`,
									message: `${fullStudent.name} was marked ${statusText} on ${date}.`,
									type: "ATTENDANCE_MARKED"
								});
							}
						} catch (err) {
							console.error("Failed to notify parent of absent/late student:", err);
						}
					});
				}
			}
		}

		return sendSuccess(res, { updatedCount }, `Attendance parsed successfully. ${updatedCount} records marked.`);
	} catch (error) {
		return next(error);
	}
}

export async function uploadExamResultsExcel(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { examId } = req.params;
		const { csvText } = req.body;
		if (typeof examId !== "string" || !csvText) {
			return next(new AppError("examId and csvText are required", 400));
		}

		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const exam = await prisma.exams.findUnique({ where: { id: examId } });
		if (!exam) throw new AppError("Examination not found", 404);

		const lines = csvText.split("\n").map((l: string) => l.trim()).filter(Boolean);
		let updatedCount = 0;

		const getGrade = (score: number, max: number): string => {
			const p = (score / max) * 100;
			if (p >= 90) return "A+";
			if (p >= 75) return "A";
			if (p >= 60) return "B";
			if (p >= 45) return "C";
			if (p >= 33) return "D";
			return "F";
		};

		for (const line of lines) {
			const parts = line.split(",");
			if (parts.length < 2) continue;
			const rollOrAdm = parts[0].trim();
			const marksStr = parts[1].trim();
			const scoreVal = parseFloat(marksStr);

			if (isNaN(scoreVal)) continue;

			// Find student
			const student = await prisma.students.findFirst({
				where: {
					classId: exam.classId,
					sectionId: exam.sectionId,
					OR: [
						{ rollNumber: rollOrAdm },
						{ admissionNumber: rollOrAdm }
					]
				}
			});

			if (student) {
				const grade = getGrade(scoreVal, exam.maxMarks);
				await prisma.exam_results.upsert({
					where: {
						examId_studentId: { examId, studentId: student.id }
					},
					update: { marks: scoreVal, grade },
					create: { examId, studentId: student.id, marks: scoreVal, grade }
				});
				updatedCount++;

				// Send notification to parent (non-blocking)
				Promise.resolve().then(async () => {
					try {
						const fullStudent = await prisma.students.findUnique({
							where: { id: student.id },
							include: { parent: { include: { user: true } } }
						});
						if (fullStudent?.parent?.user) {
							const subject = await prisma.subjects.findFirst({ where: { id: exam.subjectId } });
							await notificationService.dispatch({
								userId: fullStudent.parent.user.id,
								title: `Exam Marks Published: ${exam.name}`,
								message: `${fullStudent.name} obtained ${scoreVal}/${exam.maxMarks} (${grade}) in ${subject?.name || "Subject"} for ${exam.name}.`,
								type: "EXAM_MARKS_PUBLISHED"
							});
						}
					} catch (err) {
						console.error("Failed to notify parent of exam results:", err);
					}
				});
			}
		}

		return sendSuccess(res, { updatedCount }, `Results parsed successfully. ${updatedCount} records marked.`);
	} catch (error) {
		return next(error);
	}
}

export async function raiseTeacherComplaint(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const teacher = await prisma.teachers.findUnique({
			where: { userId },
			include: { user: true }
		});
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const { subject, description, priority } = req.body;
		if (!subject || !description) {
			return next(new AppError("subject and description are required", 400));
		}

		const complaint = await prisma.complaints.create({
			data: {
				teacherId: teacher.id,
				parentId: undefined,
				complaintType: "TEACHER_TO_ADMIN",
				subject,
				description,
				priority: priority || "LOW",
				status: "OPEN"
			}
		});

		// Notify all admins of new complaint (non-blocking)
		Promise.resolve().then(async () => {
			try {
				const admins = await prisma.user.findMany({
					where: { role: "ADMIN" }
				});
				const teacherName = teacher.user?.name || "a teacher";
				for (const admin of admins) {
					await notificationService.dispatch({
						userId: admin.id,
						title: "New Teacher Complaint",
						message: `New complaint raised by ${teacherName}. Subject: ${subject}`,
						type: "COMPLAINT_RAISED",
					});
				}
			} catch (err) {
				console.error("Failed to notify admins of teacher complaint:", err);
			}
		});

		return sendSuccess(res, complaint, "Complaint submitted to administration successfully", 201);
	} catch (error) {
		return next(error);
	}
}

// Teacher Documents (admin-uploaded, filtered by teacher's subjects/classes)
export async function getTeacherDocuments(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const documents = await teacherService.getRelevantDocuments(userId);
		return sendSuccess(res, documents, "Documents retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

// Update syllabus on an existing exam
export async function updateExamSyllabus(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const examId = req.params.examId as string;
		const syllabusUrl = req.body.syllabusUrl as string | undefined;
		const syllabusText = req.body.syllabusText as string | undefined;
		if (!examId || (!syllabusUrl && !syllabusText)) {
			return next(new AppError("examId and either syllabusUrl or syllabusText are required", 400));
		}

		const result = await teacherService.updateExamSyllabus(userId, examId, syllabusUrl, syllabusText);
		return sendSuccess(res, result, "Syllabus updated successfully");
	} catch (error) {
		return next(error);
	}
}
