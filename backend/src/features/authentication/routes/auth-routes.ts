import {
	type Router as ExpressRouter,
	type NextFunction,
	type Request,
	type Response,
	Router,
} from "express";
import { auth } from "../../../auth";
import { requireAuth } from "../../../middleware/auth-middleware";
import { changeTempPassword } from "../controllers/auth-controller";

const router: ExpressRouter = Router();

// Endpoint for users with mustChangePassword = true to update their password
router.post("/change-temp-password", requireAuth, changeTempPassword);

// Logout endpoint: attempt to sign out via Better Auth API, then clear cookie
router.post("/logout", async (req: Request, res: Response, next: NextFunction) => {
	try {
		// Build Headers for Better Auth API call
		const headers = new Headers();
		for (const [key, value] of Object.entries(req.headers)) {
			if (typeof value === "string") headers.set(key, value);
			else if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
		}

		// Call Better Auth signOut if available
		if (auth?.api && typeof (auth.api as any).signOut === "function") {
			await (auth.api as any).signOut({ headers });
		}

		// Clear session cookie (best-effort)
		res.clearCookie("session");
		return res.status(200).send({ message: "Logged out" });
	} catch (error) {
		console.error("Logout error:", error);
		// Still clear cookie and return 200 to client to avoid blocking logout UX
		res.clearCookie("session");
		return res.status(200).send({ message: "Logged out" });
	}
});

// Request password reset (send email)
router.post("/forget-password", async (req: Request, res: Response, next: NextFunction) => {
	try {
		const { email, redirectTo } = req.body;
		const headers = new Headers();
		for (const [key, value] of Object.entries(req.headers)) {
			if (typeof value === "string") headers.set(key, value);
			else if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
		}

		const api: any = (auth as any).api;
		if (!api) return res.status(501).send({ message: "Auth API not available" });

		// Try known method names across versions of the SDK
		if (typeof api.forgotPassword === "function") {
			await api.forgotPassword({ body: { email, redirectTo }, headers });
		} else if (typeof api.requestPasswordReset === "function") {
			await api.requestPasswordReset({ body: { email, redirectTo }, headers });
		} else if (typeof api.sendResetPassword === "function") {
			await api.sendResetPassword({ body: { email, redirectTo }, headers });
		} else {
			return res.status(404).send({ message: "Password reset endpoint not available on auth API" });
		}

		return res.status(200).send({ success: true });
	} catch (error) {
		return next(error);
	}
});

// Complete password reset using token
router.post("/reset-password", async (req: Request, res: Response, next: NextFunction) => {
	try {
		const { token, newPassword } = req.body;
		const headers = new Headers();
		for (const [key, value] of Object.entries(req.headers)) {
			if (typeof value === "string") headers.set(key, value);
			else if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
		}

		const api: any = (auth as any).api;
		if (!api) return res.status(501).send({ message: "Auth API not available" });

		if (typeof api.resetPassword === "function") {
			await api.resetPassword({ body: { token, newPassword }, headers });
		} else if (typeof api.completePasswordReset === "function") {
			await api.completePasswordReset({ body: { token, newPassword }, headers });
		} else if (typeof api.changePasswordWithToken === "function") {
			await api.changePasswordWithToken({ body: { token, newPassword }, headers });
		} else {
			return res
				.status(404)
				.send({ message: "Password reset completion not available on auth API" });
		}

		return res.status(200).send({ success: true });
	} catch (error) {
		return next(error);
	}
});

export { router as authRouter };
