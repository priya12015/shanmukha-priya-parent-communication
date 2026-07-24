import { prisma } from "../database";
import { AppError } from "../utils/app-error";
import { initDeliveryRecords, markPortalRead } from './deliveryService';
import { emailService } from './email-service';
import { sendSMS } from './smsService';

export type NotificationType =
	| "PTM_BOOKED"
	| "PTM_ACCEPTED"
	| "PTM_REJECTED"
	| "ASSIGNMENT_CREATED"
	| "MESSAGE_RECEIVED"
	| "ANNOUNCEMENT_CREATED"
	| "WELCOME_ACCOUNT"
	| "PASSWORD_RESET"
	| "OTP"
	| "FEE_ALERT"
	| "EXAM_SCHEDULED"
	| "EXAM_RESULT_PUBLISHED"
	| "ATTENDANCE_MARKED"
	| "COMPLAINT_REPLY"
	| "COMPLAINT_STATUS_UPDATE";

export interface NotificationData {
	userId: string;
	title: string;
	message: string;
	type: NotificationType | string;
	// Optional context for emails/SMS
	email?: string;
	phone?: string;
	name?: string;
	tempPassword?: string;
	role?: "PARENT" | "TEACHER" | "ADMIN";
	url?: string;
	otp?: string;
	studentName?: string;
	feeComponent?: string;
	amount?: number;
	dueDate?: Date;
	alertType?: string;
}

export class NotificationService {
	/**
	 * Main dispatcher for all application notifications.
	 * Decides whether to send Email, SMS, Portal DB records based on type.
	 */
	public async dispatch(data: NotificationData) {
		try {
			// Pre-fetch user data if missing and we might need it
			if (!data.email || !data.phone || !data.name) {
				const user = await prisma.user.findUnique({ where: { id: data.userId } });
				if (user) {
					if (!data.email) data.email = user.email;
					if (!data.name) data.name = user.name;
				}
				if (!data.phone) {
					const parent = await prisma.parents.findUnique({ where: { userId: data.userId } });
					if (parent && parent.phone) data.phone = parent.phone;
					if (!data.phone) {
						const teacher = await prisma.teachers.findUnique({ where: { userId: data.userId } });
						if (teacher && teacher.phone) data.phone = teacher.phone;
					}
				}
			}

			// Route based on type
			switch (data.type) {
				case "WELCOME_ACCOUNT":
					if (data.email && data.name && data.tempPassword && data.role) {
						await emailService.sendWelcomeEmail(data.userId, data.email, data.name, data.tempPassword, data.role as any);
					}
					break;
				
				case "PASSWORD_RESET":
					if (data.email && data.name && data.url) {
						await emailService.sendResetPasswordEmail(data.email, data.name, data.url);
					}
					break;
				
				case "OTP":
					if (data.email && data.name && data.otp) {
						await emailService.sendForgotPasswordOtp(data.email, data.name, data.otp);
					}
					break;
				
				case "FEE_ALERT":
					await this.createNotification(data);
					if (data.email && data.studentName && data.amount && data.dueDate) {
						await emailService.sendFeeAlertEmail(data.userId, data.email, data.studentName, data.feeComponent || "Fee", data.amount, data.dueDate, data.alertType || "FEE");
					}
					if (data.phone) {
						await sendSMS(data.phone, data.message, "FEE_ALERT");
					}
					break;
				
				case "ANNOUNCEMENT_CREATED":
					await this.createNotification(data);
					if (data.phone) {
						await sendSMS(data.phone, data.message, "ANNOUNCEMENT");
					}
					break;
				
				case "COMPLAINT_REPLY":
				case "COMPLAINT_STATUS_UPDATE":
					await this.createNotification(data);
					if (data.email) {
						// Optionally send email if we added a method, else fallback to portal
					}
					break;

				case "EXAM_RESULT_PUBLISHED":
				case "ATTENDANCE_MARKED":
				case "MESSAGE_RECEIVED":
					// Portal-only real-time notification
					await this.createNotification(data);
					break;

				default:
					// Standard portal notification for PTMs, Assignments, etc.
					await this.createNotification(data);
					break;
			}
		} catch (error) {
			console.error(`[NotificationDispatcher] Failed to dispatch ${data.type}:`, error);
		}
	}

	/**
	 * Create a portal notification for a user
	 */
	public async createNotification(data: NotificationData) {
		try {
			const notification = await prisma.notifications.create({
				data: {
					userId: data.userId,
					title: data.title,
					message: data.message,
					type: data.type,
					isRead: false,
				},
			});

			// Auto-create delivery tracking records for all channels
			await initDeliveryRecords(notification.id);

			return notification;
		} catch (error) {
			console.error("Failed to create notification:", error);
			// Don't throw - notifications should not break the main flow
			return null;
		}
	}

	/**
	 * Get all notifications for a parent (unread first)
	 */
	public async getParentNotifications(parentId: string) {
		try {
			const parentProfile = await prisma.parents.findUnique({
				where: { id: parentId },
			});
			if (!parentProfile) {
				throw new AppError("Parent profile not found", 404);
			}

			return await prisma.notifications.findMany({
				where: { userId: parentProfile.userId },
				orderBy: [{ isRead: "asc" }, { createdAt: "desc" }],
				take: 50,
			});
		} catch (error) {
			console.error("Failed to fetch notifications:", error);
			throw new AppError("Failed to fetch notifications", 500);
		}
	}

	/**
	 * Mark notification as read
	 */
	public async markAsRead(notificationId: string, parentId: string) {
		try {
			const parentProfile = await prisma.parents.findUnique({
				where: { id: parentId },
			});
			if (!parentProfile) {
				throw new AppError("Parent profile not found", 404);
			}

			const updated = await prisma.notifications.update({
				where: { id: notificationId, userId: parentProfile.userId },
				data: { isRead: true },
			});
			await markPortalRead(notificationId);
			return updated;
		} catch (error) {
			console.error("Failed to mark notification as read:", error);
			throw new AppError("Failed to update notification", 500);
		}
	}

	/**
	 * Mark all notifications as read for a parent
	 */
	public async markAllAsRead(parentId: string) {
		try {
			const parentProfile = await prisma.parents.findUnique({
				where: { id: parentId },
			});
			if (!parentProfile) {
				throw new AppError("Parent profile not found", 404);
			}

			const unread = await prisma.notifications.findMany({
				where: { userId: parentProfile.userId, isRead: false },
				select: { id: true }
			});
			
			const updated = await prisma.notifications.updateMany({
				where: { userId: parentProfile.userId, isRead: false },
				data: { isRead: true },
			});
			
			await Promise.all(unread.map(n => markPortalRead(n.id)));
			return updated;
		} catch (error) {
			console.error("Failed to mark all notifications as read:", error);
			throw new AppError("Failed to update notifications", 500);
		}
	}

	/**
	 * Notify parent that PTM has been booked
	 */
	public async notifyPtmBooked(bookingId: string) {
		try {
			const booking = await prisma.ptm_bookings.findUnique({
				where: { id: bookingId },
				include: { parents: true, students: true },
			});

			if (!booking?.parents) return null;

			return await this.createNotification({
				userId: booking.parents.userId,
				title: "PTM Booking Confirmation",
				message: `Your meeting request for ${booking.students?.name || "your student"} on ${new Date(booking.bookingTime).toLocaleDateString()} has been submitted. Awaiting teacher confirmation.`,
				type: "PTM_BOOKED",
			});
		} catch (error) {
			console.error("Failed to notify PTM booked:", error);
			return null;
		}
	}

	/**
	 * Notify parent that PTM has been accepted
	 */
	public async notifyPtmAccepted(bookingId: string) {
		try {
			const booking = await prisma.ptm_bookings.findUnique({
				where: { id: bookingId },
				include: {
					parents: true,
					students: true,
					teachers: { include: { user: true } },
				},
			});

			if (!booking?.parents) return null;

			return await this.createNotification({
				userId: booking.parents.userId,
				title: "PTM Approved",
				message: `Your PTM meeting for ${booking.students?.name || "your student"} on ${new Date(booking.bookingTime).toLocaleDateString()} has been confirmed by ${booking.teachers?.user?.name || "the teacher"}.`,
				type: "PTM_ACCEPTED",
			});
		} catch (error) {
			console.error("Failed to notify PTM accepted:", error);
			return null;
		}
	}

	/**
	 * Notify parent that PTM has been rejected
	 */
	public async notifyPtmRejected(bookingId: string, reason?: string) {
		try {
			const booking = await prisma.ptm_bookings.findUnique({
				where: { id: bookingId },
				include: {
					parents: true,
					students: true,
					teachers: { include: { user: true } },
				},
			});

			if (!booking?.parents) return null;

			const reasonText = reason ? ` Reason: ${reason}` : "";
			return await this.createNotification({
				userId: booking.parents.userId,
				title: "PTM Not Available",
				message: `Your PTM meeting request for ${booking.students?.name || "your student"} on ${new Date(booking.bookingTime).toLocaleDateString()} has been declined by ${booking.teachers?.user?.name || "the teacher"}.${reasonText}`,
				type: "PTM_REJECTED",
			});
		} catch (error) {
			console.error("Failed to notify PTM rejected:", error);
			return null;
		}
	}

	/**
	 * Notify parents about new assignment
	 */
	public async notifyAssignmentCreated(assignmentId: string) {
		try {
			const assignment = await prisma.assignments.findUnique({
				where: { id: assignmentId },
				include: {
					subject: true,
				},
			});

			if (!assignment) return null;

			const students = await prisma.students.findMany({
				where: {
					classId: assignment.classId,
					sectionId: assignment.sectionId,
				},
				include: {
					parent: true,
				},
			});

			const parentUserIds = new Set<string>();
			students.forEach((student) => {
				if (student.parent?.userId) {
					parentUserIds.add(student.parent.userId);
				}
			});

			const notifications = await Promise.all(
				Array.from(parentUserIds).map((userId) =>
					this.createNotification({
						userId,
						title: `New Assignment: ${assignment.title}`,
						message: `A new assignment "${assignment.title}" has been created for ${assignment.subject?.name || "your student's class"}. Due date: ${new Date(assignment.dueDate).toLocaleDateString()}`,
						type: "ASSIGNMENT_CREATED",
					}),
				),
			);

			return notifications;
		} catch (error) {
			console.error("Failed to notify assignment created:", error);
			return null;
		}
	}

	/**
	 * Delete a notification
	 */
	public async deleteNotification(notificationId: string, parentId: string) {
		try {
			const parentProfile = await prisma.parents.findUnique({
				where: { id: parentId },
			});
			if (!parentProfile) {
				throw new AppError("Parent profile not found", 404);
			}

			return await prisma.notifications.delete({
				where: { id: notificationId, userId: parentProfile.userId },
			});
		} catch (error) {
			console.error("Failed to delete notification:", error);
			throw new AppError("Failed to delete notification", 500);
		}
	}

	/**
	 * Get unread notification count for parent
	 */
	public async getUnreadCount(parentId: string) {
		try {
			const parentProfile = await prisma.parents.findUnique({
				where: { id: parentId },
			});
			if (!parentProfile) return 0;

			return await prisma.notifications.count({
				where: { userId: parentProfile.userId, isRead: false },
			});
		} catch (error) {
			console.error("Failed to get unread count:", error);
			return 0;
		}
	}

	/**
	 * Get all notifications for a user by userId
	 */
	public async getUserNotifications(userId: string) {
		try {
			return await prisma.notifications.findMany({
				where: { userId },
				orderBy: [{ isRead: "asc" }, { createdAt: "desc" }],
				take: 50,
			});
		} catch (error) {
			console.error("Failed to fetch user notifications:", error);
			throw new AppError("Failed to fetch notifications", 500);
		}
	}

	/**
	 * Get unread count for a user by userId
	 */
	public async getUserUnreadCount(userId: string) {
		try {
			return await prisma.notifications.count({
				where: { userId, isRead: false },
			});
		} catch (error) {
			console.error("Failed to get user unread count:", error);
			return 0;
		}
	}

	/**
	 * Mark notification as read by notificationId and userId
	 */
	public async markUserNotificationAsRead(notificationId: string, userId: string) {
		try {
			const updated = await prisma.notifications.update({
				where: { id: notificationId, userId },
				data: { isRead: true },
			});
			await markPortalRead(notificationId);
			return updated;
		} catch (error) {
			console.error("Failed to mark user notification as read:", error);
			throw new AppError("Failed to update notification", 500);
		}
	}

	/**
	 * Mark all notifications as read by userId
	 */
	public async markAllUserNotificationsAsRead(userId: string) {
		try {
			const unread = await prisma.notifications.findMany({
				where: { userId, isRead: false },
				select: { id: true }
			});
			
			const updated = await prisma.notifications.updateMany({
				where: { userId, isRead: false },
				data: { isRead: true },
			});
			
			await Promise.all(unread.map(n => markPortalRead(n.id)));
			return updated;
		} catch (error) {
			console.error("Failed to mark all user notifications as read:", error);
			throw new AppError("Failed to update notifications", 500);
		}
	}

	/**
	 * Notify parents and teacher about new exam syllabus
	 */
	public async notifySyllabusAdded(examId: string) {
		try {
			const exam = await prisma.exams.findUnique({
				where: { id: examId },
				include: {
					subject: true,
					class: true,
					section: true,
				},
			});

			if (!exam) return null;

			// Get parents
			const students = await prisma.students.findMany({
				where: {
					classId: exam.classId,
					sectionId: exam.sectionId,
				},
				include: {
					parent: { include: { user: true } },
				},
			});

			const userIds = new Set<string>();
			students.forEach((student) => {
				if (student.parent?.user?.id) {
					userIds.add(student.parent.user.id);
				}
			});

			// Get teacher
			const teacherSections = await prisma.teacher_class_sections.findMany({
				where: {
					classId: exam.classId,
					sectionId: exam.sectionId,
					subjectId: exam.subjectId,
				},
				include: {
					teacher: { include: { user: true } },
				},
			});
			teacherSections.forEach((ts) => {
				if (ts.teacher?.user?.id) {
					userIds.add(ts.teacher.user.id);
				}
			});

			const notifications = await Promise.all(
				Array.from(userIds).map((userId) =>
					this.createNotification({
						userId,
						title: `Syllabus Added: ${exam.name}`,
						message: `The syllabus for "${exam.name}" (${exam.subject?.name || ""}) has been updated.`,
						type: "EXAM_SCHEDULED",
					}),
				),
			);

			return notifications;
		} catch (error) {
			console.error("Failed to notify syllabus added:", error);
			return null;
		}
	}
}

export const notificationService = new NotificationService();
