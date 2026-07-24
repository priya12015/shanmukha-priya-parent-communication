import { type Role, UserStatus } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { auth } from "../auth";
import { HTTP_STATUS } from "../constants/http-status";
import { AppError } from "../utils/app-error";

// Excluded paths that a user with mustChangePassword = true can access
const PASSWORD_CHANGE_EXEMPT_PATHS = [
	"/api/auth/change-temp-password",
	"/api/auth/sign-out",
	"/api/auth/get-session",
	"/api/auth/session",
	"/api/auth/logout",
];

/**
 * Middleware to require user session authentication
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
	try {
		// Convert Express headers to standard Headers object for Better Auth
		const headers = new Headers();
		for (const [key, value] of Object.entries(req.headers)) {
			if (typeof value === "string") {
				headers.set(key, value);
			} else if (Array.isArray(value)) {
				for (const val of value) {
					headers.append(key, val);
				}
			}
		}

		const session = await auth.api.getSession({
			headers,
		});

		console.log("========== AUTH DEBUG ==========");
		console.log("Cookie:", req.headers.cookie);
		console.log("Session:", session);
		console.log("================================");

		if (!session) {
			return next(new AppError("Unauthorized - Please log in to continue", 401));
		}

		// Block suspended or inactive users
		const userStatus = (session.user as any).status;
		const isBanned = (session.user as any).banned;
		if (isBanned) {
			return next(new AppError("Account suspended. Please contact your administrator.", 403));
		}
		if (userStatus === UserStatus.INACTIVE) {
			return next(new AppError("Account deactivated. Please contact your administrator.", 403));
		}

		// Attach to request
		req.user = session.user as any;
		req.session = session.session as any;

		return next();
	} catch (error) {
		console.error("Auth middleware error:", error);
		return next(new AppError("Authentication failed", 401));
	}
}

/**
 * Optional session loader - populates req.user if session exists, but doesn't block if not.
 * Used for audit logging.
 */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
	try {
		const headers = new Headers();
		for (const [key, value] of Object.entries(req.headers)) {
			if (typeof value === "string") {
				headers.set(key, value);
			} else if (Array.isArray(value)) {
				for (const val of value) {
					headers.append(key, val);
				}
			}
		}

		const session = await auth.api.getSession({ headers });

		if (session) {
			req.user = session.user as any;
			req.session = session.session as any;
		}
	} catch (error) {
		// Ignore errors for optional auth
	}
	return next();
}

/**
 * Middleware to enforce temporary password change
 */
export function enforcePasswordChange(req: Request, _res: Response, next: NextFunction) {
	if (!req.user) {
		return next(new AppError("Unauthorized", 401));
	}

	// If user is flagged to change password
	if (req.user.mustChangePassword) {
		const isExempt = PASSWORD_CHANGE_EXEMPT_PATHS.some((path) => req.path.startsWith(path));

		if (!isExempt) {
			const error = new AppError(
				"Password change required. Please change your temporary password to continue.",
				HTTP_STATUS.FORBIDDEN,
			) as AppError & { code?: string; redirectTo?: string };
			error.code = "MUST_CHANGE_PASSWORD";
			error.redirectTo = "/change-password";
			return next(error);
		}
	}

	return next();
}

/**
 * Middleware to enforce role-based access control (RBAC)
 */
export function requireRole(allowedRoles: Role[]) {
	return (req: Request, _res: Response, next: NextFunction) => {
		if (!req.user) {
			return next(new AppError("Unauthorized", 401));
		}

		if (!allowedRoles.includes(req.user.role)) {
			return next(
				new AppError("Forbidden - You do not have permission to perform this action", 403),
			);
		}

		return next();
	};
}
