import { prisma } from "../src/database";

async function main() {
  console.log("🌱 Seeding timetable slots, exams, assignments, and remarks...");

  const mappingId = "cmqqt5n6x0003joc1filu51we";
  const teacherId = "cmqqt5len0001joc10txb8h2j";
  const studentId = "cmqqtakzv0000ogc15edhkqre";

  const tcs = await prisma.teacher_class_sections.findUnique({
    where: { id: mappingId },
    include: { class: true, section: true, subject: true }
  });

  if (!tcs) {
    console.error("❌ Teacher class section mapping not found!");
    return;
  }

  console.log(`Mapping details: Class ${tcs.class.name}, Section ${tcs.section.name}, Subject ${tcs.subject.name}`);

  // 1. Create Timetable entries
  const weekdays = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"];
  for (const day of weekdays) {
    // Delete existing
    await prisma.timetable.deleteMany({
      where: {
        teacherClassSectionId: mappingId,
        dayOfWeek: day
      }
    });

    await prisma.timetable.create({
      data: {
        teacherClassSectionId: mappingId,
        dayOfWeek: day,
        startTime: "10:00 AM",
        endTime: "11:15 AM",
        room: "Room 102"
      }
    });

    await prisma.timetable.create({
      data: {
        teacherClassSectionId: mappingId,
        dayOfWeek: day,
        startTime: "02:00 PM",
        endTime: "03:15 PM",
        room: "Room 102"
      }
    });
  }
  console.log("✅ Timetable slots created for all weekdays.");

  // 2. Create dynamic assignments
  await prisma.assignments.deleteMany({
    where: { teacherId }
  });

  const homework = await prisma.assignments.create({
    data: {
      teacherId,
      classId: tcs.classId,
      sectionId: tcs.sectionId,
      subjectId: tcs.subjectId,
      title: "Algebra Worksheet 1",
      description: "Complete exercises 1 to 10 on page 42.",
      dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), // 3 days from now
      maxMarks: 100,
      type: "HOMEWORK"
    }
  });

  const quiz = await prisma.assignments.create({
    data: {
      teacherId,
      classId: tcs.classId,
      sectionId: tcs.sectionId,
      subjectId: tcs.subjectId,
      title: "Calculus Quiz 1",
      description: "Limits and continuity test.",
      dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), // 2 days ago (graded)
      maxMarks: 50,
      type: "TEST"
    }
  });

  // Grade the quiz for our student
  await prisma.marks.deleteMany({
    where: { studentId }
  });

  await prisma.marks.create({
    data: {
      studentId,
      assignmentId: quiz.id,
      score: 45
    }
  });

  console.log("✅ Dummy assignments and grades created.");

  // 3. Create Exams
  await prisma.exams.deleteMany({
    where: {
      classId: tcs.classId,
      sectionId: tcs.sectionId
    }
  });

  await prisma.exams.create({
    data: {
      name: "Midterm Examination",
      subjectId: tcs.subjectId,
      classId: tcs.classId,
      sectionId: tcs.sectionId,
      examDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000), // 10 days from now
      maxMarks: 100,
      syllabusUrl: null
    }
  });
  console.log("✅ Midterm examination created.");

  // 4. Create Remarks
  await prisma.teacher_remarks.deleteMany({
    where: { teacherId }
  });

  await prisma.teacher_remarks.create({
    data: {
      teacherId,
      studentId,
      remark: "Shows outstanding performance and keen interest in advanced Algebra.",
      priority: "NORMAL"
    }
  });

  await prisma.teacher_remarks.create({
    data: {
      teacherId,
      studentId,
      remark: "Needs to revise trigonometry concepts before the upcoming midterm exam.",
      priority: "IMPORTANT"
    }
  });
  console.log("✅ Behavioral remarks created.");

  // 5. Create some PTM Bookings
  await prisma.ptm_bookings.deleteMany({
    where: { teacherId }
  });

  const parent = await prisma.parents.findFirst({
    where: { students: { some: { id: studentId } } }
  });

  if (parent) {
    await prisma.ptm_bookings.create({
      data: {
        teacherId,
        parentId: parent.id,
        studentId,
        bookingTime: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // 2 days from now
        durationMinutes: 20,
        status: "PENDING",
        notes: "Discuss student readiness for midterm exams."
      }
    });
    console.log("✅ PTM meeting requested.");
  }

  console.log("\n🌱 Database seeding of teacher records completed successfully!");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
