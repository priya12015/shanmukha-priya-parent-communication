import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../../utils/response";
import { parentService } from "../services/parent-service";

export async function getParentScheduleHandler(
	request: Request,
	response: Response,
	next: NextFunction,
) {
	try {
		const _month = (request.query.month as string) ?? new Date().toISOString().slice(0, 7);
		// Redirect to dashboard data which includes schedule info
		const data = await parentService.getDashboardData(request.user!.id);
		sendSuccess(response, data);
	} catch (error) {
		next(error);
	}
}
