import { app } from "./app";
import { env } from "./config/env";
import { prisma } from "./database";
import { initCronJobs } from "./ai/scheduler/cronJobs";

async function bootstrap() {
	try {
		await prisma.$connect();
		console.log("Database connected");

		// Initialize scheduled background tasks
		initCronJobs();

		app.listen(env.PORT, "0.0.0.0", () => {
			console.log(`Server running on port ${env.PORT} [${env.NODE_ENV}] (Host: 0.0.0.0)`);
		});
	} catch (error) {
		console.error("Failed to start server:", error);
		process.exit(1);
	}
}

bootstrap();
