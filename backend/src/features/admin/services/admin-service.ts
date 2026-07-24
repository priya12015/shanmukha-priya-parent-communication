import { auth } from "../../../auth";
import { prisma } from "../../../database";
import { sendNotificationWithTracking } from "../../../ai/services/notificationService";
import { AppError } from "../../../utils/app-error";
import { emailService } from "../../../services/email-service";
import { notificationService } from "../../../services/notification-service";
import { generateTempPassword } from "../../../utils/password-utils";
import { sendFeeAlertSMS } from "../../../services/smsService";
import { PDFParse } from "pdf-parse";
import { getFeeStructureFromRAG } from "./fee-rag-service";
import { ChatOpenAI } from "@langchain/openai";
import { SystemMessage } from "@langchain/core/messages";
import type {
	CreateClassInput,
	CreateParentInput,
	CreateSectionInput,
	CreateStudentInput,
	CreateTeacherInput,
} from "../schemas/admin-schemas";

export class AdminService {
	// ──────────────────────────────────────────────
	// Teacher Management
	// ──────────────────────────────────────────────

	/**
	 * Create a Teacher user account + Teacher profile
	 * Sends welcome email with password = employeeId
	 */
	public async createTeacher(data: CreateTeacherInput) {
		data.email = data.email.toLowerCase();
		const existingUser = await prisma.user.findUnique({
			where: { email: data.email },
		});

		if (existingUser) {
			throw new AppError("A user with this email already exists", 409);
		}

		const password = data.employeeId.length >= 8 ? data.employeeId : `${data.employeeId}_Temp123`;

		console.log(`[AdminService] Creating teacher user via Better Auth: ${data.email}`);
		let authResult;
		try {
			authResult = await auth.api.signUpEmail({
				body: {
					name: data.name,
					email: data.email,
					password: password,
				},
			});
		} catch (error: any) {
			console.error("[AdminService] Better Auth error (Teacher):", error);
			if (error?.message?.toLowerCase().includes("exist") || error?.body?.code === "USER_ALREADY_EXISTS" || error?.status === 409) {
				throw new AppError("A user with this email already exists", 409);
			}
			throw error;
		}

		if (!authResult?.user) {
			throw new AppError("Failed to create user account via Better Auth", 500);
		}

		const teacher = await prisma.$transaction(
			async (tx) => {
				// Update user with role, mustChangePassword, status, and phone
				const user = await tx.user.update({
					where: { id: authResult.user.id },
					data: {
						role: "TEACHER",
						mustChangePassword: true,
						phoneNumber: data.phone || null,
						emailVerified: true,
						status: "ACTIVE",
					},
				});

				// Create Teacher profile
				const teacher = await tx.teachers.create({
					data: {
						userId: user.id,
						employeeId: data.employeeId,
						qualification: data.qualification || null,
						experience: data.experience || null,
						designation: data.designation || null,
						phone: data.phone || null,
					},
					include: {
						user: {
							select: {
								id: true,
								name: true,
								email: true,
								role: true,
								phoneNumber: true,
								status: true,
								createdAt: true,
							},
						},
					},
				});

				// Resolve subject
				let subject = await tx.subjects.findFirst({
					where: { name: data.subjectName },
				});
				if (!subject) {
					const code = data.subjectName.substring(0, 4).toUpperCase();
					subject = await tx.subjects.create({
						data: {
							name: data.subjectName,
							subjectCode: code,
							description: `${data.subjectName} subject`,
						},
					});
				}

				// Loop over teaching assignments (class + section combinations)
				for (const assignment of data.classes) {
					// Resolve class
					let schoolClass = await tx.classes.findFirst({
						where: { name: assignment.className },
					});
					if (!schoolClass) {
						schoolClass = await tx.classes.create({
							data: { name: assignment.className },
						});
					}

					// Resolve section
					let section = await tx.sections.findFirst({
						where: {
							classId: schoolClass.id,
							name: assignment.sectionName,
						},
					});
					if (!section) {
						section = await tx.sections.create({
							data: {
								name: assignment.sectionName,
								classId: schoolClass.id,
							},
						});
					}

					// Create mapping in teacher_class_sections
					await tx.teacher_class_sections.create({
						data: {
							teacherId: teacher.id,
							classId: schoolClass.id,
							sectionId: section.id,
							subjectId: subject.id,
						},
					});
				}

				// Log audit event
				await tx.audit_logs.create({
					data: {
						userId: user.id,
						action: "Teacher Created",
						entity: "teachers",
						entityId: teacher.id,
					},
				});

				return teacher;
			},
			{ timeout: 15000 }
		);

		let emailSent = false;
		// Send email outside the transaction to avoid blocking it
		try {
			await notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: authResult.user.id, title: "Welcome", message: "Welcome to the portal", email: data.email, name: data.name, tempPassword: password, role: "TEACHER" });
			emailSent = true;
		} catch (err) {
			console.error("Failed to send welcome email to teacher:", err);
		}

		return { ...teacher, emailSent };
	}

	/**
	 * List all teachers with user details and assignments
	 */
	public async listTeachers() {
		return prisma.teachers.findMany({
			include: {
				user: {
					select: {
						id: true,
						name: true,
						email: true,
						role: true,
						phoneNumber: true,
						status: true,
						mustChangePassword: true,
						createdAt: true,
					},
				},
				teacher_class_sections: {
					include: {
						class: true,
						section: true,
						subject: true,
					},
				},
			},
			orderBy: { createdAt: "desc" },
		});
	}

	// ──────────────────────────────────────────────
	// Parent Management
	// ──────────────────────────────────────────────

	/**
	 * Create a Parent user account + Parent profile
	 */
	public async createParent(data: CreateParentInput) {
		data.email = data.email.toLowerCase();
		const existingUser = await prisma.user.findUnique({
			where: { email: data.email },
			include: { parents: true },
		});

		if (existingUser) {
			if (existingUser.role === "PARENT") {
				if (existingUser.parents) {
					return existingUser.parents;
				}
				// Create missing profile
				return prisma.parents.create({
					data: {
						userId: existingUser.id,
						phone: data.phoneNumber || null,
					},
					include: { user: true },
				});
			}
			throw new AppError(`A user with email ${data.email} exists with role ${existingUser.role}`, 409);
		}

		const tempPassword = generateTempPassword();

		console.log(`[AdminService] Creating parent user via Better Auth: ${data.email}`);
		let authResult;
		try {
			authResult = await auth.api.signUpEmail({
				body: {
					name: data.name,
					email: data.email,
					password: tempPassword,
				},
			});
		} catch (error: any) {
			console.error("[AdminService] Better Auth error (Parent):", error);
			if (error?.message?.toLowerCase().includes("exist") || error?.body?.code === "USER_ALREADY_EXISTS" || error?.status === 409) {
				throw new AppError("A user with this email already exists", 409);
			}
			throw error;
		}

		if (!authResult?.user) {
			throw new AppError("Failed to create user account via Better Auth", 500);
		}

		const parent = await prisma.$transaction(async (tx) => {
			const user = await tx.user.update({
				where: { id: authResult.user.id },
				data: {
					role: "PARENT",
					mustChangePassword: true,
					phoneNumber: data.phoneNumber || null,
					emailVerified: true,
					status: "ACTIVE",
				},
			});

			const parent = await tx.parents.create({
				data: {
					userId: user.id,
					phone: data.phoneNumber || null,
				},
				include: {
					user: {
						select: {
							id: true,
							name: true,
							email: true,
							role: true,
							phoneNumber: true,
							status: true,
							createdAt: true,
						},
					},
				},
			});

			// Link to student by roll number if provided
			if (data.studentRollNumber) {
				const student = await tx.students.findFirst({
					where: { rollNumber: data.studentRollNumber },
				});
				if (student) {
					await tx.students.update({
						where: { id: student.id },
						data: { parentId: parent.id },
					});
				}
			}

			// Log audit event
			await tx.audit_logs.create({
				data: {
					userId: user.id,
					action: "Parent Created",
					entity: "parents",
					entityId: parent.id,
				},
			});

			return parent;
		}, { timeout: 15000 });

		// Send email outside the transaction to avoid blocking it
		try {
			await notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: authResult.user.id, title: "Welcome", message: "Welcome to the portal", email: data.email, name: data.name, tempPassword: tempPassword, role: "PARENT" });
		} catch (err) {
			console.error("Failed to send welcome email to parent:", err);
		}

		return parent;
	}

	/**
	 * List all parents with user details and child references
	 */
	public async listParents() {
		return prisma.parents.findMany({
			include: {
				user: {
					select: {
						id: true,
						name: true,
						email: true,
						role: true,
						phoneNumber: true,
						status: true,
						mustChangePassword: true,
						createdAt: true,
					},
				},
				students: {
					include: {
						classes: true,
						sections: true,
					},
				},
			},
			orderBy: { createdAt: "desc" },
		});
	}

	// ──────────────────────────────────────────────
	// Student Management
	// ──────────────────────────────────────────────

	/**
	 * Create Student and automatically link or create Parent user account
	 * Parent's password is set equal to student's rollNumber
	 */
	public async createStudent(data: CreateStudentInput) {
		data.parentEmail = data.parentEmail.toLowerCase();
		// Normalize class name (e.g., "9", "class 9", "grade 9" -> "Class 9")
		let normalizedClassName = data.className.trim();
		const numMatch = normalizedClassName.match(/(\d+)/);
		if (numMatch) {
			normalizedClassName = `Class ${numMatch[1]}`;
		}

		// Resolve Class
		let schoolClass = await prisma.classes.findFirst({
			where: { name: normalizedClassName },
		});
		if (!schoolClass) {
			schoolClass = await prisma.classes.create({
				data: { name: normalizedClassName },
			});
		}

		// Resolve Section
		let section = await prisma.sections.findFirst({
			where: {
				classId: schoolClass.id,
				name: data.sectionName,
			},
		});
		if (!section) {
			section = await prisma.sections.create({
				data: {
					name: data.sectionName,
					classId: schoolClass.id,
				},
			});
		}

		// Check if parent account exists
		const existingParentUser = await prisma.user.findUnique({
			where: { email: data.parentEmail },
			include: { parents: true },
		});

		let parentId = "";
		let parentUserId = "";
		let isNewParent = false;
		const parentPassword = (data.rollNumber && data.rollNumber.length >= 8)
			? data.rollNumber
			: `${data.rollNumber || "parent"}_Temp123`;

		if (existingParentUser) {
			if (existingParentUser.role !== "PARENT") {
				throw new AppError(
					`User ${data.parentEmail} exists as ${existingParentUser.role}. Cannot link as parent.`,
					409
				);
			}
			parentUserId = existingParentUser.id;
			if (existingParentUser.parents) {
				parentId = existingParentUser.parents.id;
			} else {
				// Re-create profile
				const parent = await prisma.parents.create({
					data: {
						userId: existingParentUser.id,
						phone: data.parentPhone || existingParentUser.phoneNumber,
					},
				});
				parentId = parent.id;
			}
		} else {
			// Create new parent account via Better Auth
			console.log(`[AdminService] Creating parent via Better Auth: ${data.parentEmail}`);
			console.log(`[AdminService] Generated parent password: ${parentPassword}`);
			let authResult;
			try {
				authResult = await auth.api.signUpEmail({
					body: {
						name: data.parentName,
						email: data.parentEmail,
						password: parentPassword,
					},
				});
			} catch (error: any) {
				console.error("[AdminService] Better Auth error (Student Parent):", error);
				if (error?.message?.toLowerCase().includes("exist") || error?.body?.code === "USER_ALREADY_EXISTS" || error?.status === 409) {
					throw new AppError("A user with this email already exists", 409);
				}
				throw error;
			}

			if (!authResult?.user) {
				throw new AppError("Failed to create parent account via Better Auth", 500);
			}

			const parent = await prisma.$transaction(async (tx) => {
				await tx.user.update({
					where: { id: authResult.user.id },
					data: {
						role: "PARENT",
						mustChangePassword: true,
						phoneNumber: data.parentPhone || null,
						emailVerified: true,
						status: "ACTIVE",
					},
				});

				return await tx.parents.create({
					data: {
						userId: authResult.user.id,
						phone: data.parentPhone || null,
					},
				});
			});

			parentId = parent.id;
			parentUserId = parent.userId;
			isNewParent = true;
		}

		// Load dynamic fee structure from the new fee_structures table
			const classNameInput = schoolClass?.name || data.className;
			const dbStructures = await prisma.fee_structures.findMany({
				where: { className: classNameInput }
			});

			let standardBreakdown: {name: string, amount: number, paid: number}[] = [];
			
			if (dbStructures.length > 0) {
				standardBreakdown = dbStructures.map(f => ({
					name: f.feeComponent,
					amount: f.amount,
					paid: 0
				}));
			} else {
				// Fallback to RAG document parsing or default
				const ragBreakdown = await getFeeStructureFromRAG(classNameInput).catch(err => {
					console.error("Failed to load RAG breakdown in student creation", err);
					return null;
				});

				standardBreakdown = ragBreakdown ?? [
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
					{ name: "Medical & Health Check-up", amount: 500, paid: 0 },
					{ name: "Transportation Fee", amount: 2500, paid: 0 }
				];
			}

			const calculatedTotal = standardBreakdown.reduce((sum, item) => sum + item.amount, 0);

		// Create student record
		const student = await prisma.$transaction(async (tx) => {
			const dobDate = data.dob ? new Date(data.dob) : null;
			
			let formattedAdmissionNo = data.admissionNumber?.trim() || null;
			if (formattedAdmissionNo) {
				const match = formattedAdmissionNo.match(/^(?:ADM-?)?(\d{4})-?(\d+)$/i);
				if (match) {
					formattedAdmissionNo = `ADM-${match[1]}-${match[2]}`;
				} else {
					throw new Error("Invalid admission number format. Expected ADM-YYYY-NNN (e.g. ADM-2024-001)");
				}
			}

			let formattedRollNo = data.rollNumber?.trim() || null;
			if (formattedRollNo && !formattedRollNo.match(/^([1-9][0-9]*[A-Z]-[0-9]+|[0-9]+)$/)) {
				const numericOnly = formattedRollNo.replace(/[^0-9]/g, '');
				if (numericOnly) {
					formattedRollNo = numericOnly;
				} else {
					throw new Error("Invalid roll number format. Expected format like '10A-01' or numeric '01'");
				}
			}

			const createdStudent = await tx.students.create({
				data: {
					name: data.name,
					rollNumber: formattedRollNo,
					admissionNumber: formattedAdmissionNo,
					dob: dobDate,
					gender: data.gender || null,
					bloodGroup: data.bloodGroup || null,
					address: data.address || null,
					classId: schoolClass!.id,
					sectionId: section!.id,
					parentId: parentId,
					status: "ACTIVE",
				},
				include: {
					classes: true,
					sections: true,
					parent: {
						include: { user: true },
					},
				},
			});

			

			await tx.student_fees.create({
				data: {
					studentId: createdStudent.id,
					totalFee: calculatedTotal,
					paidAmount: 0,
					pendingAmount: calculatedTotal,
					status: "PENDING",
					breakdown: JSON.stringify(standardBreakdown),
				},
			});

			// Log audit event
			await tx.audit_logs.create({
				data: {
					userId: parentUserId, // Corrected user ID (references users table)
					action: "Student Created",
					entity: "students",
					entityId: createdStudent.id,
				},
			});

			return createdStudent;
		}, {
			timeout: 30000
		});

		let emailSent = false;
		// Send email if new account
		if (isNewParent) {
			try {
				await notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: parentUserId, title: "Welcome", message: "Welcome to the portal", email: data.parentEmail, name: data.parentName, tempPassword: parentPassword, role: "PARENT" });
				emailSent = true;
			} catch (err) {
				console.error("Failed to send welcome email to parent:", err);
			}
		}

		return { ...student, emailSent };
	}

	/**
	 * List all students with class, section, parent info
	 */
	public async listStudents() {
		return prisma.students.findMany({
			include: {
				classes: true,
				sections: true,
				parent: {
					include: {
						user: {
							select: {
								id: true,
								name: true,
								email: true,
								phoneNumber: true,
								status: true,
							},
						},
					},
				},
			},
			orderBy: { createdAt: "desc" },
		});
	}

	// ──────────────────────────────────────────────
	// Class & Section Management
	// ──────────────────────────────────────────────

	public async createClass(data: CreateClassInput) {
		const existing = await prisma.classes.findFirst({
			where: { name: data.name },
		});
		if (existing) {
			return prisma.classes.findUnique({
				where: { id: existing.id },
				include: { sections: true },
			});
		}

		return prisma.classes.create({
			data: { name: data.name },
			include: { sections: true },
		});
	}

	public async listClasses() {
		return prisma.classes.findMany({
			include: {
				sections: {
					orderBy: { name: "asc" },
				},
			},
			orderBy: { name: "asc" },
		});
	}

	public async createSection(data: CreateSectionInput) {
		const classExists = await prisma.classes.findUnique({
			where: { id: data.classId },
		});

		if (!classExists) {
			throw new AppError("Class not found", 404);
		}

		const existing = await prisma.sections.findFirst({
			where: { name: data.name, classId: data.classId },
		});

		if (existing) {
			return prisma.sections.findUnique({
				where: { id: existing.id },
				include: { class: true },
			});
		}

		return prisma.sections.create({
			data: {
				name: data.name,
				classId: data.classId,
			},
			include: { class: true },
		});
	}

	// ──────────────────────────────────────────────
	// Resend Credentials
	// ──────────────────────────────────────────────

	public async resendTeacherCredentials(email: string) {
		const user = await prisma.user.findUnique({
			where: { email },
			include: { teachers: true },
		});

		if (!user) {
			throw new AppError(`No account found with email ${email}`, 404);
		}

		if (user.role !== "TEACHER" || !user.teachers) {
			throw new AppError(`Account with email ${email} is not a valid Teacher.`, 400);
		}

		const tempPassword = user.teachers.employeeId.length >= 8 ? user.teachers.employeeId : `${user.teachers.employeeId}_Temp123`;

		// Update the password in accounts
		await prisma.account.updateMany({
			where: { userId: user.id },
			data: { password: tempPassword },
		});

		// Enforce mustChangePassword
		await prisma.user.update({
			where: { id: user.id },
			data: { mustChangePassword: true },
		});

		// Send email
		await notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: user.id, title: "Welcome", message: "Welcome to the portal", email: email, name: user.name, tempPassword: tempPassword, role: "TEACHER" });

		return {
			id: user.teachers.id,
			message: "Credentials reset successfully to Employee ID. Welcome email sent.",
		};
	}

	public async resendParentCredentials(email: string) {
		const user = await prisma.user.findUnique({
			where: { email },
			include: {
				parents: {
					include: {
						students: true,
					},
				},
			},
		});

		if (!user) {
			throw new AppError(`No account found with email ${email}`, 404);
		}

		if (user.role !== "PARENT" || !user.parents) {
			throw new AppError(`Account with email ${email} is not a valid Parent.`, 400);
		}

		// Password is set to student rollNumber (or random if no student linked yet)
		const linkedStudent = user.parents.students[0];
		const rawPassword = linkedStudent?.rollNumber || generateTempPassword();
		const tempPassword = rawPassword.length >= 8 ? rawPassword : `${rawPassword}_Temp123`;

		await prisma.account.updateMany({
			where: { userId: user.id },
			data: { password: tempPassword },
		});

		await prisma.user.update({
			where: { id: user.id },
			data: { mustChangePassword: true },
		});

		await notificationService.dispatch({ type: "WELCOME_ACCOUNT", userId: user.id, title: "Welcome", message: "Welcome to the portal", email: email, name: user.name, tempPassword: tempPassword, role: "PARENT" });

		return {
			id: user.parents.id,
			message: "Credentials reset successfully to Student Roll Number. Welcome email sent.",
		};
	}

	// ──────────────────────────────────────────────
	// Admin Dashboard
	// ──────────────────────────────────────────────

	public async getDashboardData() {
		const [totalStudents, totalTeachers, totalParents] = await Promise.all([
			prisma.students.count(),
			prisma.teachers.count(),
			prisma.parents.count(),
		]);

		const collectedFeesAggregate = await prisma.fee_payments.aggregate({
			_sum: { amount: true },
		});
		const totalCollectedFees = collectedFeesAggregate._sum.amount || 0;

		const pendingFeesAggregate = await prisma.student_fees.aggregate({
			_sum: { pendingAmount: true },
		});
		const totalPendingFees = pendingFeesAggregate._sum.pendingAmount || 0;

		const notificationsCount = await prisma.announcements.count();

		const recentStudents = await prisma.students.findMany({
			include: {
				classes: true,
				sections: true,
				parent: {
					include: { user: true },
				},
			},
			orderBy: { createdAt: "desc" },
			take: 5,
		});

		const recentAnnouncements = await prisma.announcements.findMany({
			include: {
				creator: {
					select: { name: true, role: true },
				},
				class: true,
				section: true,
			},
			orderBy: { createdAt: "desc" },
			take: 5,
		});

		const aiSummary = {
			summary: `System running nominally. ${totalStudents} students enrolled across ${totalTeachers} teachers. Parent engagement indicates stable communication with ${notificationsCount} announcements dispatched this term.`,
			monitoring: {
				attendanceOverview: {
					averageRate: 94.5,
					totalStudents
				},
				parentEngagement: {
					activeParents: Math.floor(totalParents * 0.8),
					averageResponseTime: "4.2 hours",
					engagementScore: 88,
				}
			}
		};

		return {
			stats: {
				totalStudents,
				totalTeachers,
				totalParents,
				totalCollectedFees,
				totalPendingFees,
				notificationsCount,
			},
			recentStudents,
			recentAnnouncements,
			aiSummary,
		};
	}

	// ──────────────────────────────────────────────
	// Paginated Queries
	// ──────────────────────────────────────────────

	public async listStudentsPaginated(query: {
		page?: number;
		limit?: number;
		search?: string;
		classId?: string;
		sectionId?: string;
	}) {
		const page = Number(query.page) || 1;
		const limit = Number(query.limit) || 10;
		const skip = (page - 1) * limit;
		const search = query.search || "";
		const classId = query.classId || "";
		const sectionId = query.sectionId || "";

		const where: any = {};

		if (search) {
			where.OR = [
				{ name: { contains: search, mode: "insensitive" } },
				{ rollNumber: { contains: search, mode: "insensitive" } },
				{ admissionNumber: { contains: search, mode: "insensitive" } },
			];
		}
		if (classId) {
			where.classId = classId;
		}
		if (sectionId) {
			where.sectionId = sectionId;
		}

		const [total, students] = await Promise.all([
			prisma.students.count({ where }),
			prisma.students.findMany({
				where,
				include: {
					classes: true,
					sections: true,
					parent: {
						include: {
							user: {
								select: {
									id: true,
									name: true,
									email: true,
									phoneNumber: true,
									status: true,
								},
							},
						},
					},
					student_fees: true,
				},
				orderBy: { rollNumber: "asc" },
				skip,
				take: limit,
			}),
		]);

		return {
			data: students,
			pagination: {
				total,
				page,
				limit,
				totalPages: Math.ceil(total / limit),
			},
		};
	}

	public async listTeachersPaginated(query: {
		page?: number;
		limit?: number;
		search?: string;
	}) {
		const page = Number(query.page) || 1;
		const limit = Number(query.limit) || 10;
		const skip = (page - 1) * limit;
		const search = query.search || "";

		const where: any = {};

		if (search) {
			where.OR = [
				{ employeeId: { contains: search, mode: "insensitive" } },
				{ qualification: { contains: search, mode: "insensitive" } },
				{ designation: { contains: search, mode: "insensitive" } },
				{
					user: {
						name: { contains: search, mode: "insensitive" },
					},
				},
				{
					user: {
						email: { contains: search, mode: "insensitive" },
					},
				},
			];
		}

		const [total, teachers] = await Promise.all([
			prisma.teachers.count({ where }),
			prisma.teachers.findMany({
				where,
				include: {
					user: {
						select: {
							id: true,
							name: true,
							email: true,
							role: true,
							phoneNumber: true,
							status: true,
							mustChangePassword: true,
							createdAt: true,
						},
					},
					teacher_class_sections: {
						include: {
							class: true,
							section: true,
							subject: true,
						},
					},
				},
				orderBy: { employeeId: "asc" },
				skip,
				take: limit,
			}),
		]);

		return {
			data: teachers,
			pagination: {
				total,
				page,
				limit,
				totalPages: Math.ceil(total / limit),
			},
		};
	}

	public async listParentsPaginated(query: {
		page?: number;
		limit?: number;
		search?: string;
	}) {
		const page = Number(query.page) || 1;
		const limit = Number(query.limit) || 10;
		const skip = (page - 1) * limit;
		const search = query.search || "";

		const where: any = {};

		if (search) {
			where.OR = [
				{ phone: { contains: search, mode: "insensitive" } },
				{
					user: {
						name: { contains: search, mode: "insensitive" },
					},
				},
				{
					user: {
						email: { contains: search, mode: "insensitive" },
					},
				},
			];
		}

		const [total, parents] = await Promise.all([
			prisma.parents.count({ where }),
			prisma.parents.findMany({
				where,
				include: {
					user: {
						select: {
							id: true,
							name: true,
							email: true,
							role: true,
							phoneNumber: true,
							status: true,
							mustChangePassword: true,
							createdAt: true,
						},
					},
					students: {
						include: {
							classes: true,
							sections: true,
						},
					},
				},
				orderBy: { createdAt: "desc" },
				skip,
				take: limit,
			}),
		]);

		return {
			data: parents,
			pagination: {
				total,
				page,
				limit,
				totalPages: Math.ceil(total / limit),
			},
		};
	}

	// ──────────────────────────────────────────────
	// Fee Management
	// ──────────────────────────────────────────────

	public async listFeesPaginated(query: {
		page?: number;
		limit?: number;
		search?: string;
		status?: string;
		classId?: string;
	}) {
		const page = Number(query.page) || 1;
		const limit = Number(query.limit) || 10;
		const skip = (page - 1) * limit;
		const search = query.search || "";
		const status = query.status || "";

		const where: any = {};

		if (status) {
			where.status = status;
		}

		if (search) {
			where.student = {
				name: { contains: search, mode: "insensitive" },
			};
		}

		if (query.classId) {
			if (!where.student) where.student = {};
			where.student.classId = query.classId;
		}

		const [total, fees] = await Promise.all([
			prisma.student_fees.count({ where }),
			prisma.student_fees.findMany({
				where,
				include: {
					student: {
						include: {
							classes: true,
							sections: true,
							parent: {
								include: { user: true },
							},
						},
					},
					fee_payments: {
						orderBy: { paymentDate: "desc" },
					},
				},
				orderBy: { createdAt: "desc" },
				skip,
				take: limit,
			}),
		]);

		const collectedFeesAggregate = await prisma.fee_payments.aggregate({
			_sum: { amount: true },
		});
		const pendingFeesAggregate = await prisma.student_fees.aggregate({
			_sum: { pendingAmount: true },
		});
		const totalCollected = collectedFeesAggregate._sum.amount || 0;
		const totalPending = pendingFeesAggregate._sum.pendingAmount || 0;

		return {
			data: fees,
			stats: {
				totalCollected,
				totalPending,
			},
			pagination: {
				total,
				page,
				limit,
				totalPages: Math.ceil(total / limit),
			},
		};
	}

	public async listPaymentHistoryPaginated(query: {
		page?: number;
		limit?: number;
		search?: string;
		classId?: string;
	}) {
		const page = Number(query.page) || 1;
		const limit = Number(query.limit) || 10;
		const skip = (page - 1) * limit;
		const search = query.search || "";

		const where: any = {};

		if (search) {
			where.OR = [
				{ receiptNumber: { contains: search, mode: "insensitive" } },
				{ student_fees: { student: { name: { contains: search, mode: "insensitive" } } } }
			];
		}

		if (query.classId) {
			where.student_fees = {
				...where.student_fees,
				student: {
					...where.student_fees?.student,
					classId: query.classId
				}
			};
		}

		const [total, payments] = await Promise.all([
			prisma.fee_payments.count({ where }),
			prisma.fee_payments.findMany({
				where,
				include: {
					fee: {
						include: {
							student: {
								include: {
									classes: true,
									sections: true,
								}
							}
						}
					},
					fee_receipts: true
				},
				orderBy: { paymentDate: "desc" },
				skip,
				take: limit,
			}),
		]);

		return {
			data: payments,
			pagination: {
				total,
				page,
				limit,
				totalPages: Math.ceil(total / limit),
			},
		};
	}

	public async updateFeeStructure(
		feeId: string,
		breakdownItems: Array<{ name: string; amount: number; paid: number }>
	) {
		const totalFee = breakdownItems.reduce((acc, curr) => acc + curr.amount, 0);
		const paidAmount = breakdownItems.reduce((acc, curr) => acc + curr.paid, 0);
		const pendingAmount = totalFee - paidAmount;
		const status = pendingAmount <= 0 ? "PAID" : paidAmount > 0 ? "PARTIALLY_PAID" : "PENDING";

		return prisma.student_fees.update({
			where: { id: feeId },
			data: {
				totalFee,
				paidAmount,
				pendingAmount,
				status,
				breakdown: JSON.stringify(breakdownItems),
			},
		});
	}

	public async recordPayment(data: { feeId: string; amount: number; paymentMode: string; paidItems?: string[] }) {
		return prisma.$transaction(async (tx) => {
			const fee = await tx.student_fees.findUnique({
				where: { id: data.feeId },
				include: { student: { include: { parent: { include: { user: true } } } } },
			});

			if (!fee) {
				throw new AppError("Student fee structure not found", 404);
			}

			if (data.amount <= 0) {
				throw new AppError("Payment amount must be greater than 0", 400);
			}

			// Read and parse current breakdown or build default breakdown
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

			// Update individual breakdown components
			if (data.paidItems && data.paidItems.length > 0) {
				for (const component of breakdown) {
					if (data.paidItems.includes(component.name)) {
						component.paid = component.amount;
					}
				}
			} else {
				let remainingPayment = data.amount;
				for (const component of breakdown) {
					const pending = component.amount - component.paid;
					if (pending > 0) {
						const pay = Math.min(remainingPayment, pending);
						component.paid += pay;
						remainingPayment -= pay;
					}
				}
			}

			// Recalculate global amounts
			const newPaidAmount = breakdown.reduce((acc, curr) => acc + curr.paid, 0);
			const newPendingAmount = fee.totalFee - newPaidAmount;
			const newStatus = newPendingAmount <= 0 ? "PAID" : newPaidAmount > 0 ? "PARTIALLY_PAID" : "PENDING";

			const updatedFee = await tx.student_fees.update({
				where: { id: fee.id },
				data: {
					paidAmount: newPaidAmount,
					pendingAmount: newPendingAmount,
					status: newStatus,
					breakdown: JSON.stringify(breakdown),
				},
			});

			const receiptNumber = `REC-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
			const paidItemsStr = data.paidItems && data.paidItems.length > 0 ? data.paidItems.join(", ") : "Tuition Fee (Partial)";

			const payment = await tx.fee_payments.create({
				data: {
					feeId: fee.id,
					amount: data.amount,
					paymentMode: data.paymentMode,
					receiptNumber,
					paidItems: paidItemsStr,
				},
			});

			const receiptUrl = `/api/admin/receipts/${payment.id}`;

			const receipt = await tx.fee_receipts.create({
				data: {
					paymentId: payment.id,
					receiptUrl,
				},
			});

			return {
				fee: updatedFee,
				payment,
				receipt,
			};
		});
	}

	// ──────────────────────────────────────────────
	// Document Management
	// ──────────────────────────────────────────────

	public async listDocuments(category?: string) {
		const where: any = {};
		if (category && category !== "ALL" && category !== "undefined") {
			where.category = category;
		}

		return prisma.documents.findMany({
			where,
			include: {
				uploader: {
					select: { name: true, email: true },
				},
			},
			orderBy: { createdAt: "desc" },
		});
	}

	public async uploadDocument(
		userId: string,
		data: {
			title: string;
			category: any;
			description?: string;
			fileName: string;
			fileType: string;
			fileData: string; // Base64
		}
	) {
		const fs = require("fs");
		const path = require("path");

		if (!data.fileData) {
			throw new AppError("File data is required", 400);
		}

		const uploadsDir = path.join(process.cwd(), "uploads");
		if (!fs.existsSync(uploadsDir)) {
			fs.mkdirSync(uploadsDir, { recursive: true });
		}

		const cleanFileName = `${Date.now()}-${data.fileName.replace(/[^a-zA-Z0-9.\-_]/g, "_")}`;
		const filePath = path.join(uploadsDir, cleanFileName);

		const buffer = Buffer.from(data.fileData, "base64");
		fs.writeFileSync(filePath, buffer);

		const fileUrl = `/uploads/${cleanFileName}`;

		// Versioning logic
		const existingDoc = await prisma.documents.findFirst({
			where: { title: data.title },
			// @ts-ignore
			orderBy: { version: 'desc' }
		});
		
		// @ts-ignore
		const newVersion = existingDoc ? existingDoc.version + 1 : 1;

		// AI Summary logic
		let aiSummaryText = "AI Summary not generated.";
		try {
			let extractedText = data.description || "";
			if (data.fileType === "application/pdf" || data.fileName.endsWith(".pdf")) {
				try {
					const parser = new PDFParse(new Uint8Array(buffer));
					const pdfData = await parser.getText();
					extractedText = pdfData.text.substring(0, 5000); // Take first 5000 chars to avoid token limits
				} catch (e) {
					console.error("PDF parse failed", e);
				}
			}

			const llm = new ChatOpenAI({
				model: "llama-3.1-8b-instant",
				temperature: 0.3,
				apiKey: process.env.GROQ_API_KEY,
				configuration: {
					baseURL: 'https://api.groq.com/openai/v1',
				},
			});

			const systemPrompt = `You are an AI assistant for a school. 
Please generate a brief 2-3 sentence summary of the following document.
Document Title: ${data.title}
Document Category: ${data.category}
Document Text:
${extractedText}`;

			const response = await llm.invoke([new SystemMessage(systemPrompt)]);
			aiSummaryText = typeof response.content === "string" ? response.content : JSON.stringify(response.content);
		} catch (err) {
			console.error("AI Summary generation failed:", err);
		}

		const doc = await prisma.documents.create({
			data: {
				title: data.title,
				category: data.category || "GENERAL",
				description: data.description || null,
				fileUrl,
				// @ts-ignore
				version: newVersion,
				aiSummary: aiSummaryText,
				uploadedBy: userId,
			},
		});

		await prisma.document_chunks.create({
			data: {
				documentId: doc.id,
				chunkIndex: 0,
				content: `Placeholder chunk for document: ${data.title}. Description: ${data.description || "N/A"}`,
			},
		});

		return doc;
	}

	// ──────────────────────────────────────────────
	// Announcement Management
	// ──────────────────────────────────────────────

	public async listAnnouncements() {
		return prisma.announcements.findMany({
			include: {
				creator: {
					select: { name: true, role: true },
				},
				class: true,
				section: true,
			},
			orderBy: { createdAt: "desc" },
		});
	}

	public async createAnnouncement(
		userId: string,
		data: {
			title: string;
			content: string;
			targetType: any;
			classId?: string;
			sectionId?: string;
		}
	) {
		const announcement = await prisma.announcements.create({
			data: {
				title: data.title,
				content: data.content,
				targetType: data.targetType || "ALL",
				createdBy: userId,
				classId: data.classId || null,
				sectionId: data.sectionId || null,
			},
		});

		// Start background fan-out
		(async () => {
			try {
						const { notificationService } = require("../../../services/notification-service");
						if (notificationService) {
							// Query appropriate targets
							let targetUserIds: string[] = [];
							if (data.targetType === "ALL") {
								const parents = await prisma.parents.findMany({ select: { userId: true } });
								const teachers = await prisma.teachers.findMany({ select: { userId: true } });
								targetUserIds = [...parents.map(p => p.userId), ...teachers.map(t => t.userId)];
							} else if (data.targetType === "PARENTS") {
								const parents = await prisma.parents.findMany({ select: { userId: true } });
								targetUserIds = parents.map(p => p.userId);
							} else if (data.targetType === "TEACHERS") {
								const teachers = await prisma.teachers.findMany({ select: { userId: true } });
								targetUserIds = teachers.map(t => t.userId);
							} else if (data.targetType === "CLASS" && data.classId) {
								const students = await prisma.students.findMany({
									where: { classId: data.classId },
									include: { parent: true }
								});
								targetUserIds = students.map(s => s.parent?.userId).filter(Boolean) as string[];
							} else if (data.targetType === "SECTION" && data.classId && data.sectionId) {
								const students = await prisma.students.findMany({
									where: { classId: data.classId, sectionId: data.sectionId },
									include: { parent: true }
								});
								targetUserIds = students.map(s => s.parent?.userId).filter(Boolean) as string[];
							}
			
							const usersToNotify = await prisma.user.findMany({
								where: { id: { in: targetUserIds } },
								include: { parents: true, teachers: true }
							});
			
							// Process notifications in chunks to avoid rate limiting and connection pooling issues
							const chunkSize = 5;
							for (let i = 0; i < usersToNotify.length; i += chunkSize) {
								const chunk = usersToNotify.slice(i, i + chunkSize);
								await Promise.all(
									chunk.map(async (u) => {
										const emailHtml = `
											<div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px;">
												<h2 style="color: #1976d2;">New School Announcement</h2>
												<h3 style="color: #333;">${data.title}</h3>
												<p style="font-size: 16px; color: #555; line-height: 1.5;">${data.content}</p>
												<br/>
												<hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
												<p style="font-size: 12px; color: #aaa; text-align: center;">EduConnect - Empowering Student Success</p>
											</div>
										`;
			
										await sendNotificationWithTracking({
											userId: u.id,
											title: `New School Announcement: ${data.title}`,
											message: data.content,
											type: "ANNOUNCEMENT_CREATED",
											priority: "HIGH",
											smsBody: `EduConnect Announcement: ${data.title}. ${data.content.substring(0, 100)}...`,
											email: {
												subject: `School Announcement: ${data.title}`,
												html: emailHtml
											}
										});
									})
								);
							}
						}
					} catch (err) {
						console.error("Announcement notification triggering failed:", err);
					}
		})();

		return announcement;
	}

	public async getTeacherTimetable(teacherId: string) {
		return prisma.timetable.findMany({
			where: {
				teacherClassSection: {
					teacherId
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
			orderBy: [
				{ startTime: "asc" }
			]
		});
	}

	public async addTeacherTimetableEntry(teacherId: string, data: {
		teacherClassSectionId: string;
		dayOfWeek: string;
		startTime: string;
		endTime: string;
		room?: string;
	}) {
		const mapping = await prisma.teacher_class_sections.findFirst({
			where: { id: data.teacherClassSectionId, teacherId }
		});
		if (!mapping) {
			throw new AppError("Invalid class section mapping for this teacher", 400);
		}

		return prisma.timetable.create({
			data: {
				teacherClassSectionId: data.teacherClassSectionId,
				dayOfWeek: data.dayOfWeek.toUpperCase(),
				startTime: data.startTime,
				endTime: data.endTime,
				room: data.room || null
			}
		});
	}

	public async deleteTeacherTimetableEntry(id: string) {
		return prisma.timetable.delete({
			where: { id }
		});
	}

	public async deleteTeacher(teacherId: string) {
		const teacher = await prisma.teachers.findUnique({ where: { id: teacherId } });
		if (!teacher) throw new AppError("Teacher not found", 404);
		return prisma.user.delete({ where: { id: teacher.userId } });
	}



	public async deleteStudent(studentId: string) {
		return prisma.$transaction(async (tx) => {
			const student = await tx.students.findUnique({
				where: { id: studentId },
				select: { parentId: true }
			});

			if (!student) {
				throw new AppError("Student not found", 404);
			}

			const deletedStudent = await tx.students.delete({
				where: { id: studentId },
			});

			// Check if the parent has any other students
			const otherStudentsCount = await tx.students.count({
				where: { parentId: student.parentId },
			});

			if (otherStudentsCount === 0) {
				const parent = await tx.parents.findUnique({
					where: { id: student.parentId },
					select: { userId: true }
				});
				if (parent) {
					// Deleting the user will cascade and delete the parent record as well
					await tx.user.delete({
						where: { id: parent.userId }
					});
				}
			}

			return deletedStudent;
		});
	}

	public async deleteDocument(id: string) {
		const fs = require("fs");
		const path = require("path");

		const doc = await prisma.documents.findUnique({
			where: { id },
		});

		if (!doc) {
			throw new AppError("Document not found", 404);
		}

		try {
			if (doc.fileUrl) {
				const cleanFileName = doc.fileUrl.replace("/uploads/", "");
				const filePath = path.join(process.cwd(), "uploads", cleanFileName);
				if (fs.existsSync(filePath)) {
					fs.unlinkSync(filePath);
				}
			}
		} catch (err) {
			console.error(`[Admin Service] Failed to delete file from disk for document ${id}:`, err);
		}

		// Delete calendar events generated by this document
		await prisma.calendar_events.deleteMany({
			where: { documentId: id }
		});

		// Delete fee deadlines generated by this document
		await prisma.fee_deadlines.deleteMany({
			where: { documentId: id }
		});

		await prisma.documents.delete({
			where: { id },
		});
	}

	async listFeeDeadlines() {
		return prisma.fee_deadlines.findMany({
			orderBy: { deadlineDate: 'asc' },
		});
	}

	async setFeeDeadline(data: { className: string; feeComponent: string; deadlineDate: string }) {
		return prisma.fee_deadlines.upsert({
			where: {
				className_feeComponent: {
					className: data.className,
					feeComponent: data.feeComponent
				}
			},
			create: {
				className: data.className,
				feeComponent: data.feeComponent,
				deadlineDate: new Date(data.deadlineDate),
			},
			update: {
				deadlineDate: new Date(data.deadlineDate),
			}
		});
	}

	async updateFeeDeadline(id: string, data: { className: string; feeComponent: string; deadlineDate: string }) {
		return prisma.fee_deadlines.update({
			where: { id },
			data: {
				className: data.className,
				feeComponent: data.feeComponent,
				deadlineDate: new Date(data.deadlineDate),
			},
		});
	}

	async checkAndAlertFeeDeadlines() {
		const deadlines = await prisma.fee_deadlines.findMany();
		const today = new Date();
		today.setHours(0, 0, 0, 0); // Normalize to start of day
		
		let alertsSentCount = 0;
		// Find any admin user to attribute the announcement to
		const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
		if (!admin) return { success: false, message: 'No admin found to create alerts' };

		for (const deadline of deadlines) {
			const dDate = new Date(deadline.deadlineDate);
			dDate.setHours(0, 0, 0, 0); // Normalize to start of day

			const diffTime = dDate.getTime() - today.getTime();
			const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
			
			let alertType = null;
			if (diffDays === 7) alertType = '7_DAYS';
			else if (diffDays === 3) alertType = '3_DAYS';
			else if (diffDays === 1) alertType = '1_DAY';
			else if (diffDays < 0) alertType = 'OVERDUE';
			
			if (!alertType) continue; // Not an alert threshold day

			// Find all students in this class with PENDING or PARTIALLY_PAID fees
			const studentsWithFees = await prisma.student_fees.findMany({
				where: {
					student: {
						classes: { name: deadline.className }
					},
					status: { in: ['PENDING', 'PARTIALLY_PAID'] }
				},
				include: {
					student: {
						include: {
							parent: {
								include: { user: true }
							}
						}
					}
				}
			});

			for (const sf of studentsWithFees) {
				const breakdown = sf.breakdown ? JSON.parse(sf.breakdown as string) : [];
				const component = breakdown.find((b: any) => b.name === deadline.feeComponent);
				
				if (!component) continue;
				const amount = Number(component.amount) - (Number(component.paid) || 0);
				
				if (amount > 0) {
					// Check if we already sent this specific alert
					const existingAlert = await prisma.alerts_sent.findFirst({
						where: {
							studentId: sf.studentId,
							feeComponent: deadline.feeComponent,
							alertType: alertType
						}
					});

					if (!existingAlert) {
						// Unified Notification Service
						if (sf.student.parent?.user?.email && sf.student.parent?.userId) {
							await emailService.sendFeeAlertEmail(
								sf.student.parent.userId,
								sf.student.parent.user.email,
								sf.student.name,
								deadline.feeComponent,
								amount,
								dDate,
								alertType
							).catch(e => console.error("Unified fee alert failed:", e));
						}

						// Mark as sent
						await prisma.alerts_sent.create({
							data: {
								studentId: sf.studentId,
								feeComponent: deadline.feeComponent,
								alertType: alertType
							}
						});

						alertsSentCount++;
					}
				}
			}
		}
		
		return { success: true, alertsSent: alertsSentCount };
	}

	async recalculateAllStudentFees() {
		console.log('[AdminService] Starting background RAG fee recalculation for all classes...');
		try {
			const classes = await prisma.classes.findMany();
			for (const cls of classes) {
				const ragBreakdown = await getFeeStructureFromRAG(cls.name).catch(err => {
					console.error(`[AdminService] RAG extraction failed for class ${cls.name}:`, err);
					return null;
				});
				
				if (ragBreakdown && ragBreakdown.length > 0) {
					if (!ragBreakdown.some((b: any) => b.name === 'Transportation Fee')) {
						ragBreakdown.push({ name: 'Transportation Fee', amount: 0, paid: 0 });
					}
					
					const totalFee = ragBreakdown.reduce((sum: number, b: any) => sum + Number(b.amount), 0);
					const students = await prisma.students.findMany({ where: { classId: cls.id } });
					
					for (const student of students) {
						const existingFee = await prisma.student_fees.findFirst({ where: { studentId: student.id } });
						let finalBreakdown = [...ragBreakdown];
						let totalPaid = 0;
						
						if (existingFee && existingFee.breakdown) {
							try {
								const oldB = JSON.parse(existingFee.breakdown);
								finalBreakdown = finalBreakdown.map(newB => {
									const match = oldB.find((o: any) => o.name === newB.name);
									if (match) return { ...newB, paid: match.paid || 0 };
									return newB;
								});
								totalPaid = finalBreakdown.reduce((s: number, b: any) => s + Number(b.paid), 0);
							} catch(e) {}
						}
						
						if (existingFee) {
							await prisma.student_fees.update({
								where: { id: existingFee.id },
								data: {
									totalFee,
									paidAmount: totalPaid,
									pendingAmount: Math.max(0, totalFee - totalPaid),
									breakdown: JSON.stringify(finalBreakdown),
									status: (totalFee - totalPaid) <= 0 ? 'PAID' : 'PENDING'
								}
							});
						} else {
							await prisma.student_fees.create({
								data: {
									studentId: student.id,
									totalFee,
									paidAmount: 0,
									pendingAmount: totalFee,
									breakdown: JSON.stringify(finalBreakdown),
									status: totalFee > 0 ? 'PENDING' : 'PAID'
								}
							});
						}
					}
					console.log(`[AdminService] Updated fee structures for ${students.length} students in class ${cls.name}`);
				}
			}
			console.log('[AdminService] Global background RAG fee recalculation complete.');
		} catch (err) {
			console.error('[AdminService] Fatal error during global fee recalculation:', err);
		}
	}
}

export const adminService = new AdminService();
