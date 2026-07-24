import Groq from "groq-sdk";
import type {
	ChatCompletionAssistantMessageParam,
	ChatCompletionMessageParam,
	ChatCompletionMessageToolCall,
	ChatCompletionTool,
	ChatCompletionToolMessageParam,
} from "groq-sdk/resources/chat/completions";
import type { AIConversation } from "@prisma/client";
import { z } from "zod";
import { env } from "../../../config/env";
import { HTTP_STATUS } from "../../../constants/http-status";
import { prisma } from "../../../database";
import { AppError } from "../../../utils/app-error";
import type { ParentChatRequestInput } from "../schemas/parent-chat-schemas";

const storedConversationMessageSchema = z.object({
	role: z.enum(["user", "assistant"]),
	content: z.string(),
});

type StoredConversationMessage = z.infer<typeof storedConversationMessageSchema>;

const attendanceArgsSchema = z.object({
	days: z.number().int().min(1).max(180).default(30),
});

const marksArgsSchema = z.object({
	limit: z.number().int().min(1).max(20).default(5),
});

const homeworkArgsSchema = z.object({
	daysAhead: z.number().int().min(1).max(90).default(30),
	limit: z.number().int().min(1).max(20).default(5),
});

const remarksArgsSchema = z.object({
	limit: z.number().int().min(1).max(20).default(5),
});

function createGroqClient() {
	if (!env.GROQ_API_KEY) {
		throw new AppError(
			"Parent chat is not configured. Add GROQ_API_KEY to the server environment.",
			HTTP_STATUS.INTERNAL_SERVER_ERROR,
		);
	}

	return new Groq({ apiKey: env.GROQ_API_KEY });
}

async function getParentStudentContext(parentUserId: string) {
	const parent = await prisma.parents.findUnique({
		where: { userId: parentUserId },
		include: {
			students: {
				orderBy: { createdAt: "asc" },
				include: {
					sections: {
						include: {
							class: true,
						},
					},
				},
			},
		},
	});

	if (!parent) {
		throw new AppError("No parent profile found for this account", HTTP_STATUS.NOT_FOUND);
	}

	const linkedStudent = parent.students[0];

	if (!linkedStudent) {
		throw new AppError("No student linked to this parent account", HTTP_STATUS.NOT_FOUND);
	}

	return {
		parent,
		student: linkedStudent,
		linkedStudentsCount: parent.students.length,
	};
}

function getConversationTitle(message: string) {
	return message.trim().slice(0, 80) || "Parent Chat";
}

function stringifyToolResult(payload: unknown) {
	return JSON.stringify(payload, null, 2);
}

async function getConversationHistory(
	parentUserId: string,
	conversationId?: string,
): Promise<{
	conversation: AIConversation | null;
	messages: StoredConversationMessage[];
}> {
	if (!conversationId) {
		return {
			conversation: null,
			messages: [],
		};
	}

	const conversation = await prisma.aIConversation.findFirst({
		where: {
			id: conversationId,
			userId: parentUserId,
		},
	});

	if (!conversation) {
		throw new AppError("Conversation not found", HTTP_STATUS.NOT_FOUND);
	}

	const parsedMessages = z.array(storedConversationMessageSchema).safeParse(conversation.messages);

	if (!parsedMessages.success) {
		throw new AppError(
			"Stored conversation history is invalid for this conversation",
			HTTP_STATUS.INTERNAL_SERVER_ERROR,
		);
	}

	return {
		conversation,
		messages: parsedMessages.data,
	};
}

function buildSystemPrompt(studentContext: Awaited<ReturnType<typeof getParentStudentContext>>) {
	const { student, linkedStudentsCount } = studentContext;

	return [
		"You are a parent communication assistant for a school backend.",
		`You are answering questions for student ${student.name} in ${student.sections.class.name} ${student.sections.name}.`,
		linkedStudentsCount > 1
			? "Important: the parent account has multiple linked students, but this chat is scoped only to the first linked student."
			: null,
		"Use tools whenever the user asks about attendance, marks, homework, performance, or teacher remarks.",
		"If data is unavailable, say so plainly and do not invent details.",
		"Keep answers clear, concise, and parent-friendly.",
	]
		.filter(Boolean)
		.join("\n");
}

function buildToolDefinitions(): ChatCompletionTool[] {
	return [
		{
			type: "function",
			function: {
				name: "get_student_overview",
				description: "Get the linked student's profile, class, section, and roll number.",
				parameters: {
					type: "object",
					properties: {},
					additionalProperties: false,
				},
			},
		},
		{
			type: "function",
			function: {
				name: "get_attendance_summary",
				description: "Get attendance totals and recent attendance records for the linked student.",
				parameters: {
					type: "object",
					properties: {
						days: {
							type: "integer",
							minimum: 1,
							maximum: 180,
							default: 30,
							description: "How many days of attendance to summarize.",
						},
					},
					additionalProperties: false,
				},
			},
		},
		{
			type: "function",
			function: {
				name: "get_recent_marks",
				description: "Get the student's recent marks with subject and assignment details.",
				parameters: {
					type: "object",
					properties: {
						limit: {
							type: "integer",
							minimum: 1,
							maximum: 20,
							default: 5,
							description: "How many recent marks to return.",
						},
					},
					additionalProperties: false,
				},
			},
		},
		{
			type: "function",
			function: {
				name: "get_upcoming_homework",
				description:
					"Get upcoming class assignments that the linked student has not yet received marks for.",
				parameters: {
					type: "object",
					properties: {
						daysAhead: {
							type: "integer",
							minimum: 1,
							maximum: 90,
							default: 30,
							description: "How many days ahead to check for due homework.",
						},
						limit: {
							type: "integer",
							minimum: 1,
							maximum: 20,
							default: 5,
							description: "How many assignments to return.",
						},
					},
					additionalProperties: false,
				},
			},
		},
		{
			type: "function",
			function: {
				name: "get_recent_teacher_remarks",
				description: "Get recent teacher remarks for the linked student.",
				parameters: {
					type: "object",
					properties: {
						limit: {
							type: "integer",
							minimum: 1,
							maximum: 20,
							default: 5,
							description: "How many remarks to return.",
						},
					},
					additionalProperties: false,
				},
			},
		},
	];
}

function buildToolHandlers(studentContext: Awaited<ReturnType<typeof getParentStudentContext>>) {
	const { student } = studentContext;

	return {
		get_student_overview: async () =>
			stringifyToolResult({
				student: {
					id: student.id,
					name: student.name,
					rollNumber: student.rollNumber,
					classGrade: student.sections.class.name,
					sectionName: student.sections.name,
				},
				note:
					studentContext.linkedStudentsCount > 1
						? "This chat is currently scoped to the first student linked to the parent account."
						: undefined,
			}),

		get_attendance_summary: async (rawArgs: unknown) => {
			const { days } = attendanceArgsSchema.parse(rawArgs ?? {});
			const since = new Date();
			since.setDate(since.getDate() - days);

			const records = await prisma.attendance.findMany({
				where: {
					studentId: student.id,
					date: { gte: since },
				},
				orderBy: { date: "desc" },
				take: 60,
			});

			const counts = records.reduce<Record<string, number>>((summary, record) => {
				const key = record.status.toUpperCase();
				summary[key] = (summary[key] ?? 0) + 1;
				return summary;
			}, {});

			const presentCount = counts.PRESENT ?? 0;
			const attendanceRate =
				records.length === 0 ? 0 : Number(((presentCount / records.length) * 100).toFixed(2));

			return stringifyToolResult({
				windowDays: days,
				totalRecords: records.length,
				attendanceRate,
				statusCounts: counts,
				recentRecords: records.slice(0, 10).map((record) => ({
					date: record.date.toISOString(),
					status: record.status,
				})),
			});
		},

		get_recent_marks: async (rawArgs: unknown) => {
			const { limit } = marksArgsSchema.parse(rawArgs ?? {});

			const marks = await prisma.marks.findMany({
				where: { studentId: student.id },
				orderBy: { createdAt: "desc" },
				take: limit,
				include: {
					assignment: true,
				},
			});

			return stringifyToolResult({
				totalReturned: marks.length,
				marks: marks.map((mark) => {
					const maxMarks = mark.assignment.maxMarks || 100;
					const scoreVal = (mark as any).score ?? 0;
					const percentage = Number(((scoreVal / maxMarks) * 100).toFixed(2));

					return {
						assignmentTitle: mark.assignment.title,
						dueDate: mark.assignment.dueDate.toISOString(),
						score: scoreVal,
						maxMarks,
						percentage,
					};
				}),
			});
		},

		get_upcoming_homework: async (rawArgs: unknown) => {
			const { daysAhead, limit } = homeworkArgsSchema.parse(rawArgs ?? {});
			const now = new Date();
			const until = new Date();
			until.setDate(until.getDate() + daysAhead);

			const assignments = await prisma.assignments.findMany({
				where: {
					classId: student.classId,
					dueDate: {
						gte: now,
						lte: until,
					},
					marks: {
						none: {
							studentId: student.id,
						},
					},
				},
				orderBy: { dueDate: "asc" },
				take: limit,
				include: {
					subject: true,
				},
			});

			return stringifyToolResult({
				windowDays: daysAhead,
				totalReturned: assignments.length,
				homework: assignments.map((assignment) => ({
					title: assignment.title,
					description: assignment.description,
					subject: assignment.subject.name,
					dueDate: assignment.dueDate.toISOString(),
					maxMarks: assignment.maxMarks,
				})),
			});
		},

		get_recent_teacher_remarks: async (rawArgs: unknown) => {
			const { limit } = remarksArgsSchema.parse(rawArgs ?? {});

			const remarks = await prisma.teacher_remarks.findMany({
				where: { studentId: student.id },
				orderBy: { createdAt: "desc" },
				take: limit,
				include: {
					teacher: {
						include: {
							user: {
								select: {
									name: true,
								},
							},
						},
					},
				},
			});

			return stringifyToolResult({
				totalReturned: remarks.length,
				remarks: remarks.map((remark) => ({
					teacherName: remark.teacher.user.name,
					remark: remark.remark,
					createdAt: remark.createdAt.toISOString(),
				})),
			});
		},
	};
}

function parseToolArguments(rawArguments: string | undefined) {
	if (!rawArguments) {
		return {};
	}

	try {
		return JSON.parse(rawArguments);
	} catch {
		throw new AppError("Model returned invalid tool arguments", HTTP_STATUS.INTERNAL_SERVER_ERROR);
	}
}

async function runGroqToolLoop(
	client: Groq,
	studentContext: Awaited<ReturnType<typeof getParentStudentContext>>,
	history: StoredConversationMessage[],
	userMessage: string,
) {
	const tools = buildToolDefinitions();
	const handlers = buildToolHandlers(studentContext);

	const messages: ChatCompletionMessageParam[] = [
		{
			role: "system",
			content: buildSystemPrompt(studentContext),
		},
		...history.map((message) => ({
			role: message.role,
			content: message.content,
		})),
		{
			role: "user",
			content: userMessage,
		},
	];

	for (let step = 0; step < 6; step += 1) {
		const completion = await client.chat.completions.create({
			model: 'llama-3.1-8b-instant',
			temperature: 0.2,
			messages,
			tools,
			tool_choice: "auto",
		});

		const assistantMessage = completion.choices[0]?.message;

		if (!assistantMessage) {
			throw new AppError("The assistant did not generate a response", HTTP_STATUS.INTERNAL_SERVER_ERROR);
		}

		const toolCalls = (assistantMessage.tool_calls ?? []) as ChatCompletionMessageToolCall[];
		const assistantText = assistantMessage.content ?? "";

		const assistantPayload: ChatCompletionAssistantMessageParam = {
			role: "assistant",
			content: assistantText,
		};

		if (toolCalls.length > 0) {
			assistantPayload.tool_calls = toolCalls;
		}

		messages.push(assistantPayload);

		if (toolCalls.length === 0) {
			const storedMessages: StoredConversationMessage[] = [
				...history,
				{ role: "user", content: userMessage },
				{ role: "assistant", content: assistantText },
			];

			return {
				reply: assistantText,
				messages: storedMessages,
			};
		}

		for (const toolCall of toolCalls) {
			if (toolCall.type !== "function") {
				continue;
			}

			const toolName = toolCall.function.name as keyof ReturnType<typeof buildToolHandlers>;
			const handler = handlers[toolName];

			if (!handler) {
				throw new AppError(`Unsupported tool call: ${toolName}`, HTTP_STATUS.INTERNAL_SERVER_ERROR);
			}

			const parsedArgs = parseToolArguments(toolCall.function.arguments);
			const toolResult = await handler(parsedArgs);

			const toolMessage: ChatCompletionToolMessageParam = {
				role: "tool",
				tool_call_id: toolCall.id,
				content: toolResult,
			};

			messages.push(toolMessage);
		}
	}

	throw new AppError("The assistant exceeded the tool-call limit", HTTP_STATUS.INTERNAL_SERVER_ERROR);
}

export async function getParentChatResponse(parentUserId: string, input: ParentChatRequestInput) {
	const studentContext = await getParentStudentContext(parentUserId);
	const { conversation, messages: history } = await getConversationHistory(
		parentUserId,
		input.conversationId,
	);

	const client = createGroqClient();
	const result = await runGroqToolLoop(client, studentContext, history, input.message);

	const savedConversation = conversation
		? await prisma.aIConversation.update({
				where: { id: conversation.id },
				data: {
					messages: result.messages,
				},
			})
		: await prisma.aIConversation.create({
				data: {
					userId: parentUserId,
					title: getConversationTitle(input.message),
					messages: result.messages,
				},
			});

	return {
		conversationId: savedConversation.id,
		reply: result.reply,
	};
}
