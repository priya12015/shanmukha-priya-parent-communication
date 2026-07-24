import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../../utils/response";
import { AppError } from "../../../utils/app-error";
import { HTTP_STATUS } from "../../../constants/http-status";
import { teacherService } from "../services/teacher-service";

// POST /api/teacher/attendance
export async function markAttendanceHandler(request: Request, response: Response, next: NextFunction) {
	try {
		const { studentId, status } = request.body as { studentId?: string; status?: string };

		if (!studentId || !status) {
			throw new AppError("studentId and status are required", HTTP_STATUS.BAD_REQUEST);
		}

		const allowed = ["present", "absent"];
		if (!allowed.includes(status.toLowerCase())) {
			throw new AppError("status must be 'present' or 'absent'", HTTP_STATUS.BAD_REQUEST);
		}

		// Delegate to the main bulk attendance with a single record
		const data = await teacherService.submitBulkAttendance(request.user!.id, {
			sectionId: "",
			date: new Date().toISOString(),
			records: [{ studentId, status: status.toUpperCase() === "PRESENT" ? "P" : "A" }]
		});
		sendSuccess(response, data, "Attendance recorded", 201);
	} catch (error) {
		next(error);
	}
}

// POST /api/teacher/marks
export async function postMarkHandler(request: Request, response: Response, next: NextFunction) {
	try {
		const { studentId, assignmentId, marksObtained } = request.body as {
			studentId?: string;
			assignmentId?: string;
			marksObtained?: number;
		};

		if (!studentId || !assignmentId || marksObtained === undefined) {
			throw new AppError("studentId, assignmentId and marksObtained are required", HTTP_STATUS.BAD_REQUEST);
		}

		if (typeof marksObtained !== "number") {
			throw new AppError("marksObtained must be a number", HTTP_STATUS.BAD_REQUEST);
		}

		const data = await teacherService.submitMarks(request.user!.id, {
			assignmentId,
			records: [{ studentId, marksObtained }]
		});
		sendSuccess(response, data, "Mark recorded", 201);
	} catch (error) {
		next(error);
	}
}

// POST /api/teacher/remarks
export async function postRemarkHandler(request: Request, response: Response, next: NextFunction) {
	try {
		const { studentId, message } = request.body as { studentId?: string; message?: string };

		if (!studentId || !message) {
			throw new AppError("studentId and message are required", HTTP_STATUS.BAD_REQUEST);
		}

		const data = await teacherService.submitRemark(request.user!.id, { studentId, remark: message });
		sendSuccess(response, data, "Remark posted", 201);
	} catch (error) {
		next(error);
	}
}

// POST /api/teacher/ptm
export async function createPtmHandler(request: Request, response: Response, next: NextFunction) {
	try {
		const { parentId: _parentId, studentId, bookingTime, locationMode: _locationMode } = request.body as {
			parentId?: string;
			studentId?: string;
			bookingTime?: string;
			locationMode?: string;
		};

		if (!studentId || !bookingTime) {
			throw new AppError("studentId and bookingTime are required", HTTP_STATUS.BAD_REQUEST);
		}

		const parsedTime = new Date(bookingTime);
		if (Number.isNaN(parsedTime.getTime())) {
			throw new AppError("bookingTime must be a valid ISO date string", HTTP_STATUS.BAD_REQUEST);
		}

		const data = await teacherService.createPtm(request.user!.id, {
			studentId,
			bookingTime: parsedTime.toISOString(),
			durationMinutes: 15,
		});
		sendSuccess(response, data, "PTM booking created", 201);
	} catch (error) {
		next(error);
	}
}

