import { prisma } from "../src/database";

/**
 * Cleanup script: Delete all Parent and Teacher accounts
 * Run: npx ts-node scripts/cleanup-accounts.ts
 */
async function cleanupAccounts() {
	try {
		console.log("🗑️  Starting cleanup of Parent and Teacher accounts...\n");

		// Delete all parents and their relationships
		console.log("Deleting Parent accounts...");
		const deletedParents = await prisma.parents.deleteMany({});
		console.log(`✅ Deleted ${deletedParents.count} parent records`);

		// Delete all teachers and their relationships
		console.log("Deleting Teacher accounts...");
		const deletedTeachers = await prisma.teachers.deleteMany({});
		console.log(`✅ Deleted ${deletedTeachers.count} teacher records`);

		// Delete User records with PARENT or TEACHER role
		console.log("Deleting User accounts with PARENT/TEACHER roles...");
		const deletedUsers = await prisma.user.deleteMany({
			where: {
				role: {
					in: ["PARENT", "TEACHER"],
				},
			},
		});
		console.log(`✅ Deleted ${deletedUsers.count} user records`);

		console.log("\n✅ Cleanup complete! Database is ready for fresh testing.\n");

		// Show remaining users
		const remainingUsers = await prisma.user.findMany({
			select: {
				id: true,
				name: true,
				email: true,
				role: true,
				createdAt: true,
			},
		});

		console.log(`📊 Remaining users in database: ${remainingUsers.length}`);
		if (remainingUsers.length > 0) {
			console.log("\nRemaining users:");
			remainingUsers.forEach((user) => {
				console.log(
					`  - ${user.name} (${user.email}) - Role: ${user.role}`
				);
			});
		}
	} catch (error) {
		console.error("❌ Error during cleanup:", error);
		process.exit(1);
	} finally {
		await prisma.$disconnect();
	}
}

cleanupAccounts();
