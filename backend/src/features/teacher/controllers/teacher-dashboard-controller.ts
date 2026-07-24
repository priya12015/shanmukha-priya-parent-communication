import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../../utils/response";
import { teacherService } from "../services/teacher-service";

export async function getTeacherDashboardHandler(
	request: Request,
	response: Response,
	next: NextFunction,
) {
	try {
		const data = await teacherService.getDashboardData(request.user!.id);
		sendSuccess(response, data);
	} catch (error) {
		next(error);
	}
}
