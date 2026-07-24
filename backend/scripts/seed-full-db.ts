import "dotenv/config";
import { prisma } from "../src/database";
import { auth } from "../src/auth";

async function main() {
  console.log("🌱 Starting full database seed...");

  // 1. Class
  let schoolClass = await prisma.classes.findFirst({ where: { name: "Grade 10" } });
  if (!schoolClass) {
    schoolClass = await prisma.classes.create({
      data: { name: "Grade 10" }
    });
    console.log("Created Class: Grade 10");
  }

  // 2. Section
  let section = await prisma.sections.findFirst({
    where: { name: "Section A", classId: schoolClass.id }
  });
  if (!section) {
    section = await prisma.sections.create({
      data: { name: "Section A", classId: schoolClass.id }
    });
    console.log("Created Section: Section A");
  }

  // 3. Subject
  let subject = await prisma.subjects.findFirst({ where: { name: "Mathematics" } });
  if (!subject) {
    subject = await prisma.subjects.create({
      data: { name: "Mathematics", subjectCode: "MATH10", description: "High school mathematics" }
    });
    console.log("Created Subject: Mathematics");
  }

  // 4. Parent User & Profile
  let parentUser = await prisma.user.findUnique({ where: { email: "parent@example.com" } });
  if (!parentUser) {
    const res = await auth.api.signUpEmail({
      body: {
        name: "Sharma Parent",
        email: "parent@example.com",
        password: "Parent@123",
      }
    });
    if (!res?.user) throw new Error("Failed to create parent user");
    parentUser = await prisma.user.update({
      where: { id: res.user.id },
      data: { role: "PARENT", emailVerified: true, status: "ACTIVE" }
    });
    console.log("Created Parent User: parent@example.com");
  }

  let parentProfile = await prisma.parents.findUnique({ where: { userId: parentUser.id } });
  if (!parentProfile) {
    parentProfile = await prisma.parents.create({
      data: { userId: parentUser.id, phone: "1234567890" }
    });
    console.log("Created Parent Profile");
  }

  // 5. Teacher User & Profile
  let teacherUser = await prisma.user.findUnique({ where: { email: "teacher@example.com" } });
  if (!teacherUser) {
    const res = await auth.api.signUpEmail({
      body: {
        name: "John Doe",
        email: "teacher@example.com",
        password: "Teacher@123",
      }
    });
    if (!res?.user) throw new Error("Failed to create teacher user");
    teacherUser = await prisma.user.update({
      where: { id: res.user.id },
      data: { role: "TEACHER", emailVerified: true, status: "ACTIVE" }
    });
    console.log("Created Teacher User: teacher@example.com");
  }

  let teacherProfile = await prisma.teachers.findUnique({ where: { userId: teacherUser.id } });
  if (!teacherProfile) {
    teacherProfile = await prisma.teachers.create({
      data: {
        userId: teacherUser.id,
        employeeId: "EMP001",
        qualification: "M.Sc. Mathematics",
        designation: "Grade Lead",
        phone: "0987654321"
      }
    });
    console.log("Created Teacher Profile");
  }

  // 6. Teacher-Class-Section mapping
  let tcs = await prisma.teacher_class_sections.findFirst({
    where: {
      teacherId: teacherProfile.id,
      classId: schoolClass.id,
      sectionId: section.id,
      subjectId: subject.id
    }
  });
  if (!tcs) {
    tcs = await prisma.teacher_class_sections.create({
      data: {
        teacherId: teacherProfile.id,
        classId: schoolClass.id,
        sectionId: section.id,
        subjectId: subject.id
      }
    });
    console.log("Mapped Teacher to Class and Section");
  }

  // 7. Student
  let student = await prisma.students.findFirst({
    where: { rollNumber: "R1001" }
  });
  if (!student) {
    student = await prisma.students.create({
      data: {
        name: "Aarav Sharma",
        rollNumber: "R1001",
        admissionNumber: "ADM2026001",
        dob: new Date("2011-05-15"),
        gender: "Male",
        bloodGroup: "O+",
        address: "123 Main St, New Delhi",
        classId: schoolClass.id,
        sectionId: section.id,
        parentId: parentProfile.id
      }
    });
    console.log("Created Student: Aarav Sharma");
  }

  // 8. Timetable entries
  const weekdays = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"];
  for (const day of weekdays) {
    await prisma.timetable.deleteMany({
      where: {
        teacherClassSectionId: tcs.id,
        dayOfWeek: day
      }
    });

    await prisma.timetable.create({
      data: {
        teacherClassSectionId: tcs.id,
        dayOfWeek: day,
        startTime: "10:00 AM",
        endTime: "11:15 AM",
        room: "Room 102"
      }
    });
  }
  console.log("Created timetable records");

  // 9. Assignments & Marks
  await prisma.assignments.deleteMany({
    where: { teacherId: teacherProfile.id }
  });

  const homework = await prisma.assignments.create({
    data: {
      teacherId: teacherProfile.id,
      classId: schoolClass.id,
      sectionId: section.id,
      subjectId: subject.id,
      title: "Algebra Worksheet 1",
      description: "Complete exercises 1 to 10 on page 42.",
      dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      maxMarks: 100,
      type: "HOMEWORK"
    }
  });

  const quiz = await prisma.assignments.create({
    data: {
      teacherId: teacherProfile.id,
      classId: schoolClass.id,
      sectionId: section.id,
      subjectId: subject.id,
      title: "Calculus Quiz 1",
      description: "Limits and continuity test.",
      dueDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      maxMarks: 50,
      type: "QUIZ"
    }
  });

  await prisma.marks.deleteMany({
    where: { studentId: student.id }
  });

  await prisma.marks.create({
    data: {
      studentId: student.id,
      assignmentId: quiz.id,
      score: 45
    }
  });
  console.log("Created assignments & marks");

  // 10. Exams
  await prisma.exams.deleteMany({
    where: {
      classId: schoolClass.id,
      sectionId: section.id
    }
  });

  await prisma.exams.create({
    data: {
      name: "Midterm Examination",
      subjectId: subject.id,
      classId: schoolClass.id,
      sectionId: section.id,
      examDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      maxMarks: 100,
      syllabusUrl: null
    }
  });
  console.log("Created exam");

  // 11. Remarks
  await prisma.teacher_remarks.deleteMany({
    where: { teacherId: teacherProfile.id }
  });

  await prisma.teacher_remarks.create({
    data: {
      teacherId: teacherProfile.id,
      studentId: student.id,
      remark: "Shows outstanding performance and keen interest in advanced Algebra.",
      priority: "NORMAL"
    }
  });

  await prisma.teacher_remarks.create({
    data: {
      teacherId: teacherProfile.id,
      studentId: student.id,
      remark: "Needs to revise trigonometry concepts before the upcoming midterm exam.",
      priority: "IMPORTANT"
    }
  });
  console.log("Created remarks");

  // 12. PTM Bookings
  await prisma.ptm_bookings.deleteMany({
    where: { teacherId: teacherProfile.id }
  });

  await prisma.ptm_bookings.create({
    data: {
      teacherId: teacherProfile.id,
      parentId: parentProfile.id,
      studentId: student.id,
      bookingTime: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      durationMinutes: 20,
      status: "PENDING",
      notes: "Discuss student readiness for midterm exams."
    }
  });
  console.log("Created PTM Booking");

  // 13. Attendance
  await prisma.attendance.deleteMany({
    where: { studentId: student.id }
  });

  for (let j = 1; j <= 10; j++) {
    const date = new Date();
    date.setDate(date.getDate() - j);
    const status = j === 5 ? "Absent" : "Present";
    await prisma.attendance.create({
      data: {
        studentId: student.id,
        sectionId: section.id,
        date: date,
        status: status,
        markedByTeacher: teacherProfile.id
      }
    });
  }
  console.log("Created attendance records");

  console.log("\n✅ Database Seeding Complete!");
  console.log("\nTest Credentials:");
  console.log("-----------------");
  console.log("Parent Email: parent@example.com / Password: Parent@123");
  console.log("Teacher Email: teacher@example.com / Password: Teacher@123");
  console.log("Admin Email: csahithi1225@gmail.com / Password: Sahithi@123");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
