import "dotenv/config";
import { auth } from "../src/auth";
import { prisma } from "../src/database";

async function main() {
  const targetEmail = "parent@example.com";
  const newPassword = "parent123"; // simple, all lowercase

  console.log(`Setting password for ${targetEmail} to "${newPassword}"...`);

  // 1. Create a temporary user to generate the correct hash for "parent123"
  const tempEmail = `temp-${Date.now()}@example.com`;
  const tempUser = await auth.api.signUpEmail({
    body: {
      name: "Temp",
      email: tempEmail,
      password: newPassword
    }
  });

  if (!tempUser?.user) {
    throw new Error("Failed to create temporary user");
  }

  // 2. Fetch hash
  const tempAccount = await prisma.account.findFirst({
    where: { userId: tempUser.user.id }
  });

  if (!tempAccount || !tempAccount.password) {
    throw new Error("Failed to find account or password hash for temp user");
  }

  const newHash = tempAccount.password;

  // 3. Find parent user
  const parentUser = await prisma.user.findUnique({
    where: { email: targetEmail },
    include: { accounts: true }
  });

  if (!parentUser) {
    throw new Error(`Target user ${targetEmail} not found`);
  }

  // 4. Update parent's password hash
  const parentAccount = parentUser.accounts[0];
  if (!parentAccount) {
    throw new Error("Parent user does not have an account entry");
  }

  await prisma.account.update({
    where: { id: parentAccount.id },
    data: { password: newHash }
  });

  console.log(`Password updated for ${targetEmail} successfully.`);

  // 5. Clean up
  await prisma.user.delete({
    where: { id: tempUser.user.id }
  });

  // 6. Test login
  const result = await auth.api.signInEmail({
    body: { email: targetEmail, password: newPassword }
  });
  console.log(`Verification: Login success = ${!!result.token}`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
