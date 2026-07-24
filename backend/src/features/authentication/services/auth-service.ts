import { randomBytes, scryptSync } from "crypto";
import { auth } from "../../../auth";
import { prisma } from "../../../database";
import { AppError } from "../../../utils/app-error";

export class AuthService {
	/**
	 * Change temporary password and update mustChangePassword flag to false
	 */
	public async changeTempPassword(userId: string, newPassword: string): Promise<void> {
		try {
			// Hash the new password using the same custom scrypt logic as auth.ts
			const salt = randomBytes(16).toString("hex");
			const hash = scryptSync(newPassword, salt, 64).toString("hex");
			const hashedPassword = `${salt}:${hash}`;

			// Update the password in the accounts table
			await prisma.account.updateMany({
				where: { userId, providerId: "credential" },
				data: { password: hashedPassword },
			});

			// If changePassword succeeded, clear mustChangePassword flag
			await prisma.user.update({
				where: { id: userId },
				data: { mustChangePassword: false },
			});
		} catch (error: any) {
			console.error("Change temp password error:", error);
			// Wrap Better Auth errors in AppError
			throw new AppError(error.message || "Failed to change password", 400);
		}
	}
}

export const authService = new AuthService();
