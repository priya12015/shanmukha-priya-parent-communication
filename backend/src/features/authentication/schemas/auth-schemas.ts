import { z } from "zod";

export const changeTempPasswordSchema = z.object({
	newPassword: z.string().min(8, "Password must be at least 8 characters long"),
});

export type ChangeTempPasswordInput = z.infer<typeof changeTempPasswordSchema>;
