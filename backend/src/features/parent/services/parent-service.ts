import { PTMStatus } from "@prisma/client";
import { prisma } from "../../../database";
import { notificationService } from "../../../services/notification-service";
import { AppError } from "../../../utils/app-error";
import { getFeeStructureFromRAG } from "../../admin/services/fee-rag-service";

export class ParentService {
	public async getDashboardData(userId: string) {
		const parent = await prisma.parents.findUnique({
			where: { userId },
			include: {
				students: {
					include: {
						classes: true,
						sections: true,
						attendance: {
							orderBy: { date: "desc" },
						},
						student_fees: {
							include: {
								fee_payments: {
									include: {
										fee_receipts: true,
									},
								},
							},
							orderBy: { createdAt: "desc" },
						},
						marks: {
							include: {
								assignment: {
									include: {
										subject: true,
									},
								},
							},
						},
						teacher_remarks: {
							orderBy: { createdAt: "desc" },
							include: {
								teacher: {
									include: {
										user: {
											select: { name: true },
										},
									},
								},
							},
						},
						exam_results: {
							include: {
								exam: {
									include: {
										subject: true,
									},
								},
							},
						},
					},
				},
			},
		});

		if (!parent) {
			throw new AppError("Parent profile not found", 404);
		}

		// Ensure default student_fees records exist for UI rendering
		for (const student of parent.students) {
			if (student.student_fees.length === 0) {
				const classNameInput = student.classes?.name || "Class 10";
				const ragBreakdown = await getFeeStructureFromRAG(classNameInput).catch(err => {
					console.error("Failed to load RAG breakdown in parent dashboard load", err);
					return null;
				});

				const standardBreakdown = ragBreakdown ?? [
					{ name: "Registration Fee", amount: 500, paid: 0 },
					{ name: "Admission Fee", amount: 18000, paid: 0 },
					{ name: "Security Deposit", amount: 5000, paid: 0 },
					{ name: "Tuition Fee", amount: 78000, paid: 0 },
					{ name: "Annual Development Fee", amount: 8000, paid: 0 },
					{ name: "Computer & Smart Class Fee", amount: 5000, paid: 0 },
					{ name: "Library Fee", amount: 1200, paid: 0 },
					{ name: "Laboratory Fee", amount: 4000, paid: 0 },
					{ name: "Sports & Physical Education", amount: 3500, paid: 0 },
					{ name: "Art & Cultural Activities", amount: 3000, paid: 0 },
					{ name: "Examination Fee", amount: 3000, paid: 0 },
					{ name: "Student Diary & ID Card", amount: 500, paid: 0 },
					{ name: "Medical & Health Check-up", amount: 500, paid: 0 }
				];

				const calculatedTotal = standardBreakdown.reduce((sum, item) => sum + item.amount, 0);

				const defaultFee = await prisma.student_fees.create({
					data: {
						studentId: student.id,
						totalFee: calculatedTotal,
						paidAmount: 0,
						pendingAmount: calculatedTotal,
						status: "PENDING",
						breakdown: JSON.stringify(standardBreakdown),
					},
					include: {
						fee_payments: {
							include: {
								fee_receipts: true,
							},
						},
					},
				});
				student.student_fees.push(defaultFee);
			}
		}

		// Enriched students with rank & class averages calculated dynamically from DB
		const studentsWithMetrics = [];
		for (const student of parent.students) {
			const classId = student.classId;
			const sectionId = student.sectionId;

			let classSize = 1;
			let classRank = 1;
			const subjectClassAverages: Record<string, number> = {};

			if (classId && sectionId) {
				const classmates = await prisma.students.findMany({
					where: { classId, sectionId },
					include: {
						marks: {
							include: {
								assignment: {
									include: {
										subject: true,
									},
								},
							},
						},
						exam_results: {
							include: {
								exam: {
									include: {
										subject: true,
									},
								},
							},
						},
					},
				});

				classSize = classmates.length;

				// Calculate overall average for each classmate
				const classmatePerformances = classmates.map((c) => {
					let totalScore = 0;
					let totalMaxMarks = 0;

					c.marks.forEach((m) => {
						if (m.assignment) {
							totalScore += m.score;
							totalMaxMarks += m.assignment.maxMarks;
						}
					});

					c.exam_results.forEach((er) => {
						if (er.exam) {
							totalScore += er.marks;
							totalMaxMarks += er.exam.maxMarks;
						}
					});

					const overallAvg = totalMaxMarks > 0 ? (totalScore / totalMaxMarks) * 100 : 0;
					return { studentId: c.id, overallAvg };
				});

				classmatePerformances.sort((a, b) => b.overallAvg - a.overallAvg);

				const rankIndex = classmatePerformances.findIndex((cp) => cp.studentId === student.id);
				classRank = rankIndex !== -1 ? rankIndex + 1 : 1;

				// Calculate actual class averages per subject
				const subjectScores: Record<string, { total: number; maxTotal: number }> = {};
				classmates.forEach((c) => {
					c.marks.forEach((m) => {
						if (m.assignment?.subject?.name) {
							const name = m.assignment.subject.name;
							if (!subjectScores[name]) subjectScores[name] = { total: 0, maxTotal: 0 };
							subjectScores[name].total += m.score;
							subjectScores[name].maxTotal += m.assignment.maxMarks;
						}
					});
					c.exam_results.forEach((er) => {
						if (er.exam?.subject?.name) {
							const name = er.exam.subject.name;
							if (!subjectScores[name]) subjectScores[name] = { total: 0, maxTotal: 0 };
							subjectScores[name].total += er.marks;
							subjectScores[name].maxTotal += er.exam.maxMarks;
						}
					});
				});

				Object.entries(subjectScores).forEach(([subjName, scoreData]) => {
					subjectClassAverages[subjName] = scoreData.maxTotal > 0
						? Math.round((scoreData.total / scoreData.maxTotal) * 100)
						: 0;
				});
			}

			studentsWithMetrics.push({
				...student,
				classSize,
				classRank,
				subjectClassAverages,
			});
		}

		const enrichedParent = {
			...parent,
			students: studentsWithMetrics,
		};

		const announcementConditions: any[] = [{ classId: null, sectionId: null }];
		const specificConditions: any[] = [];
		
		parent.students.forEach((s) => {
			if (s.classId) {
				announcementConditions.push({ classId: s.classId, sectionId: null });
				if (s.sectionId) {
					announcementConditions.push({ classId: s.classId, sectionId: s.sectionId });
					specificConditions.push({ classId: s.classId, sectionId: s.sectionId });
				}
			}
		});

		// Fetch announcements
		const announcements = await prisma.announcements.findMany({
			where: { OR: announcementConditions },
			orderBy: { createdAt: "desc" },
			take: 10,
		});

		// Fetch assignments
		const assignments = specificConditions.length > 0 ? await prisma.assignments.findMany({
			where: { OR: specificConditions },
			include: { subject: true },
			orderBy: { dueDate: "asc" },
		}) : [];

		// Fetch scheduled exams
		const exams = specificConditions.length > 0 ? await prisma.exams.findMany({
			where: { OR: specificConditions },
			include: { subject: true },
			orderBy: { examDate: "asc" },
		}) : [];

		// Fetch events
		const events = await prisma.events.findMany({
			orderBy: { date: "asc" },
			take: 10,
		});

		// Fetch fee deadlines
		const feeDeadlines = await prisma.fee_deadlines.findMany({
			where: {
				className: "ALL"
			},
			orderBy: { deadlineDate: "asc" }
		});

		// Fetch direct chat messages
		const messages = await prisma.message.findMany({
			where: {
				OR: [{ senderId: userId }, { receiverId: userId }],
			},
			include: {
				sender: { select: { name: true, role: true } },
				receiver: { select: { name: true, role: true } },
			},
			orderBy: { createdAt: "asc" },
		});

		// Fetch PTM bookings
		const ptmBookings = await prisma.ptm_bookings.findMany({
			where: { parentId: parent.id },
			include: {
				teachers: {
					include: {
						user: { select: { name: true } },
					},
				},
				students: { select: { name: true } },
			},
			orderBy: { bookingTime: "asc" },
		});

		// Fetch complaints
		const complaints = await prisma.complaints.findMany({
			where: { parentId: parent.id },
			include: {
				teacher: {
					include: { user: { select: { name: true } } },
				},
				replies: {
					include: {
						user: { select: { name: true, role: true } },
					},
					orderBy: { createdAt: "asc" },
				},
			},
			orderBy: { createdAt: "desc" },
		});

		// Fetch teachers linked to the student's class assignments
		const teacherSections = specificConditions.length > 0 ? await prisma.teacher_class_sections.findMany({
			where: { OR: specificConditions },
			include: {
				teacher: {
					include: {
						user: { select: { id: true, name: true, email: true } },
						teacher_class_sections: {
							include: {
								subject: true,
							},
						},
					},
				},
			},
		}) : [];

		// De-duplicate teachers
		const uniqueTeachersMap = new Map();
		teacherSections.forEach((ts) => {
			if (ts.teacher && ts.teacher.user) {
				uniqueTeachersMap.set(ts.teacher.id, {
					id: ts.teacher.id,
					userId: ts.teacher.user.id,
					qualification: ts.teacher.qualification,
					experience: ts.teacher.experience,
					designation: ts.teacher.designation,
					phone: ts.teacher.phone,
					users: {
						id: ts.teacher.user.id,
						name: ts.teacher.user.name,
						email: ts.teacher.user.email,
					},
					teacher_subjects: ts.teacher.teacher_class_sections.map(tcs => ({
						subjects: {
							name: tcs.subject.name
						}
					}))
				});
			}
		});
		const linkedTeachers = Array.from(uniqueTeachersMap.values());

		// Notifications targeting parent's user record
		const notifications = await prisma.notifications.findMany({
			where: { userId },
			orderBy: { createdAt: "desc" },
		});

		return {
			parent: enrichedParent,
			announcements,
			assignments,
			exams,
			events,
			messages,
			ptmBookings,
			linkedTeachers,
			complaints,
			notifications,
			feeDeadlines,
			summary: {
				totalLinkedStudents: parent.students.length,
			},
		};
	}

	public async bookPtm(userId: string, data: any) {
		const parent = await prisma.parents.findUnique({ where: { userId } });
		if (!parent) throw new AppError("Parent profile not found", 404);

		const booking = await prisma.ptm_bookings.create({
			data: {
				parentId: parent.id,
				teacherId: data.teacherId,
				studentId: data.studentId,
				bookingTime: new Date(data.bookingTime),
				status: "PENDING",
				notes: data.notes || "PTM discussion request.",
			},
		});

		// Send notification (non-blocking)
		try {
			await notificationService.notifyPtmBooked(booking.id);
		} catch (err) {
			console.error("PTM notification failed:", err);
		}

		return booking;
	}

	public async updatePtmStatus(userId: string, bookingId: string, status: string) {
		const parent = await prisma.parents.findUnique({ where: { userId } });
		if (!parent) throw new AppError("Parent profile not found", 404);

		// Map status values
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
			where: { id: bookingId, parentId: parent.id },
			data: { status: dbStatus },
		});

		// Send notification (non-blocking)
		try {
			if (dbStatus === "CONFIRMED") {
				await notificationService.notifyPtmAccepted(booking.id);
			} else if (dbStatus === "CANCELLED") {
				await notificationService.notifyPtmRejected(booking.id);
			}
		} catch (err) {
			console.error("PTM notification failed:", err);
		}

		return booking;
	}

	public async deletePtm(userId: string, bookingId: string) {
		const parent = await prisma.parents.findUnique({ where: { userId } });
		if (!parent) throw new AppError("Parent profile not found", 404);

		const booking = await prisma.ptm_bookings.findUnique({
			where: { id: bookingId }
		});
		if (!booking) throw new AppError("PTM Booking not found", 404);
		if (booking.parentId !== parent.id) throw new AppError("Unauthorized to delete this booking", 403);

		await prisma.ptm_bookings.delete({
			where: { id: bookingId }
		});
		return { success: true };
	}

	public async payFee(userId: string, data: any) {
		const parent = await prisma.parents.findUnique({ where: { userId } });
		if (!parent) throw new AppError("Parent profile not found", 404);

		const { feeId, amount, paymentMode, paidItems } = data;

		const fee = await prisma.student_fees.findUnique({
			where: { id: feeId },
		});
		if (!fee) throw new AppError("Fee record not found", 404);

		let breakdown: Array<{ name: string; amount: number; paid: number }> = [];
		if (fee.breakdown) {
			try {
				breakdown = JSON.parse(fee.breakdown);
			} catch (e) {
				console.error("Failed to parse fee breakdown JSON", e);
			}
		}

		if (breakdown.length === 0) {
			const tf = fee.totalFee;
			const getFrac = (val: number) => val / 129200;
			breakdown = [
				{ name: "Registration Fee", amount: tf * getFrac(500), paid: fee.paidAmount * getFrac(500) },
				{ name: "Admission Fee", amount: tf * getFrac(18000), paid: fee.paidAmount * getFrac(18000) },
				{ name: "Security Deposit", amount: tf * getFrac(5000), paid: fee.paidAmount * getFrac(5000) },
				{ name: "Tuition Fee", amount: tf * getFrac(78000), paid: fee.paidAmount * getFrac(78000) },
				{ name: "Annual Development Fee", amount: tf * getFrac(8000), paid: fee.paidAmount * getFrac(8000) },
				{ name: "Computer & Smart Class Fee", amount: tf * getFrac(5000), paid: fee.paidAmount * getFrac(5000) },
				{ name: "Library Fee", amount: tf * getFrac(1200), paid: fee.paidAmount * getFrac(1200) },
				{ name: "Laboratory Fee", amount: tf * getFrac(4000), paid: fee.paidAmount * getFrac(4000) },
				{ name: "Sports & Physical Education", amount: tf * getFrac(3500), paid: fee.paidAmount * getFrac(3500) },
				{ name: "Art & Cultural Activities", amount: tf * getFrac(3000), paid: fee.paidAmount * getFrac(3000) },
				{ name: "Examination Fee", amount: tf * getFrac(3000), paid: fee.paidAmount * getFrac(3000) },
				{ name: "Student Diary & ID Card", amount: tf * getFrac(500), paid: fee.paidAmount * getFrac(500) },
				{ name: "Medical & Health Check-up", amount: tf * getFrac(500), paid: fee.paidAmount * getFrac(500) }
			];
		}

		// Update breakdown paid statuses
		if (paidItems && paidItems.length > 0) {
			for (const component of breakdown) {
				if (paidItems.includes(component.name)) {
					component.paid = component.amount;
				}
			}
		} else {
			let remainingPayment = Number(amount);
			for (const component of breakdown) {
				const pending = component.amount - component.paid;
				if (pending > 0) {
					const pay = Math.min(remainingPayment, pending);
					component.paid += pay;
					remainingPayment -= pay;
				}
			}
		}

		const updatedPaid = breakdown.reduce((acc, curr) => acc + curr.paid, 0);
		const updatedPending = Math.max(0, fee.totalFee - updatedPaid);
		const updatedStatus = updatedPending <= 0 ? "PAID" : "PARTIAL";

		const updatedFee = await prisma.student_fees.update({
			where: { id: feeId },
			data: {
				paidAmount: updatedPaid,
				pendingAmount: updatedPending,
				status: updatedStatus,
				breakdown: JSON.stringify(breakdown),
			},
		});

		const receiptNum = "REC-" + Date.now() + "-" + Math.floor(100 + Math.random() * 900);
		const paidItemsStr = paidItems && paidItems.length > 0 ? paidItems.join(", ") : "Tuition Fee (Partial)";

		const payment = await prisma.fee_payments.create({
			data: {
				feeId,
				amount: Number(amount),
				paymentMode: paymentMode || "CARD",
				receiptNumber: receiptNum,
				paidItems: paidItemsStr,
			},
		});

		const receipt = await prisma.fee_receipts.create({
			data: {
				paymentId: payment.id,
				receiptUrl: `/api/admin/receipts/${payment.id}`, // point to dynamic print view
				sentToParent: true,
			},
		});

		return {
			fee: updatedFee,
			payment,
			receipt,
		};
	}
	public async raiseComplaint(userId: string, data: any) {
		const parent = await prisma.parents.findUnique({
			where: { userId },
			include: { user: true }
		});
		if (!parent) throw new AppError("Parent profile not found", 404);

		const complaint = await prisma.complaints.create({
			data: {
				parentId: parent.id,
				complaintType: data.complaintType,
				teacherId: data.teacherId || null,
				subject: data.subject,
				description: data.description,
				priority: data.priority || "LOW",
				attachmentUrl: data.attachmentUrl || null,
				status: "OPEN",
			},
		});

		// Notify teacher if complaint is about a teacher (non-blocking)
		if (data.complaintType === "TEACHER" && data.teacherId) {
			Promise.resolve().then(async () => {
				try {
					const teacher = await prisma.teachers.findUnique({
						where: { id: data.teacherId },
						include: { user: true },
					});
					if (teacher?.user) {
						await notificationService.dispatch({
							userId: teacher.user.id,
							title: "Grievance Raised Against You",
							message: `A parent has raised a complaint. Subject: ${data.subject}`,
							type: "COMPLAINT_RAISED",
						});
					}
				} catch (err) {
					console.error("Failed to notify teacher of complaint:", err);
				}
			});
		}

		// Notify all admins of new complaint (non-blocking)
		Promise.resolve().then(async () => {
			try {
				const admins = await prisma.user.findMany({
					where: { role: "ADMIN" }
				});
				const parentName = parent.user?.name || "a parent";
				for (const admin of admins) {
					await notificationService.dispatch({
						userId: admin.id,
						title: "New Parent Complaint",
						message: `New complaint raised by ${parentName}. Subject: ${data.subject}`,
						type: "COMPLAINT_RAISED",
					});
				}
			} catch (err) {
				console.error("Failed to notify admins of parent complaint:", err);
			}
		});

		return complaint;
	}

	public async replyToComplaint(userId: string, complaintId: string, message: string) {
		const reply = await prisma.complaint_replies.create({
			data: {
				complaintId,
				userId,
				message,
			},
			include: {
				user: { select: { name: true, role: true } },
			},
		});

		// Notify teacher if parent replies (non-blocking)
		Promise.resolve().then(async () => {
			try {
				const complaint = await prisma.complaints.findUnique({
					where: { id: complaintId },
					include: { teacher: { include: { user: true } } },
				});
				if (complaint?.teacher?.user) {
					await notificationService.dispatch({
						userId: complaint.teacher.user.id,
						title: "New Reply on Grievance",
						message: `A parent replied to complaint: ${complaint.subject}`,
						type: "COMPLAINT_REPLY",
					});
				}
			} catch (err) {
				console.error("Failed to notify teacher of reply:", err);
			}
		});

		return reply;
	}
}

export const parentService = new ParentService();
