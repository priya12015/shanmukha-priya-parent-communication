import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../../database";
import { notificationService } from "../../../services/notification-service";
import { AppError } from "../../../utils/app-error";
import { sendSuccess } from "../../../utils/response";
import { parentService } from "../services/parent-service";

export async function getParentDashboard(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) {
			return res.status(401).json({ error: "Unauthorized" });
		}

		const data = await parentService.getDashboardData(userId);
		return sendSuccess(res, data, "Parent dashboard retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function getParentCalendar(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parent = await prisma.parents.findUnique({
			where: { userId },
			include: { students: { include: { classes: true } } }
		});
		if (!parent) return next(new AppError("Parent profile not found", 404));

		const student = parent.students[0];
		if (!student) return res.status(404).json({ error: "Student not found" });

		const className = student.classes.name;

		// 1. Fetch Calendar Events
		const events = await prisma.calendar_events.findMany({
			where: {
				status: 'APPROVED',
				OR: [
					{ applicableClasses: { has: 'ALL' } },
					{ applicableClasses: { has: className } }
				]
			},
			orderBy: { startDate: 'asc' }
		});

		// 2. Fetch Assignments
		const assignments = await prisma.assignments.findMany({
			where: { classId: student.classId },
			include: { subject: true }
		});

		// 3. Fetch Exams
		const exams = await prisma.exams.findMany({
			where: { classId: student.classId },
			include: { subject: true }
		});

		// 4. Fetch PTM Bookings
		const ptmBookings = await prisma.ptm_bookings.findMany({
			where: { studentId: student.id, parentId: parent.id },
			include: { teachers: { include: { user: true } } }
		});

		// 5. Fetch Fee Deadlines
		const feeDeadlines = await prisma.fee_deadlines.findMany({
			where: {
				OR: [
					{ className: 'ALL' },
					{ className: className }
				]
			}
		});

		// Standardize and merge them all
		const calendarEventsList = [
			...events.map(e => ({
				id: e.id,
				title: e.title,
				description: e.description || '',
				startDate: e.startDate.toISOString(),
				endDate: (e.endDate || e.startDate).toISOString(),
				category: e.eventType || 'EVENT',
				applicableClasses: e.applicableClasses,
				status: e.status
			})),
			...assignments.map(a => ({
				id: `assignment-${a.id}`,
				title: `[Homework] ${a.title}`,
				description: a.description || `Subject: ${a.subject.name}`,
				startDate: a.dueDate.toISOString(),
				endDate: a.dueDate.toISOString(),
				category: 'DEADLINE',
				applicableClasses: [className],
				status: 'ACTIVE'
			})),
			...exams.map(ex => ({
				id: `exam-${ex.id}`,
				title: `[Exam] ${ex.name} (${ex.subject.name})`,
				description: ex.syllabusUrl ? `Syllabus: ${ex.syllabusUrl}` : 'Class Examination',
				startDate: ex.examDate.toISOString(),
				endDate: ex.examDate.toISOString(),
				category: 'EXAM',
				applicableClasses: [className],
				status: 'ACTIVE'
			})),
			...ptmBookings.map(p => ({
				id: `ptm-${p.id}`,
				title: `[PTM Meeting] ${p.teachers.user.name}`,
				description: p.notes || 'Parent-Teacher Meeting',
				startDate: p.bookingTime.toISOString(),
				endDate: p.bookingTime.toISOString(),
				category: 'PTM',
				applicableClasses: [className],
				status: p.status
			})),
			...feeDeadlines.map(f => ({
				id: `fee-${f.id}`,
				title: `[Fee Due] ${f.feeComponent}`,
				description: `Payment deadline for ${f.feeComponent}`,
				startDate: f.deadlineDate.toISOString(),
				endDate: f.deadlineDate.toISOString(),
				category: 'DEADLINE',
				applicableClasses: [f.className],
				status: f.status
			}))
		];

		// Sort all chronologically by start date
		calendarEventsList.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());

		return sendSuccess(res, calendarEventsList, "Calendar retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function bookPtm(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const result = await parentService.bookPtm(userId, req.body);
		return sendSuccess(res, result, "PTM booked successfully");
	} catch (error) {
		return next(error);
	}
}

export async function updateParentPtmStatus(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid PTM ID", 400));
		}
		const { status } = req.body;
		if (!status) return next(new AppError("Status is required", 400));

		const result = await parentService.updatePtmStatus(userId, id, status);
		return sendSuccess(res, result, "PTM status updated successfully");
	} catch (error) {
		return next(error);
	}
}

export async function deleteParentPtm(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { id } = req.params;
		if (typeof id !== "string") {
			return next(new AppError("Invalid PTM ID", 400));
		}

		await parentService.deletePtm(userId, id);
		return sendSuccess(res, null, "PTM booking deleted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function payFee(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const result = await parentService.payFee(userId, req.body);
		return sendSuccess(res, result, "Fee payment processed successfully");
	} catch (error) {
		return next(error);
	}
}

export async function raiseComplaint(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const result = await parentService.raiseComplaint(userId, req.body);
		return sendSuccess(res, result, "Complaint raised successfully");
	} catch (error) {
		return next(error);
	}
}

export async function replyToComplaint(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		const complaintId = req.params.complaintId;
		if (typeof complaintId !== "string") {
			return next(new AppError("Invalid complaint ID", 400));
		}
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const result = await parentService.replyToComplaint(userId, complaintId, req.body.message);
		return sendSuccess(res, result, "Reply posted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function updateParentProfile(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const schema = z.object({
			name: z.string().min(2, "Name must be at least 2 characters"),
			email: z.string().email("Invalid email address"),
			phone: z.string().regex(/^\d{10}$/, "Phone number must be exactly 10 digits"),
		});

		const parsed = schema.safeParse(req.body);
		if (!parsed.success) {
			return next(new AppError("Invalid input: " + parsed.error.issues[0]?.message, 400));
		}

		const { name, phone, email } = parsed.data;

		// Update User fields
		await prisma.user.update({
			where: { id: userId },
			data: { name, email, phoneNumber: phone },
		});

		// Update Parents fields
		await prisma.parents.update({
			where: { userId },
			data: { phone },
		});

		return sendSuccess(res, null, "Profile updated successfully");
	} catch (error) {
		return next(error);
	}
}

export async function getNotifications(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parent = await prisma.parents.findUnique({ where: { userId } });
		if (!parent) return next(new AppError("Parent profile not found", 404));

		const notifications = await notificationService.getParentNotifications(parent.id);
		return sendSuccess(res, notifications, "Notifications retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function getUnreadCount(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parent = await prisma.parents.findUnique({ where: { userId } });
		if (!parent) return next(new AppError("Parent profile not found", 404));

		const count = await notificationService.getUnreadCount(parent.id);
		return sendSuccess(res, { unreadCount: count }, "Unread count retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function markNotificationAsRead(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		const notificationId = req.params.notificationId as string;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parent = await prisma.parents.findUnique({ where: { userId } });
		if (!parent) return next(new AppError("Parent profile not found", 404));

		const notification = await notificationService.markAsRead(notificationId, parent.id);
		return sendSuccess(res, notification, "Notification marked as read");
	} catch (error) {
		return next(error);
	}
}

export async function markAllAsRead(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parent = await prisma.parents.findUnique({ where: { userId } });
		if (!parent) return next(new AppError("Parent profile not found", 404));

		const result = await notificationService.markAllAsRead(parent.id);
		return sendSuccess(res, result, "All notifications marked as read");
	} catch (error) {
		return next(error);
	}
}
export async function deleteNotification(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		const notificationId = req.params.notificationId as string;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parent = await prisma.parents.findUnique({ where: { userId } });
		if (!parent) return next(new AppError("Parent profile not found", 404));

		await notificationService.deleteNotification(notificationId, parent.id);
		return sendSuccess(res, null, "Notification deleted successfully");
	} catch (error) {
		return next(error);
	}
}

export async function downloadParentReceipt(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const parent = await prisma.parents.findUnique({ where: { userId } });
		if (!parent) return next(new AppError("Parent profile not found", 404));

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

		if (payment.fee?.student?.parentId !== parent.id) {
			return res.status(403).send("<h1>Forbidden: You are not authorized to view this receipt</h1>");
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
				<td>\${payment.receiptNumber}</td>
			</tr>
			<tr>
				<td class="label">Payment Date</td>
				<td>\${new Date(payment.paymentDate).toLocaleDateString()}</td>
			</tr>
			<tr>
				<td class="label">Student Name</td>
				<td>\${payment.fee.student.name}</td>
			</tr>
			<tr>
				<td class="label">Roll Number</td>
				<td>\${payment.fee.student.rollNumber || "N/A"}</td>
			</tr>
			<tr>
				<td class="label">Class / Section</td>
				<td>\${payment.fee.student.classes.name} - \${payment.fee.student.sections.name}</td>
			</tr>
			<tr>
				<td class="label">Payment Mode</td>
				<td>\${payment.paymentMode}</td>
			</tr>
			<tr>
				<td class="label">Total Academic Fee</td>
				<td>₹\${payment.fee.totalFee.toLocaleString()}</td>
			</tr>
			<tr>
				<td class="label">Total Paid So Far</td>
				<td>₹\${payment.fee.paidAmount.toLocaleString()}</td>
			</tr>
			<tr>
				<td class="label">Outstanding Balance</td>
				<td>₹\${payment.fee.pendingAmount.toLocaleString()}</td>
			</tr>
		</table>

		<div class="amount-box">
			<div class="amount-label">Amount Paid</div>
			<div class="amount-value">₹\${payment.amount.toLocaleString()}</div>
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
