import { prisma } from "../src/database";
import { auth } from "../src/auth";
import { generateTempPassword } from "../src/utils/password-utils";

async function main() {
  console.log("Seeding dummy data...");

  // Create a default class and section
  const className = "Grade 10";
  let schoolClass = await prisma.classes.findFirst({ where: { name: className } });
  
  if (!schoolClass) {
    schoolClass = await prisma.classes.create({
      data: { name: className },
    });
  }

  let section = await prisma.sections.findFirst({ where: { name: "Section A", classId: schoolClass.id } });
  
  if (!section) {
    section = await prisma.sections.create({
      data: { name: "Section A", classId: schoolClass.id },
    });
  }

  console.log(`Using Class: ${schoolClass.name}, Section: ${section.name}`);

  // Generate 10 dummy students
  for (let i = 1; i <= 10; i++) {
    const studentName = `Dummy Student ${i}`;
    const rollNumber = `R100${i}`;
    const parentName = `Dummy Parent ${i}`;
    const parentEmail = `parent${i}@example.com`;

    console.log(`Processing ${studentName}...`);

    // Check if student exists
    let student = await prisma.students.findFirst({ where: { rollNumber } });
    
    if (!student) {
      student = await prisma.students.create({
        data: {
          name: studentName,
          rollNumber,
          sectionId: section.id,
        },
      });
    }

    // Check if user exists
    let user = await prisma.user.findUnique({ where: { email: parentEmail } });
    
    if (!user) {
      // Direct prisma user creation for simplicity in seed
      user = await prisma.user.create({
        data: {
          name: parentName,
          email: parentEmail,
          role: "PARENT",
          emailVerified: true,
          mustChangePassword: true,
          accounts: {
            create: {
              accountId: parentEmail,
              providerId: "email",
              password: "dummy_hashed_password_for_seed",
            }
          }
        }
      });
    }

    let parentProfile = await prisma.parents.findUnique({ where: { userId: user.id } });
    
    if (!parentProfile) {
      parentProfile = await prisma.parents.create({
        data: { userId: user.id }
      });
    }

    // Link parent and student
    await prisma.student_parents.upsert({
      where: {
        studentId_parentId: {
          studentId: student.id,
          parentId: parentProfile.id,
        }
      },
      update: {},
      create: {
        studentId: student.id,
        parentId: parentProfile.id,
        relationType: "Father"
      }
    });

    console.log(`Linked ${studentName} to ${parentName}`);
  }

  console.log("Seeding complete!");
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
