import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../../utils/response";
import { parentService } from "../services/parent-service";

export async function getParentDashboardHandler(
	request: Request,
	response: Response,
	next: NextFunction,
) {
	try {
		const data = await parentService.getDashboardData(request.user!.id);
		sendSuccess(response, data);
	} catch (error) {
		next(error);
	}
}
