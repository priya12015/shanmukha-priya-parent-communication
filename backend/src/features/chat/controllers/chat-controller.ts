import type { NextFunction, Request, Response } from "express";
import { prisma } from "../../../database";
import { AppError } from "../../../utils/app-error";
import { sendSuccess } from "../../../utils/response";
import { notificationService } from "../../../services/notification-service";

export async function getContacts(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		const role = req.user?.role;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		let contacts: any[] = [];

		if (role === "PARENT") {
			const parent = await prisma.parents.findUnique({
				where: { userId },
				include: { students: true },
			});
			if (!parent) return next(new AppError("Parent profile not found", 404));

			if (parent.students.length > 0) {
				// Find all teacher class section records matching child classes and sections
				const teacherSections = await prisma.teacher_class_sections.findMany({
					where: {
						OR: parent.students.map((s) => ({
							classId: s.classId,
							sectionId: s.sectionId,
						})),
					},
					include: {
						teacher: {
							include: {
								user: {
									select: {
										id: true,
										name: true,
										image: true,
										role: true,
									},
								},
							},
						},
					},
				});

				const uniqueTeachers = new Map();
				teacherSections.forEach((ts) => {
					if (ts.teacher?.user) {
						uniqueTeachers.set(ts.teacher.user.id, ts.teacher.user);
					}
				});
				contacts = Array.from(uniqueTeachers.values());
			}
		} else if (role === "TEACHER") {
			const teacher = await prisma.teachers.findUnique({
				where: { userId },
				include: { teacher_class_sections: true },
			});
			if (!teacher) return next(new AppError("Teacher profile not found", 404));

			if (teacher.teacher_class_sections.length > 0) {
				// Find all students in teacher's assigned class sections
				const students = await prisma.students.findMany({
					where: {
						OR: teacher.teacher_class_sections.map((tcs) => ({
							classId: tcs.classId,
							sectionId: tcs.sectionId,
						})),
					},
					include: {
						parent: {
							include: {
								user: {
									select: {
										id: true,
										name: true,
										image: true,
										role: true,
									},
								},
							},
						},
					},
				});

				const uniqueParents = new Map();
				students.forEach((student) => {
					if (student.parent?.user) {
						uniqueParents.set(student.parent.user.id, {
							...student.parent.user,
							studentName: student.name,
						});
					}
				});
				contacts = Array.from(uniqueParents.values());
			}
		}

		return sendSuccess(res, contacts, "Contacts retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function getMessages(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		const otherUserId = req.params.otherUserId as string;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const messages = await prisma.message.findMany({
			where: {
				OR: [
					{ senderId: userId, receiverId: otherUserId },
					{ senderId: otherUserId, receiverId: userId },
				],
			},
			orderBy: { createdAt: "asc" },
		});

		// Mark as read if receiver is me
		const unreadIds = messages.filter((m) => m.receiverId === userId && !m.isRead).map((m) => m.id);
		if (unreadIds.length > 0) {
			await prisma.message.updateMany({
				where: { id: { in: unreadIds } },
				data: { isRead: true },
			});
		}

		return sendSuccess(res, messages, "Messages retrieved successfully");
	} catch (error) {
		return next(error);
	}
}

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
	try {
		const userId = req.user?.id;
		const userRole = req.user?.role;
		if (!userId) return res.status(401).json({ error: "Unauthorized" });

		const { receiverId, content } = req.body;
		if (!receiverId || !content) {
			return next(new AppError("receiverId and content are required", 400));
		}

		if (content.trim().length === 0) {
			return next(new AppError("Message content cannot be empty", 400));
		}

		// Verify receiver exists
		const receiver = await prisma.user.findUnique({
			where: { id: receiverId },
		});
		if (!receiver) {
			return next(new AppError("Receiver not found", 404));
		}

		// Verify relationship
		let hasRelationship = false;

		if (userRole === "PARENT") {
			const parent = await prisma.parents.findUnique({
				where: { userId },
				include: { students: true },
			});
			const teacher = await prisma.teachers.findUnique({
				where: { userId: receiverId },
			});

			if (parent && teacher && parent.students.length > 0) {
				const match = await prisma.teacher_class_sections.findFirst({
					where: {
						teacherId: teacher.id,
						OR: parent.students.map((s) => ({
							classId: s.classId,
							sectionId: s.sectionId,
						})),
					},
				});
				hasRelationship = !!match;
			}
		} else if (userRole === "TEACHER") {
			const teacher = await prisma.teachers.findUnique({
				where: { userId },
				include: { teacher_class_sections: true },
			});
			const parent = await prisma.parents.findUnique({
				where: { userId: receiverId },
				include: { students: true },
			});

			if (parent && teacher && parent.students.length > 0 && teacher.teacher_class_sections.length > 0) {
				const match = await prisma.teacher_class_sections.findFirst({
					where: {
						teacherId: teacher.id,
						OR: parent.students.map((s) => ({
							classId: s.classId,
							sectionId: s.sectionId,
						})),
					},
				});
				hasRelationship = !!match;
			}
		}

		if (!hasRelationship) {
			return next(new AppError("You don't have permission to message this user", 403));
		}

		const message = await prisma.message.create({
			data: {
				senderId: userId,
				receiverId,
				message: content,
			},
		});

		// Trigger non-blocking notification for message receiver
		Promise.resolve().then(async () => {
			try {
				const sender = await prisma.user.findUnique({
					where: { id: userId }
				});
				const senderName = sender?.name || "Someone";
				await notificationService.dispatch({
					userId: receiverId,
					title: `New Message from ${senderName}`,
					message: content.length > 60 ? `${content.substring(0, 60)}...` : content,
					type: "MESSAGE_RECEIVED"
				});
			} catch (err) {
				console.error("Failed to dispatch message received notification:", err);
			}
		});

		return sendSuccess(res, message, "Message sent successfully");
	} catch (error) {
		return next(error);
	}
}
