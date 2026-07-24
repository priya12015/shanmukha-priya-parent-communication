import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import { auth } from "./auth";
import { env } from "./config/env";
import { registerSwaggerDocs } from "./docs/swagger";
import { adminRouter } from "./features/admin/routes/admin-routes";
import { authRouter } from "./features/authentication/routes/auth-routes";
import { chatRouter } from "./features/chat/routes/chat-routes";
import { healthRouter } from "./features/health/routes/health-routes";
import { parentRouter } from "./features/parent/routes/parent-routes";
import { teacherRouter } from "./features/teacher/routes/teacher-routes";
import { errorHandler } from "./middleware/error-handler";
import { notFound } from "./middleware/not-found";
import { optionalAuth } from "./middleware/auth-middleware";
import { auditMiddleware } from "./middleware/auditMiddleware";
import aiDocumentRouter from "./ai/rag/documentRoute";
import aiRoutes from "./ai/routes/ai-routes";
import preferencesRouter from "./features/parent/routes/preferences-route";
import parentReportsRouter from "./features/parent/routes/parent-reports-route";
import alertCenterRouter from "./features/admin/routes/alert-center-route";
import { startDeadlineAlertsCron } from "./cron/deadline-alerts";

const app: Express = express();

app.use(
	cors({
		origin: env.FRONTEND_URL,
		credentials: true,
	}),
);

// Body parsers must run before routes that handle JSON bodies
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.use("/uploads", express.static("uploads"));

// Audit logging — records all mutating API calls to audit_logs table
// Must be after body parsers, before route handlers
app.use("/api", optionalAuth);
app.use("/api", auditMiddleware);

registerSwaggerDocs(app);

// Root route - health check
app.get("/", async (_req: Request, res: Response) => {
	try {
		const { prisma } = await import("./database");
		await prisma.$queryRaw`SELECT 1`;
		res.status(200).json({
			success: true,
			status: "healthy",
			timestamp: new Date().toISOString(),
		});
	} catch (err: any) {
		res.status(500).json({ success: false, error: "Database connection failed" });
	}
});

// Register custom authentication features (e.g. change temp password)
app.use("/api/auth", authRouter);

// Register Better Auth handler under /api/auth using app.use to avoid path parsing errors
// Mount after our custom authRouter so SDK routes not handled by our controllers are handled by Better Auth
// This automatically handles OAuth callbacks at /api/auth/callback/google, etc.
app.use("/api/auth", toNodeHandler(auth));

// Admin management endpoints (ADMIN role required)
app.use("/api/admin", adminRouter);

// Teacher endpoints (TEACHER role required)
app.use("/api/teacher", teacherRouter);

// Parent endpoints (PARENT role required)
app.use("/api/parent", parentRouter);

// Chat endpoints
app.use("/api/chat", chatRouter);

// Health check endpoint (public)
app.use("/api/health", healthRouter);

// AI endpoints — document upload + RAG (admin only for upload)
app.use("/api/ai/documents", aiDocumentRouter);

// AI endpoints — Management summary and Parent insights
app.use("/api/ai", aiRoutes);

// Notification preferences (all roles)
app.use("/api/preferences", preferencesRouter);

// Parent reports — timeline, weekly history, PDF download, insights history
app.use("/api/parent", parentReportsRouter);

// Management — Alert Center + Audit Logs (ADMIN only)
app.use("/api/management", alertCenterRouter);

// Start background cron jobs
startDeadlineAlertsCron();

app.use(notFound);
app.use(errorHandler);

export { app };
