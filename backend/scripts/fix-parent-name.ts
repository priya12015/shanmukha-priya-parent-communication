import { prisma } from "../src/database";

async function main() {
  console.log("Fixing parent name...");
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { name: { contains: " शर्मा" } },
        { email: "parent@example.com" }
      ]
    }
  });

  for (const user of users) {
    console.log(`Updating user ${user.email} from "${user.name}" to "Sharma Parent"`);
    await prisma.user.update({
      where: { id: user.id },
      data: { name: "Sharma Parent" }
    });
  }

  console.log("Done fixing parent name!");
}

main().then(() => process.exit(0)).catch(console.error);
