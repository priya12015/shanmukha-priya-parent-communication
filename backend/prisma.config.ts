import { defineConfig } from "prisma/config";
import "dotenv/config";

declare const process: any;
export default defineConfig({
	schema: "./prisma/schema.prisma",
	datasource: {
		url: process.env.DATABASE_URL!,
	},
	migrations: {
		seed: "tsx prisma/seed.ts", // or "ts-node prisma/seed.ts"
	},
});
