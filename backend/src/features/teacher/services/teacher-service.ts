import { prisma } from "../../../database";
import { AssignmentType, RemarkStatus, PTMStatus } from "@prisma/client";
import { notificationService } from "../../../services/notification-service";
import { AppError } from "../../../utils/app-error";
import { runAgentOrchestrator } from "../../../ai/agents/agentOrchestrator";
import type {
	BulkAttendanceInput,
	CreateAnnouncementInput,
	CreateAssignmentInput,
	CreateExamInput,
	SubmitResultsInput,
	CreatePtmInput,
	UpdateProfileInput,
	UpdateAssignmentInput,
} from "../schemas/teacher-schemas";

export class TeacherService {
	public async getDashboardData(userId: string) {
		const teacher = (await prisma.teachers.findUnique({
			where: { userId },
			include: {
				teacher_class_sections: {
					include: {
						class: {
							include: {
								sections: {
									include: {
										students: {
											include: {
												attendance: {
													orderBy: { date: "desc" },
													take: 5,
												},
											},
										},
									},
								},
							},
						},
						section: true,
						subject: true,
					},
				},
			},
		})) as any;

		if (!teacher) {
			throw new AppError("Teacher profile not found", 404);
		}

		// Compute backend stats
		let totalStudents = 0;
		let markedToday = 0;
		let presentCount = 0;
		let lateCount = 0;

		const todayStr = new Date().toISOString().split("T")[0];

		// Calculate metrics
		teacher.teacher_class_sections.forEach((tcs: any) => {
			tcs.class.sections.forEach((sec: any) => {
				if (sec.id === tcs.sectionId) {
					totalStudents += sec.students.length;
					sec.students.forEach((student: any) => {
						const todayRecord = student.attendance.find((a: any) =>
							a.date.toISOString().startsWith(todayStr),
						);
						if (todayRecord) {
							markedToday++;
							if (todayRecord.status === "P") presentCount++;
							if (todayRecord.status === "L") lateCount++;
						}
					});
				}
			});
		});

		const pendingCount = totalStudents - markedToday;
		const attendanceRate =
			markedToday > 0 ? Math.round(((presentCount + lateCount) / markedToday) * 100) : 100;

		const assignments = await prisma.assignments.findMany({
			where: { teacherId: teacher.id },
			include: {
				class: true,
				section: true,
				subject: true,
				marks: true,
			},
			orderBy: { dueDate: "asc" },
		});

		// Dynamic Tasks Graded
		const totalAssignmentsCount = assignments.length;
		const gradedAssignmentsCount = assignments.filter(a => a.marks.length > 0).length;

		// Today's schedule
		const daysOfWeek = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
		const todayDay = daysOfWeek[new Date().getDay()];

		const allTimetableSlots = await prisma.timetable.findMany({
			where: {
				teacherClassSection: {
					teacherId: teacher.id
				}
			},
			include: {
				teacherClassSection: {
					include: {
						class: true,
						section: true,
						subject: true
					}
				}
			},
			orderBy: { startTime: "asc" }
		});

		const schedule = allTimetableSlots
			.filter(slot => slot.dayOfWeek === todayDay)
			.map(slot => ({
				id: slot.id,
				subject: slot.teacherClassSection.subject.name,
				class: slot.teacherClassSection.class.name,
				section: slot.teacherClassSection.section.name,
				startTime: slot.startTime,
				endTime: slot.endTime,
				room: slot.room
			}));

		const weeklySchedule = allTimetableSlots.map(slot => ({
			id: slot.id,
			dayOfWeek: slot.dayOfWeek,
			subject: slot.teacherClassSection.subject.name,
			class: slot.teacherClassSection.class.name,
			section: slot.teacherClassSection.section.name,
			startTime: slot.startTime,
			endTime: slot.endTime,
			room: slot.room
		}));

		// PTM meetings scheduled (Pending / Approved)
		const ptmCount = await prisma.ptm_bookings.count({
			where: {
				teacherId: teacher.id,
				status: { in: ["PENDING", "CONFIRMED"] }
			}
		});

		// Dynamic Insights & Outreach alert scanning
		let attentionRequiredMessage = "No pending concerns. Attendance is stable.";
		let needOutreach = false;
		let outreachStudentId = "";
		let outreachStudentName = "";

		const sectionIds = teacher.teacher_class_sections.map((tcs: any) => tcs.sectionId);
		const students = await prisma.students.findMany({
			where: { sectionId: { in: sectionIds } },
			include: {
				attendance: {
					orderBy: { date: "desc" },
					take: 3
				}
			}
		});

		const atRiskStudent = students.find(s => {
			const recentAbsences = s.attendance.filter(a => a.status === "A").length;
			return recentAbsences >= 2; // flagged if missed 2 or more of last 3 classes
		});

		if (atRiskStudent) {
			attentionRequiredMessage = `${atRiskStudent.name} missed ${atRiskStudent.attendance.filter(a => a.status === "A").length} recent classes.`;
			needOutreach = true;
			outreachStudentId = atRiskStudent.id;
			outreachStudentName = atRiskStudent.name;
		}

		return {
			teacher,
			summary: {
				totalClasses: teacher.teacher_class_sections.length,
				totalStudents,
				markedToday,
				pendingCount,
				presentCount,
				lateCount,
				attendanceRate,
				tasksGraded: `${gradedAssignmentsCount} / ${totalAssignmentsCount}`,
				ptmMeetings: ptmCount
			},
			assignments,
			schedule,
			weeklySchedule,
			insights: {
				overallPerformance: "Overall class performance is stable.",
				attentionRequired: attentionRequiredMessage,
				needOutreach,
				outreachStudentId,
				outreachStudentName
			}
		};
	}

	public async getStudentsForSection(userId: string, classId: string, sectionId: string, dateStr: string) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const dateObj = new Date(dateStr);
		const startOfDay = new Date(new Date(dateObj).setUTCHours(0, 0, 0, 0));
		const endOfDay = new Date(new Date(dateObj).setUTCHours(23, 59, 59, 999));

		const dbStudents = await prisma.students.findMany({
			where: { classId, sectionId },
			include: {
				attendance: {
					orderBy: { date: "desc" },
					take: 6,
				}
			},
			orderBy: { rollNumber: "asc" }
		});

		return dbStudents.map(s => {
			const currentRecord = s.attendance.find(a => a.date >= startOfDay && a.date <= endOfDay);
			const history = s.attendance
				.filter(a => !(a.date >= startOfDay && a.date <= endOfDay))
				.slice(0, 5)
				.map(a => a.status);

			return {
				id: s.id,
				sectionId: s.sectionId,
				roll: s.rollNumber || s.id.substring(0, 4),
				name: s.name,
				initials: s.name.substring(0, 2).toUpperCase(),
				status: currentRecord ? currentRecord.status : "",
				history: history.length ? history : ["P"]
			};
		});
	}
	public async submitBulkAttendance(userId: string, data: BulkAttendanceInput) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) {
			throw new AppError("Teacher profile not found", 404);
		}

		const dateObj = new Date(data.date);

		// Check existing attendance and create audit logs
		const existingAttendance = await prisma.attendance.findMany({
			where: {
				date: dateObj,
				studentId: { in: data.records.map((r: any) => r.studentId) }
			}
		});

		const historyRecords: any[] = [];
		for (const record of data.records) {
			const existing = existingAttendance.find(a => a.studentId === record.studentId);
			if (existing && existing.status !== record.status) {
				historyRecords.push({
					attendanceId: existing.id,
					studentId: record.studentId,
					previousStatus: existing.status,
					newStatus: record.status,
					changedByTeacherId: teacher.id,
					reason: 'Bulk update'
				});
			}
		}

		if (historyRecords.length > 0) {
			await prisma.attendance_history.createMany({ data: historyRecords });
		}

		// Upsert attendance for all records
		const results = await Promise.all(
			data.records.map((record: any) =>
				prisma.attendance.upsert({
					where: {
						studentId_date: {
							studentId: record.studentId,
							date: dateObj,
						},
					},
					update: {
						status: record.status,
						markedByTeacher: teacher.id,
					},
					create: {
						studentId: record.studentId,
						sectionId: data.sectionId,
						date: dateObj,
						status: record.status,
						markedByTeacher: teacher.id,
					},
				}),
			),
		);

		// Send notifications for Absent or Late statuses (non-blocking)
		Promise.resolve().then(async () => {
			try {
				const { notificationService } = require("../../../services/notification-service");
				for (const record of data.records) {
					if (record.status === "A" || record.status === "L") {
						const student = await prisma.students.findUnique({
							where: { id: record.studentId },
							include: { parent: { include: { user: true } } },
						});
						if (student && student.parent?.user) {
							const statusText = record.status === "A" ? "Absent" : "Late";
							const { sendNotificationWithTracking } = require("../../../ai/services/notificationService");
							await sendNotificationWithTracking({
								userId: student.parent.user.id,
								title: `Attendance Alert: ${statusText}`,
								message: `${student.name} was marked ${statusText} on ${data.date}.`,
								type: "ATTENDANCE_MARKED",
								priority: statusText === "Absent" ? "HIGH" : "MEDIUM",
								smsBody: `EduConnect: ${student.name} was marked ${statusText} on ${data.date}. Please check the portal.`,
								email: {
									subject: `Attendance Alert: ${student.name} is ${statusText}`,
									html: `
										<div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px;">
											<h2 style="color: #d32f2f;">Attendance Alert</h2>
											<p style="font-size: 16px; color: #333; line-height: 1.5;">${student.name} was marked ${statusText} on ${data.date}.</p>
											<br/>
											<hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
											<p style="font-size: 12px; color: #aaa; text-align: center;">EduConnect - Empowering Student Success</p>
										</div>
									`
								}
							});
						}
					}
					// Also run AI analysis engine (non-blocking)
					runAgentOrchestrator(record.studentId).catch(e => console.error("AI Engine run failed:", e));
				}
			} catch (err) {
				console.error("Failed to send attendance notifications:", err);
			}
		});

		return { updated: results.length };
	}

	public async createAnnouncement(userId: string, data: CreateAnnouncementInput) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		let targetType: any = "ALL";
		if (data.sectionId) targetType = "SECTION";
		else if (data.classId) targetType = "CLASS";

		return prisma.announcements.create({
			data: {
				title: data.title,
				content: data.content,
				classId: data.classId || null,
				sectionId: data.sectionId || null,
				createdBy: userId,
				targetType,
			},
		});
	}

	public async createAssignment(userId: string, data: CreateAssignmentInput) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const assignment = await prisma.assignments.create({
			data: {
				teacherId: teacher.id,
				title: data.title,
				description: data.description,
				dueDate: new Date(data.dueDate),
				maxMarks: data.maxMarks || 100,
				classId: data.classId,
				subjectId: data.subjectId,
				sectionId: data.sectionId,
				type: (data.type || "HOMEWORK") as AssignmentType,
				attachmentUrl: data.attachmentUrl || null,
			},
		});

		// Send notifications to all parents of students in the class (non-blocking)
		try {
			notificationService.notifyAssignmentCreated(assignment.id);
		} catch (err) {
			console.error("Failed to dispatch assignment notification:", err);
		}

		return assignment;
	}

	public async getAssignments(userId: string) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		return prisma.assignments.findMany({
			where: { teacherId: teacher.id },
			include: {
				class: true,
				section: true,
				subject: true,
			},
			orderBy: { dueDate: "asc" }
		});
	}

	public async updateAssignment(userId: string, id: string, data: UpdateAssignmentInput) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const assignment = await prisma.assignments.findFirst({
			where: { id, teacherId: teacher.id }
		});
		if (!assignment) throw new AppError("Assignment not found or unauthorized", 404);

		return prisma.assignments.update({
			where: { id },
			data: {
				title: data.title,
				description: data.description,
				dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
				maxMarks: data.maxMarks !== undefined ? data.maxMarks : undefined,
				classId: data.classId,
				sectionId: data.sectionId,
				subjectId: data.subjectId,
				type: data.type as AssignmentType,
				attachmentUrl: data.attachmentUrl,
			}
		});
	}

	public async deleteAssignment(userId: string, id: string) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const assignment = await prisma.assignments.findFirst({
			where: { id, teacherId: teacher.id }
		});
		if (!assignment) throw new AppError("Assignment not found or unauthorized", 404);

		return prisma.assignments.delete({ where: { id } });
	}

	public async submitMarks(userId: string, data: any) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const results = await Promise.all(
			data.records.map((record: any) =>
				prisma.marks.upsert({
					where: {
						studentId_assignmentId: {
							studentId: record.studentId,
							assignmentId: data.assignmentId,
						},
					},
					update: {
						score: parseFloat(record.marksObtained),
					},
					create: {
						studentId: record.studentId,
						assignmentId: data.assignmentId,
						score: parseFloat(record.marksObtained),
					},
				}),
			),
		);
		// Trigger AI analysis engine (non-blocking)
		data.records.forEach((record: any) => {
			runAgentOrchestrator(record.studentId).catch(e => console.error("AI Engine run failed:", e));
		});
		return results;
	}

	public async submitRemark(userId: string, data: any) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const remark = await prisma.teacher_remarks.create({
			data: {
				teacherId: teacher.id,
				studentId: data.studentId,
				remark: data.remark,
				priority: data.priority || "NORMAL",
			},
		});
		// Trigger AI analysis engine (non-blocking)
		runAgentOrchestrator(data.studentId).catch(e => console.error("AI Engine run failed:", e));
		return remark;
	}

	public async updateRemark(userId: string, id: string, data: { status?: string, remark?: string }) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const remark = await prisma.teacher_remarks.findFirst({
			where: { id, teacherId: teacher.id }
		});
		if (!remark) throw new AppError("Remark not found", 404);

		const updated = await prisma.teacher_remarks.update({
			where: { id },
			data: {
				status: data.status as RemarkStatus,
				remark: data.remark ?? remark.remark,
			},
		});

		if (data.status === 'APPROVED' && remark.status !== 'APPROVED') {
			// Trigger AI analysis engine since it's now approved
			runAgentOrchestrator(remark.studentId).catch(e => console.error("AI Engine run failed:", e));
		}
		
		return updated;
	}

	public async getRemarks(userId: string) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		return prisma.teacher_remarks.findMany({
			where: { teacherId: teacher.id },
			include: {
				student: true
			},
			orderBy: { createdAt: "desc" }
		});
	}

	public async deleteRemark(userId: string, id: string) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		return prisma.teacher_remarks.delete({
			where: { id, teacherId: teacher.id }
		});
	}

	public async getPtmRequests(userId: string) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		return prisma.ptm_bookings.findMany({
			where: { teacherId: teacher.id },
			include: {
				parents: { include: { user: true } },
				students: true,
			},
			orderBy: { bookingTime: "asc" },
		});
	}

	public async createPtm(userId: string, data: CreatePtmInput) {
		const teacher = await prisma.teachers.findUnique({
			where: { userId },
			include: { user: true }
		});
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const student = await prisma.students.findUnique({
			where: { id: data.studentId },
			include: { parent: { include: { user: true } } }
		});
		if (!student) throw new AppError("Student not found", 404);

		const booking = await prisma.ptm_bookings.create({
			data: {
				teacherId: teacher.id,
				parentId: student.parentId,
				studentId: student.id,
				bookingTime: new Date(data.bookingTime),
				durationMinutes: data.durationMinutes || 15,
				status: "PENDING",
				notes: data.notes || null
			}
		});

		// Notify parent that teacher scheduled a meeting (non-blocking)
		if (student.parent?.user) {
			Promise.resolve().then(async () => {
				try {
					const { sendNotificationWithTracking } = require("../../../ai/services/notificationService");
					await sendNotificationWithTracking({
						userId: student.parent.user.id,
						title: "New PTM Scheduled by Teacher",
						message: `Teacher ${teacher.user.name} has scheduled a Parent-Teacher Meeting on ${new Date(data.bookingTime).toLocaleString()}.`,
						type: "PTM_ACCEPTED"
					});
				} catch (err) {
					console.error("Failed to send PTM schedule notification:", err);
				}
			});
		}

		return booking;
	}

	public async updatePtmStatus(userId: string, bookingId: string, status: string) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		// Map frontend status values to database PTMStatus enum values
		let dbStatus: PTMStatus;
		if (status === "Accepted" || status === "Confirmed" || status === "CONFIRMED") {
			dbStatus = "CONFIRMED";
		} else if (status === "Rejected" || status === "Declined" || status === "CANCELLED") {
			dbStatus = "CANCELLED";
		} else if (status === "Completed" || status === "COMPLETED") {
			dbStatus = "COMPLETED";
		} else {
			dbStatus = status as PTMStatus;
		}

		const booking = await prisma.ptm_bookings.update({
			where: { id: bookingId, teacherId: teacher.id },
			data: { status: dbStatus },
		});

		// Send notification to parent based on status (non-blocking)
		try {
			if (dbStatus === "CONFIRMED") {
				notificationService.notifyPtmAccepted(bookingId);
			} else if (dbStatus === "CANCELLED") {
				notificationService.notifyPtmRejected(bookingId);
			}
		} catch (err) {
			console.error("Failed to dispatch PTM status notification:", err);
		}

		return booking;
	}

	public async deletePtm(userId: string, bookingId: string) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const booking = await prisma.ptm_bookings.findUnique({
			where: { id: bookingId }
		});
		if (!booking) throw new AppError("PTM Booking not found", 404);
		if (booking.teacherId !== teacher.id) throw new AppError("Unauthorized to delete this booking", 403);

		await prisma.ptm_bookings.delete({
			where: { id: bookingId }
		});
		return { success: true };
	}

	// Exams
	public async getExams(userId: string) {
		const teacher = await prisma.teachers.findUnique({
			where: { userId },
			include: { teacher_class_sections: true }
		});
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		if (teacher.teacher_class_sections.length === 0) return [];

		const orConditions = teacher.teacher_class_sections.map(tcs => ({
			classId: tcs.classId,
			sectionId: tcs.sectionId,
			subjectId: tcs.subjectId
		}));

		return prisma.exams.findMany({
			where: {
				OR: orConditions
			},
			include: {
				class: true,
				section: true,
				subject: true,
				results: {
					include: {
						student: true
					}
				}
			},
			orderBy: { examDate: "desc" }
		});
	}

	public async createExam(userId: string, data: CreateExamInput) {
		const teacher = await prisma.teachers.findUnique({
			where: { userId },
			include: { teacher_class_sections: true }
		});
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		// Enforce: subjectId + classId + sectionId must belong to this teacher's assignments
		const isAuthorized = teacher.teacher_class_sections.some(tcs =>
			tcs.subjectId === data.subjectId &&
			tcs.classId === data.classId &&
			tcs.sectionId === data.sectionId
		);
		if (!isAuthorized) {
			throw new AppError("You can only schedule exams for your assigned subjects and classes", 403);
		}

		const exam = await prisma.exams.create({
			data: {
				name: data.name,
				subjectId: data.subjectId,
				classId: data.classId,
				sectionId: data.sectionId,
				examDate: new Date(data.examDate),
				maxMarks: data.maxMarks,
				syllabusUrl: data.syllabusUrl || null,
			},
			include: {
				subject: true,
				class: true,
				section: true,
			}
		});

		// Trigger notifications (non-blocking)
		Promise.resolve().then(async () => {
			try {
				const students = await prisma.students.findMany({
					where: { classId: exam.classId, sectionId: exam.sectionId },
					include: { parent: { include: { user: true } } }
				});

				const dateStr = exam.examDate.toLocaleDateString('en-IN');
				for (const student of students) {
					if (student.parent?.user?.id) {
						await notificationService.dispatch({
							userId: student.parent.user.id,
							title: 'Exam Scheduled for Your Child',
							message: `${student.name}'s exam has been scheduled: "${exam.name}" (${exam.subject.name}) on ${dateStr}`,
							type: 'EXAM_SCHEDULED'
						});
					}
				}

				// Notify the teacher
				await notificationService.dispatch({
					userId: userId,
					title: 'Exam Scheduled Successfully',
					message: `You have successfully scheduled the exam "${exam.name}" (${exam.subject.name}) for ${exam.class.name} - ${exam.section.name} on ${dateStr}`,
					type: 'EXAM_SCHEDULED'
				});
			} catch (err) {
				console.error("Failed to notify parents and teacher of scheduled exam:", err);
			}
		});

		return exam;
	}

	public async deleteExam(userId: string, id: string) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		return prisma.exams.delete({
			where: { id }
		});
	}

	public async submitExamResults(userId: string, data: SubmitResultsInput) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const results = await Promise.all(
			data.records.map((record: any) =>
				prisma.exam_results.upsert({
					where: {
						examId_studentId: {
							examId: data.examId,
							studentId: record.studentId,
						}
					},
					update: {
						marks: record.marks,
						grade: record.grade || null
					},
					create: {
						examId: data.examId,
						studentId: record.studentId,
						marks: record.marks,
						grade: record.grade || null
					}
				})
			)
		);
		// Trigger AI analysis engine (non-blocking)
		data.records.forEach((record: any) => {
			runAgentOrchestrator(record.studentId).catch(e => console.error("AI Engine run failed:", e));
		});

		// Notify parents when exam results are published (non-blocking)
		Promise.resolve().then(async () => {
			try {
				const exam = await prisma.exams.findUnique({
					where: { id: data.examId },
					include: { subject: true }
				});
				for (const record of data.records) {
					const student = await prisma.students.findUnique({
						where: { id: record.studentId },
						include: { parent: { include: { user: true } } }
					});
					if (student?.parent?.user) {
						await notificationService.dispatch({
							userId: student.parent.user.id,
							title: `New Exam Result: ${exam?.name || 'Exam'}`,
							message: `${student.name} scored ${record.marks}/${exam?.maxMarks || 100} in ${exam?.subject?.name || 'a subject'}.`,
							type: "EXAM_RESULT_PUBLISHED",
						});
					}
				}
			} catch (err) {
				console.error("Failed to notify parents of exam results:", err);
			}
		});

		return results;
	}

	// Notifications
	public async getNotifications(userId: string) {
		return prisma.notifications.findMany({
			where: { userId },
			orderBy: { createdAt: "desc" }
		});
	}

	// Profile updating
	public async updateProfile(userId: string, data: UpdateProfileInput) {
		const teacher = await prisma.teachers.findUnique({ where: { userId } });
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		return await prisma.$transaction(async (tx) => {
			const userUpdate: any = {};
			if (data.name) userUpdate.name = data.name;
			if (data.email) userUpdate.email = data.email;
			if (data.phone) userUpdate.phoneNumber = data.phone;

			if (Object.keys(userUpdate).length > 0) {
				await tx.user.update({
					where: { id: userId },
					data: userUpdate
				});
			}

			const teacherUpdate: any = {};
			if (data.phone) teacherUpdate.phone = data.phone;
			if (data.designation) teacherUpdate.designation = data.designation;

			if (Object.keys(teacherUpdate).length > 0) {
				await tx.teachers.update({
					where: { id: teacher.id },
					data: teacherUpdate
				});
			}

			return { success: true };
		});
	}

	// Get documents uploaded by admin, filtered to teacher's subjects + whole-school docs
	public async getRelevantDocuments(userId: string) {
		const teacher = await prisma.teachers.findUnique({
			where: { userId },
			include: { teacher_class_sections: { include: { subject: true, class: true } } }
		});
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const subjectIds = [...new Set(teacher.teacher_class_sections.map(tcs => tcs.subjectId))];
		const classIds = [...new Set(teacher.teacher_class_sections.map(tcs => tcs.classId))];

		// Fetch documents that match teacher's subjects/classes OR whole-school docs (classId = null)
		return prisma.documents.findMany({
			where: {
				OR: [
					// Whole-school documents (no classId specified)
					{ classId: null },
					// Documents matching teacher's classes
					{ classId: { in: classIds } },
					// Documents matching teacher's subjects
					...(subjectIds.length > 0 ? [{ subjectId: { in: subjectIds } }] : []),
				]
			},
			include: {
				class: true,
				subject: true,
				uploader: { select: { name: true, role: true } }
			},
			orderBy: { createdAt: "desc" }
		});
	}

	// Update syllabus URL or text on an existing exam
	public async updateExamSyllabus(userId: string, examId: string, syllabusUrl?: string, syllabusText?: string) {
		const teacher = await prisma.teachers.findUnique({
			where: { userId },
			include: { teacher_class_sections: true }
		});
		if (!teacher) throw new AppError("Teacher profile not found", 404);

		const exam = await prisma.exams.findUnique({ where: { id: examId } });
		if (!exam) throw new AppError("Exam not found", 404);

		// Verify the teacher teaches this exam's subject/class/section
		const isAuthorized = teacher.teacher_class_sections.some(tcs =>
			tcs.subjectId === exam.subjectId &&
			tcs.classId === exam.classId &&
			tcs.sectionId === exam.sectionId
		);
		if (!isAuthorized) {
			throw new AppError("You are not authorized to update this exam's syllabus", 403);
		}

		const updated = await prisma.exams.update({
			where: { id: examId },
			data: { 
				...(syllabusUrl !== undefined && { syllabusUrl }),
				...(syllabusText !== undefined && { syllabusText })
			}
		});

		// Notify parents and teacher
		await notificationService.notifySyllabusAdded(examId);

		return updated;
	}
}

export const teacherService = new TeacherService();
