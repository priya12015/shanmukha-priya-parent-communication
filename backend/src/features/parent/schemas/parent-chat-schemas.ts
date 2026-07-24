import { z } from "zod";

export const parentChatRequestSchema = z.object({
	message: z.string().trim().min(1, "Message is required").max(2000, "Message is too long"),
	conversationId: z.string().trim().min(1).optional(),
});

export type ParentChatRequestInput = z.infer<typeof parentChatRequestSchema>;
