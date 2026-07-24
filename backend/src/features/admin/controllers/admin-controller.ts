import type { NextFunction, Request, Response } from "express";
import { processDocument } from "../../../ai/rag/documentProcessor";
import { prisma } from "../../../database";
import { notificationService } from "../../../services/notification-service";
import { AppError } from "../../../utils/app-error";
import { sendSuccess } from "../../../utils/response";
import { runAgentOrchestrator } from "../../../ai/agents/agentOrchestrator";
import {
	createClassSchema,
	createParentSchema,
	createSectionSchema,
	createStudentSchema,
	createTeacherSchema,
} from "../schemas/admin-schemas";
import { adminService } from "../services/admin-service";
import { getFeeStructureFromRAG } from "../services/fee-rag-service";

/**
 * Get Admin Dashboard data
 */
export async function getDashboard(_req: Request, res: Response, next: NextFunction) {
	try {
		const data = await adminService.getDashboardData();
		return sendSuccess(res, data, "Dashboard data retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Create a new Teacher (Admin only)
 */
export async function createTeacher(req: Request, res: Response, next: NextFunction) {
	try {
		const parsed = createTeacherSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const teacher = await adminService.createTeacher(parsed.data);
		return sendSuccess(res, teacher, "Teacher created successfully. Welcome email sent.", 201);
	} catch (error) {
		return next(error);
	}
}

/**
 * List all Teachers with pagination and search (Admin only)
 */
export async function listTeachers(req: Request, res: Response, next: NextFunction) {
	try {
		const { page, limit, search } = req.query;
		const result = await adminService.listTeachersPaginated({
			page: page ? Number(page) : undefined,
			limit: limit ? Number(limit) : undefined,
			search: search ? String(search) : undefined,
		});
		return sendSuccess(res, result, "Teachers retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Create a new Parent (Admin only)
 */
export async function createParent(req: Request, res: Response, next: NextFunction) {
	try {
		const parsed = createParentSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const parent = await adminService.createParent(parsed.data);
		return sendSuccess(res, parent, "Parent created successfully. Welcome email sent.", 201);
	} catch (error) {
		return next(error);
	}
}

/**
 * Create a new Student with Parent accounts (Admin only)
 */
export async function createStudent(req: Request, res: Response, next: NextFunction) {
	try {
		const parsed = createStudentSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const result = await adminService.createStudent(parsed.data);
		return sendSuccess(
			res,
			result,
			"Student created successfully. Parent accounts processed.",
			201,
		);
	} catch (error) {
		return next(error);
	}
}

/**
 * List all Students with pagination and filters (Admin only)
 */
export async function listStudents(req: Request, res: Response, next: NextFunction) {
	try {
		const { page, limit, search, classId, sectionId } = req.query;
		const result = await adminService.listStudentsPaginated({
			page: page ? Number(page) : undefined,
			limit: limit ? Number(limit) : undefined,
			search: search ? String(search) : undefined,
			classId: classId ? String(classId) : undefined,
			sectionId: sectionId ? String(sectionId) : undefined,
		});
		return sendSuccess(res, result, "Students retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * List all Parents with pagination and search (Admin only)
 */
export async function listParents(req: Request, res: Response, next: NextFunction) {
	try {
		const { page, limit, search } = req.query;
		const result = await adminService.listParentsPaginated({
			page: page ? Number(page) : undefined,
			limit: limit ? Number(limit) : undefined,
			search: search ? String(search) : undefined,
		});
		return sendSuccess(res, result, "Parents retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Create a new Class (Admin only)
 */
export async function createClass(req: Request, res: Response, next: NextFunction) {
	try {
		const parsed = createClassSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const newClass = await adminService.createClass(parsed.data);
		return sendSuccess(res, newClass, "Class created successfully", 201);
	} catch (error) {
		return next(error);
	}
}

/**
 * List all Classes with Sections (Admin only)
 */
export async function listClasses(_req: Request, res: Response, next: NextFunction) {
	try {
		const classes = await adminService.listClasses();
		return sendSuccess(res, classes, "Classes retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Create a new Section within a Class (Admin only)
 */
export async function createSection(req: Request, res: Response, next: NextFunction) {
	try {
		const parsed = createSectionSchema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const section = await adminService.createSection(parsed.data);
		return sendSuccess(res, section, "Section created successfully", 201);
	} catch (error) {
		return next(error);
	}
}

/**
 * Resend credentials to existing Teacher (Admin only)
 */
export async function resendTeacherCredentials(req: Request, res: Response, next: NextFunction) {
	try {
		const { email } = req.body;
		if (!email) {
			return next(new AppError("Email is required", 400));
		}

		const result = await adminService.resendTeacherCredentials(email);
		return sendSuccess(res, result, result.message, 200);
	} catch (error) {
		return next(error);
	}
}

/**
 * Resend credentials to existing Parent (Admin only)
 */
export async function resendParentCredentials(req: Request, res: Response, next: NextFunction) {
	try {
		const { email } = req.body;
		if (!email) {
			return next(new AppError("Email is required", 400));
		}

		const result = await adminService.resendParentCredentials(email);
		return sendSuccess(res, result, result.message, 200);
	} catch (error) {
		return next(error);
	}
}

/**
 * List fees structure with aggregates (Admin only)
 */
export async function listFees(req: Request, res: Response, next: NextFunction) {
	try {
		const { page, limit, search, status, classId } = req.query;
		const result = await adminService.listFeesPaginated({
			page: page ? Number(page) : undefined,
			limit: limit ? Number(limit) : undefined,
			search: search ? String(search) : undefined,
			status: status ? String(status) : undefined,
			classId: classId ? String(classId) : undefined,
		});
		return sendSuccess(res, result, "Fees structure retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Record a fee payment (Admin only)
 */
export async function recordPayment(req: Request, res: Response, next: NextFunction) {
	try {
		const { feeId, amount, paymentMode, paidItems } = req.body;
		if (!feeId || !amount || !paymentMode) {
			return next(new AppError("feeId, amount, and paymentMode are required", 400));
		}

		const result = await adminService.recordPayment({
			feeId,
			amount: Number(amount),
			paymentMode,
			paidItems,
		});
		return sendSuccess(res, result, "Payment recorded successfully", 201);
	} catch (error) {
		return next(error);
	}
}

/**
 * List payment history globally (Admin only)
 */
export async function getPaymentHistory(req: Request, res: Response, next: NextFunction) {
	try {
		const { page, limit, search, classId } = req.query;
		const result = await adminService.listPaymentHistoryPaginated({
			page: page ? Number(page) : undefined,
			limit: limit ? Number(limit) : undefined,
			search: search ? String(search) : undefined,
			classId: classId ? String(classId) : undefined,
		});
		return sendSuccess(res, result, "Payment history retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Update the fee structure/breakdown for a student (Admin only)
 */
export async function updateFeeStructure(req: Request, res: Response, next: NextFunction) {
	try {
		const id = req.params.id as string;
		const { breakdown } = req.body;
		if (!id || !breakdown || !Array.isArray(breakdown)) {
			return next(new AppError("id and breakdown array are required", 400));
		}
		const result = await adminService.updateFeeStructure(id, breakdown);
		return sendSuccess(res, result, "Fee structure updated successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Download receipt as print-friendly HTML
 */
export async function downloadReceipt(req: Request, res: Response, next: NextFunction) {
	try {
		const { paymentId } = req.params;
		const payment = (await prisma.fee_payments.findUnique({
			where: { id: paymentId as string },
			include: {
				fee: {
					include: {
						student: {
							include: {
								classes: true,
								sections: true,
							},
						},
					},
				},
			},
		})) as any;

		if (!payment) {
			return res.status(404).send("<h1>Receipt not found</h1>");
		}

		const html = `
<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="UTF-8">
	<title>Receipt ${payment.receiptNumber}</title>
	<style>
		body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #333; }
		.receipt-box { max-width: 800px; margin: auto; padding: 30px; border: 1px solid #eee; box-shadow: 0 0 10px rgba(0, 0, 0, 0.15); border-radius: 8px; }
		.header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #3b82f6; padding-bottom: 20px; }
		.school-title { font-size: 24px; font-weight: bold; color: #1e3a8a; }
		.receipt-title { font-size: 28px; font-weight: bold; color: #3b82f6; text-transform: uppercase; }
		.details-table { width: 100%; margin-top: 40px; border-collapse: collapse; }
		.details-table td { padding: 10px; border-bottom: 1px solid #eee; }
		.details-table td.label { font-weight: bold; color: #666; width: 30%; }
		.amount-box { margin-top: 40px; background-color: #f3f4f6; padding: 20px; border-radius: 6px; text-align: right; }
		.amount-label { font-size: 14px; color: #666; }
		.amount-value { font-size: 28px; font-weight: bold; color: #1e3a8a; }
		.footer { margin-top: 50px; text-align: center; color: #999; font-size: 12px; border-top: 1px solid #eee; padding-top: 20px; }
		@media print {
			body { padding: 0; }
			.receipt-box { border: none; box-shadow: none; }
			.no-print { display: none; }
		}
	</style>
</head>
<body>
	<div class="receipt-box">
		<div class="header">
			<div>
				<div class="school-title">Excel Academy</div>
				<div style="font-size: 12px; color: #666;">123 Education Way, Learning City</div>
			</div>
			<div class="receipt-title">Receipt</div>
		</div>

		<table class="details-table">
			<tr>
				<td class="label">Receipt Number</td>
				<td>${payment.receiptNumber}</td>
			</tr>
			<tr>
				<td class="label">Payment Date</td>
				<td>${new Date(payment.paymentDate).toLocaleDateString()}</td>
			</tr>
			<tr>
				<td class="label">Student Name</td>
				<td>${payment.fee.student.name}</td>
			</tr>
			<tr>
				<td class="label">Roll Number</td>
				<td>${payment.fee.student.rollNumber || "N/A"}</td>
			</tr>
			<tr>
				<td class="label">Class / Section</td>
				<td>${payment.fee.student.classes.name} - ${payment.fee.student.sections.name}</td>
			</tr>
			<tr>
				<td class="label">Payment Mode</td>
				<td>${payment.paymentMode}</td>
			</tr>
			<tr>
				<td class="label">Total Academic Fee</td>
				<td>₹${payment.fee.totalFee.toLocaleString()}</td>
			</tr>
			<tr>
				<td class="label">Total Paid So Far</td>
				<td>₹${payment.fee.paidAmount.toLocaleString()}</td>
			</tr>
			<tr>
				<td class="label">Outstanding Balance</td>
				<td>₹${payment.fee.pendingAmount.toLocaleString()}</td>
			</tr>
		</table>

		<div class="amount-box">
			<div class="amount-label">Amount Paid</div>
			<div class="amount-value">₹${payment.amount.toLocaleString()}</div>
		</div>

		<div style="margin-top: 30px; text-align: center;" class="no-print">
			<button onclick="window.print()" style="padding: 10px 20px; font-size: 14px; background-color: #3b82f6; color: white; border: none; border-radius: 4px; cursor: pointer;">Print Receipt</button>
		</div>

		<div class="footer">
			Thank you for your payment. This is a computer-generated receipt and does not require a physical signature.
		</div>
	</div>
</body>
</html>
		`;
		res.setHeader("Content-Type", "text/html");
		return res.send(html);
	} catch (error) {
		return next(error);
	}
}

/**
 * List all school documents / circulars (Admin only)
 */
export async function listDocuments(req: Request, res: Response, next: NextFunction) {
	try {
		const { category } = req.query;
		const docs = await adminService.listDocuments(category ? String(category) : undefined);
		return sendSuccess(res, docs, "Documents retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Upload a document (Admin only)
 */
export async function uploadDocument(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) {
			return res.status(401).json({ error: "Unauthorized" });
		}

		const { title, category, description, fileName, fileType, fileData } = req.body;
		if (!title || !fileName || !fileData) {
			return next(new AppError("title, fileName, and fileData are required", 400));
		}

		const doc = await adminService.uploadDocument(userId, {
			title,
			category,
			description,
			fileName,
			fileType,
			fileData,
		});

		// Parse base64 and feed to RAG
		if (fileType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf")) {
			let base64Data = fileData;
			if (fileData.startsWith("data:")) {
				const parts = fileData.split(",");
				if (parts.length > 1) {
					base64Data = parts[1];
				}
			}
			const buffer = Buffer.from(base64Data, "base64");
			processDocument(doc.id, buffer)
				.then(async ({ chunksCreated }) => {
					console.log(`[RAG] Document "${doc.title}" processed via admin: ${chunksCreated} chunks`);
					
					// Automatically update fee structures for all classes if this is a fee-related document
					if (title.toLowerCase().includes("fee") || category?.toLowerCase() === "fee") {
						try {
							console.log("[RAG Fees] Fee document detected. Triggering automatic fee structure update for all classes...");
							const classes = await prisma.classes.findMany();
							for (const schoolClass of classes) {
								console.log(`[RAG Fees] Extracting and updating fees for class ${schoolClass.name}...`);
								const ragBreakdown = await getFeeStructureFromRAG(schoolClass.name).catch(() => null);
								if (ragBreakdown) {
									// 1. Populate the new fee_structures table as the source of truth
									for (const item of ragBreakdown) {
										await prisma.fee_structures.upsert({
											where: {
												className_feeComponent: {
													className: schoolClass.name,
													feeComponent: item.name
												}
											},
											update: {
												amount: item.amount
											},
											create: {
												className: schoolClass.name,
												feeComponent: item.name,
												amount: item.amount
											}
										});
									}
									console.log(`[RAG Fees] Populated fee_structures table for class ${schoolClass.name}.`);

									// 2. Cascade changes to existing students in this class
									const totalFee = ragBreakdown.reduce((sum: number, item: any) => sum + item.amount, 0);
									const studentFees = await prisma.student_fees.findMany({
										where: { student: { classId: schoolClass.id } }
									});
									for (const sf of studentFees) {
										let mergedBreakdown = [...ragBreakdown];
										if (sf.breakdown) {
											try {
												const oldBreakdown = JSON.parse(sf.breakdown as string);
												mergedBreakdown = mergedBreakdown.map(newB => {
													const oldItem = oldBreakdown.find((o: any) => o.name === newB.name);
													if (oldItem) {
														// Preserve custom transportation fee amount
														if (newB.name === "Transportation Fee") {
															return { ...newB, amount: oldItem.amount, paid: oldItem.paid || 0 };
														}
														return { ...newB, paid: oldItem.paid || 0 };
													}
													return newB;
												});
											} catch (e) {
												console.error("Failed to parse existing fee breakdown", e);
											}
										}

										const newTotalFee = mergedBreakdown.reduce((sum: number, item: any) => sum + Number(item.amount), 0);
										const newPaidAmount = mergedBreakdown.reduce((sum: number, item: any) => sum + Number(item.paid), 0);
										const newPending = Math.max(0, newTotalFee - newPaidAmount);
										const status = newPending <= 0 ? "PAID" : (newPaidAmount > 0 ? "PARTIALLY_PAID" : "PENDING");
										
										await prisma.student_fees.update({
											where: { id: sf.id },
											data: {
												totalFee: newTotalFee,
												paidAmount: newPaidAmount,
												pendingAmount: newPending,
												status: status,
												breakdown: JSON.stringify(mergedBreakdown)
											}
										});
									}
									console.log(`[RAG Fees] Updated fees for ${studentFees.length} students in ${schoolClass.name}.`);
								}
							}
							console.log(`[RAG Fees] Finished auto-updating fee structures from document upload.`);
						} catch (e) {
							console.error(`[RAG Fees] Error auto-updating fee structures:`, e);
						}
					}
				})
				.catch((err) => {
					console.error(`[RAG] Failed to process document "${doc.title}":`, err);
				});
		}

		return sendSuccess(res, doc, "Document uploaded successfully", 201);
	} catch (error) {
		return next(error);
	}
}

/**
 * List announcements (Admin only)
 */
export async function listAnnouncements(_req: Request, res: Response, next: NextFunction) {
	try {
		const announcements = await adminService.listAnnouncements();
		return sendSuccess(res, announcements, "Announcements retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Create announcement (Admin only)
 */
export async function createAnnouncement(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) {
			return res.status(401).json({ error: "Unauthorized" });
		}

		const { title, content, targetType, classId, sectionId } = req.body;
		if (!title || !content) {
			return next(new AppError("title and content are required", 400));
		}

		const announcement = await adminService.createAnnouncement(userId, {
			title,
			content,
			targetType,
			classId,
			sectionId,
		});

		return sendSuccess(res, announcement, "Announcement created successfully", 201);
	} catch (error) {
		return next(error);
	}
}

/**
 * Get a teacher's timetable
 */
export async function getTeacherTimetable(req: Request, res: Response, next: NextFunction) {
	try {
		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid teacher ID", 400));
		}
		const result = await adminService.getTeacherTimetable(id);
		return sendSuccess(res, result, "Teacher timetable retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Add an entry to a teacher's timetable
 */
export async function addTeacherTimetableEntry(req: Request, res: Response, next: NextFunction) {
	try {
		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid teacher ID", 400));
		}
		const { teacherClassSectionId, dayOfWeek, startTime, endTime, room } = req.body;
		if (!teacherClassSectionId || !dayOfWeek || !startTime || !endTime) {
			return next(new AppError("teacherClassSectionId, dayOfWeek, startTime, and endTime are required", 400));
		}
		const result = await adminService.addTeacherTimetableEntry(id, {
			teacherClassSectionId,
			dayOfWeek,
			startTime,
			endTime,
			room,
		});
		return sendSuccess(res, result, "Timetable entry created successfully", 201);
	} catch (error) {
		return next(error);
	}
}

/**
 * Delete a timetable entry
 */
export async function deleteTeacherTimetableEntry(req: Request, res: Response, next: NextFunction) {
	try {
		const id = req.params.id as string;
		const result = await adminService.deleteTeacherTimetableEntry(id);
		return sendSuccess(res, result, "Timetable entry deleted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function deleteTeacher(req: Request, res: Response, next: NextFunction) {
	try {
		const id = req.params.id as string;
		await adminService.deleteTeacher(id);
		return sendSuccess(res, null, "Teacher deleted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function deleteStudent(req: Request, res: Response, next: NextFunction) {
	try {
		const id = req.params.id as string;
		await adminService.deleteStudent(id);
		return sendSuccess(res, null, "Student deleted successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * List all parent complaints (Admin only)
 */
export async function listComplaints(req: Request, res: Response, next: NextFunction) {
	try {
		const complaints = await prisma.complaints.findMany({
			include: {
				parent: {
					include: { user: { select: { name: true } } }
				},
				teacher: {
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

/**
 * Reply to a complaint (Admin only)
 */
export async function adminReplyToComplaint(req: Request, res: Response, next: NextFunction) {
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

		// Notify parent and teacher of admin reply (non-blocking)
		Promise.resolve().then(async () => {
			try {
				const complaint = await prisma.complaints.findUnique({
					where: { id: complaintId },
					include: { 
						parent: { include: { user: true } },
						teacher: { include: { user: true } }
					},
				});
				// Notify Parent
				if (complaint?.parent?.user) {
					await notificationService.dispatch({
						userId: complaint.parent.user.id,
						title: "Admin Replied on Grievance",
						message: `Administrator replied to complaint: ${complaint.subject}`,
						type: "COMPLAINT_REPLY",
					});
				}
				// Notify Assigned Teacher if applicable
				if (complaint?.teacher?.user) {
					await notificationService.dispatch({
						userId: complaint.teacher.user.id,
						title: "Admin Replied on Grievance",
						message: `Administrator replied to complaint: ${complaint.subject}`,
						type: "COMPLAINT_REPLY",
					});
				}
			} catch (err) {
				console.error("Failed to notify users of admin reply:", err);
			}
		});

		return sendSuccess(res, reply, "Reply posted successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Update complaint status (Admin only)
 */
export async function updateComplaintStatus(req: Request, res: Response, next: NextFunction) {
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

/**
 * Get all notifications for the admin user
 */
export async function getAdminNotifications(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const notifications = await notificationService.getUserNotifications(userId);
		return sendSuccess(res, notifications, "Admin notifications retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Get unread notifications count for the admin user
 */
export async function getAdminUnreadCount(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const count = await notificationService.getUserUnreadCount(userId);
		return sendSuccess(res, { unreadCount: count }, "Admin unread count retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

/**
 * Mark a single notification as read for the admin user
 */
export async function markAdminNotificationAsRead(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		const notificationId = req.params.notificationId as string;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const notification = await notificationService.markUserNotificationAsRead(notificationId, userId);
		return sendSuccess(res, notification, "Admin notification marked as read");
	} catch (error) {
		return next(error);
	}
}

/**
 * Mark all notifications as read for the admin user
 */
export async function markAllAdminNotificationsAsRead(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const result = await notificationService.markAllUserNotificationsAsRead(userId);
		return sendSuccess(res, result, "All admin notifications marked as read");
	} catch (error) {
		return next(error);
	}
}

/**
 * Delete a document and its RAG data (Admin only)
 */
export async function deleteDocument(req: Request, res: Response, next: NextFunction) {
	try {
		const id = req.params.id as string;
		if (!id) {
			return next(new AppError("Document ID is required", 400));
		}
		await adminService.deleteDocument(id);
		return sendSuccess(res, null, "Document completely deleted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function listFeeDeadlines(req: Request, res: Response, next: NextFunction) {
	try {
		const deadlines = await adminService.listFeeDeadlines();
		return sendSuccess(res, deadlines, "Fee deadlines fetched successfully");
	} catch (error) {
		return next(error);
	}
}

export async function setFeeDeadline(req: Request, res: Response, next: NextFunction) {
	try {
		const data = req.body;
		if (!data.className || !data.feeComponent || !data.deadlineDate) {
			return next(new AppError("Class Name, Fee Component, and Deadline Date are required", 400));
		}
		const deadline = await adminService.setFeeDeadline(data);
		
		// Trigger the AI Agent Orchestrator in the background to dispatch alerts based on the new deadline
		setTimeout(async () => {
			try {
				const activeStudents = await prisma.students.findMany({ where: { status: 'ACTIVE' }, select: { id: true } });
				for (let i = 0; i < activeStudents.length; i += 5) {
					const batch = activeStudents.slice(i, i + 5);
					await Promise.allSettled(batch.map(s => runAgentOrchestrator(s.id)));
				}
			} catch (e) {
				console.error("Failed to trigger background agent refresh:", e);
			}
		}, 100);

		return sendSuccess(res, deadline, "Fee deadline set successfully");
	} catch (error) {
		return next(error);
	}
}

export async function updateFeeDeadline(req: Request, res: Response, next: NextFunction) {
	try {
		const id = req.params.id as string;
		const data = req.body;
		if (!id) {
			return next(new AppError("Deadline ID is required", 400));
		}
		if (!data.className || !data.feeComponent || !data.deadlineDate) {
			return next(new AppError("Class Name, Fee Component, and Deadline Date are required", 400));
		}
		const deadline = await adminService.updateFeeDeadline(id, data);
		
		// Trigger the AI Agent Orchestrator in the background to dispatch alerts based on the updated deadline
		setTimeout(async () => {
			try {
				const activeStudents = await prisma.students.findMany({ where: { status: 'ACTIVE' }, select: { id: true } });
				for (let i = 0; i < activeStudents.length; i += 5) {
					const batch = activeStudents.slice(i, i + 5);
					await Promise.allSettled(batch.map(s => runAgentOrchestrator(s.id)));
				}
			} catch (e) {
				console.error("Failed to trigger background agent refresh:", e);
			}
		}, 100);

		return sendSuccess(res, deadline, "Fee deadline updated successfully");
	} catch (error) {
		return next(error);
	}
}

export async function triggerAgentAlerts(req: Request, res: Response, next: NextFunction) {
	try {
		const result = await adminService.checkAndAlertFeeDeadlines();
		return sendSuccess(res, result, "Agent alerts triggered successfully");
	} catch (error) {
		return next(error);
	}
}

export async function getAttendanceHistory(req: Request, res: Response, next: NextFunction) {
	try {
		const { page = 1, limit = 20, studentId } = req.query;
		const whereClause: any = {};
		
		if (studentId) {
			whereClause.studentId = String(studentId);
		}

		const skip = (Number(page) - 1) * Number(limit);
		const history = await prisma.attendance_history.findMany({
			where: whereClause,
			include: {
				student: { select: { name: true, rollNumber: true } },
				teacher: { select: { user: { select: { name: true } } } }
			},
			orderBy: { changedAt: 'desc' },
			skip,
			take: Number(limit)
		});
		
		const total = await prisma.attendance_history.count({ where: whereClause });

		return sendSuccess(res, { data: history, total, page: Number(page), limit: Number(limit) }, "Attendance history fetched successfully");
	} catch (error) {
		return next(error);
	}
}
