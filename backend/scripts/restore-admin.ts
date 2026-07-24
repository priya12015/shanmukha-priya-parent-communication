import { prisma } from "../src/database";

async function main() {
  console.log("Restoring admin...");
  // 1. Delete the user with csahithi1225@gmail.com if it's a PARENT
  const user = await prisma.user.findUnique({ where: { email: "csahithi1225@gmail.com" } });
  if (user) {
    console.log("Found existing user with email csahithi1225@gmail.com. Deleting it to make way for ADMIN...");
    await prisma.user.delete({ where: { id: user.id } });
  }
  console.log("Done. Now you can run `npx ts-node prisma/seed.ts` to restore the Admin.");
}

main().then(() => process.exit(0)).catch(console.error);
