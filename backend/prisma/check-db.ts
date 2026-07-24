import { prisma } from "../src/database";

async function main() {
  console.log("Checking database records...");
  console.log("Prisma keys:", Object.keys(prisma));

  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true
    }
  });
  console.log("\nUsers in DB:", users);

  const teachers = await prisma.teachers.findMany({
    include: {
      user: true,
      teacher_class_sections: {
        include: {
          class: true,
          section: true,
          subject: true
        }
      }
    }
  });
  console.log("\nTeachers in DB:", teachers.map(t => ({
    id: t.id,
    name: t.user.name,
    email: t.user.email,
    employeeId: t.employeeId,
    classes: t.teacher_class_sections.map(tcs => `${tcs.class.name}-${tcs.section.name} (${tcs.subject.name}) (ID: ${tcs.id})`)
  })));

  const students = await prisma.students.findMany({
    include: {
      classes: true,
      sections: true
    }
  });
  console.log("\nStudents in DB:", students.map(s => ({
    id: s.id,
    name: s.name,
    roll: s.rollNumber,
    classSection: `${s.classes.name}-${s.sections.name}`
  })));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
