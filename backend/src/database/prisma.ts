import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import { env } from "../config/env";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

function createPrismaClient() {
	const pool = new Pool({
		connectionString: env.DATABASE_URL,
		connectionTimeoutMillis: 60000, // Increased from 20s to 60s
		idleTimeoutMillis: 60000, // Increased from 30s to 60s
		max: 5, // Decreased to 5 to prevent Neon connection pool exhaustion
		statement_timeout: 30000, // 30 second query timeout
	});
	const adapter = new PrismaPg(pool);
	return new PrismaClient({
		adapter,
		log: env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
	});
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (env.NODE_ENV !== "production") {
	globalForPrisma.prisma = prisma;
}
