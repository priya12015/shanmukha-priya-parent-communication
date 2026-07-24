import { z } from "zod";

/**
 * Schema for creating a Teacher (Admin only)
 */
export const createTeacherSchema = z.object({
	name: z.string().min(2, "Name must be at least 2 characters"),
	email: z.string().email("Invalid email address"),
	phone: z.string().regex(/^\d{10}$/, "Phone number must be exactly 10 digits"),
	employeeId: z.string().min(1, "Employee ID is required"),
	qualification: z.string().optional(),
	experience: z.string().optional(),
	designation: z.string().optional(),
	subjectName: z.string().min(1, "Subject name is required"),
	classes: z.array(
		z.object({
			className: z.string().min(1, "Class name is required"),
			sectionName: z.string().min(1, "Section name is required"),
		})
	).min(1, "At least one teaching assignment is required"),
});

export type CreateTeacherInput = z.infer<typeof createTeacherSchema>;

/**
 * Schema for creating a Parent (Admin only)
 */
export const createParentSchema = z.object({
	name: z.string().min(2, "Name must be at least 2 characters"),
	email: z.string().email("Invalid email address"),
	phoneNumber: z.string().regex(/^\d{10}$/, "Phone number must be exactly 10 digits"),
	studentRollNumber: z.string().optional(),
});

export type CreateParentInput = z.infer<typeof createParentSchema>;

/**
 * Schema for creating a Student (Admin only)
 * Includes parent info mapping directly (1-to-many relationship)
 */
export const createStudentSchema = z.object({
	name: z.string().min(2, "Student name must be at least 2 characters"),
	rollNumber: z.string().regex(/^[A-Z]?\d{1,4}$/, "Roll number must be up to 4 digits, optionally starting with a single capital letter (e.g. R101, 01)"),
	admissionNumber: z.string().regex(/^ADM\d{4,8}$/, "Admission number must start with ADM followed by 4 to 8 digits (e.g. ADM2026)"),
	dob: z.string().optional(),
	gender: z.string().optional(),
	bloodGroup: z.string().optional(),
	address: z.string().optional(),
	className: z.string().min(1, "Class name is required"),
	sectionName: z.string().min(1, "Section name is required"),
	parentName: z.string().min(2, "Parent name must be at least 2 characters"),
	parentEmail: z.string().email("Invalid parent email address"),
	parentPhone: z.string().regex(/^\d{10}$/, "Parent phone number must be exactly 10 digits"),
});

export type CreateStudentInput = z.infer<typeof createStudentSchema>;

/**
 * Schema for creating a Class (Admin only)
 */
export const createClassSchema = z.object({
	name: z.string().min(1, "Class name is required"), // e.g. "Grade 10"
});

export type CreateClassInput = z.infer<typeof createClassSchema>;

/**
 * Schema for creating a Section (Admin only)
 */
export const createSectionSchema = z.object({
	name: z.string().min(1, "Section name is required"), // e.g. "Section A"
	classId: z.string().min(1, "Class is required"),
});

export type CreateSectionInput = z.infer<typeof createSectionSchema>;
