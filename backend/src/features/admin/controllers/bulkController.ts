import type { NextFunction, Request, Response } from "express";
import { adminService } from "../services/admin-service";
import { sendSuccess } from "../../../utils/response";
import { AppError } from "../../../utils/app-error";

/**
 * Bulk enroll students from JSON payload
 */
export async function bulkEnrollStudents(req: Request, res: Response, next: NextFunction) {
	try {
		const { students } = req.body;
		if (!students || !Array.isArray(students)) {
			return next(new AppError("Missing or invalid students list", 400));
		}

		const results: any[] = [];
		const errors: any[] = [];

		for (let i = 0; i < students.length; i++) {
			const record = students[i];
			try {
				if (!record.name || !record.className || !record.sectionName || !record.parentEmail || !record.parentPhone || !record.parentName || !record.rollNumber || !record.admissionNumber) {
					throw new Error("Missing required fields (Student Name, Roll Number, Admission Number, Class, Section, Parent Name, Email, Phone)");
				}

				const student = await adminService.createStudent({
					name: String(record.name).trim(),
					rollNumber: String(record.rollNumber).trim(),
					admissionNumber: String(record.admissionNumber).trim(),
					dob: record.dob ? String(record.dob).trim() : undefined,
					gender: record.gender ? String(record.gender).trim() : undefined,
					bloodGroup: record.bloodGroup ? String(record.bloodGroup).trim() : undefined,
					address: record.address ? String(record.address).trim() : undefined,
					className: String(record.className).trim(),
					sectionName: String(record.sectionName).trim(),
					parentName: String(record.parentName).trim(),
					parentEmail: String(record.parentEmail).trim(),
					parentPhone: String(record.parentPhone).trim(),
				});

				results.push({ index: i, name: record.name, id: student.id, status: "SUCCESS" });
			} catch (err: any) {
				errors.push({ index: i, name: record.name || `Row ${i + 1}`, message: err.message || "Unknown error" });
			}
		}

		return sendSuccess(res, { successes: results, failures: errors }, `Enrolled ${results.length} students, failed ${errors.length}.`);
	} catch (error) {
		return next(error);
	}
}

/**
 * Bulk enroll teachers from JSON payload
 */
export async function bulkEnrollTeachers(req: Request, res: Response, next: NextFunction) {
	try {
		const { teachers } = req.body;
		if (!teachers || !Array.isArray(teachers)) {
			return next(new AppError("Missing or invalid teachers list", 400));
		}

		const results: any[] = [];
		const errors: any[] = [];

		for (let i = 0; i < teachers.length; i++) {
			const record = teachers[i];
			try {
				if (!record.name || !record.email || !record.phone || !record.employeeId || !record.subjectName || !record.classes) {
					throw new Error("Missing required fields (Teacher Name, Email, Phone, Employee ID, Subject Name, Classes)");
				}

				// Parse class assignments from comma-separated string (e.g. "Class 6 A, Class 7 B")
				const classesRaw: string = String(record.classes);
				const classesParsed = classesRaw.split(",").map(item => {
					const parts = item.trim().split(/\s+/);
					if (parts.length < 2) {
						throw new Error(`Invalid class assignment format for '${item}'. Expected 'Class_Name Section_Name' (e.g. 'Class 6 A')`);
					}
					// Class section name is the last word, and class name is everything before it
					const sectionName = parts[parts.length - 1].trim();
					const className = parts.slice(0, parts.length - 1).join(" ").trim();
					return { className, sectionName };
				});

				const teacher = await adminService.createTeacher({
					name: String(record.name).trim(),
					email: String(record.email).trim(),
					phone: String(record.phone).trim(),
					employeeId: String(record.employeeId).trim(),
					qualification: record.qualification ? String(record.qualification).trim() : undefined,
					experience: record.experience ? String(record.experience).trim() : undefined,
					designation: record.designation ? String(record.designation).trim() : undefined,
					subjectName: String(record.subjectName).trim(),
					classes: classesParsed
				});

				results.push({ index: i, name: record.name, id: teacher.id, status: "SUCCESS" });
			} catch (err: any) {
				errors.push({ index: i, name: record.name || `Row ${i + 1}`, message: err.message || "Unknown error" });
			}
		}

		return sendSuccess(res, { successes: results, failures: errors }, `Enrolled ${results.length} teachers, failed ${errors.length}.`);
	} catch (error) {
		return next(error);
	}
}
