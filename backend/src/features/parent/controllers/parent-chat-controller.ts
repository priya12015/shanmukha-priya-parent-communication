import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HTTP_STATUS } from "../../../constants/http-status";
import { AppError } from "../../../utils/app-error";
import { sendSuccess } from "../../../utils/response";
import {
	type ParentChatRequestInput,
	parentChatRequestSchema,
} from "../schemas/parent-chat-schemas";
import { getParentChatResponse } from "../services/parent-chat-service";

export async function postParentChatHandler(
	request: Request,
	response: Response,
	next: NextFunction,
) {
	try {
		if (!request.user?.id) {
			throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
		}

		const input: ParentChatRequestInput = parentChatRequestSchema.parse(request.body);
		const data = await getParentChatResponse(request.user.id, input);
		sendSuccess(response, data);
	} catch (error) {
		if (error instanceof ZodError) {
			next(
				new AppError(error.issues[0]?.message ?? "Invalid request body", HTTP_STATUS.BAD_REQUEST),
			);
			return;
		}

		next(error);
	}
}
