import { prisma } from "./database";
import { auth } from "./auth";

async function run() {
	console.log("Seeding test data...");

	// 1. Create Class
	const classObj = await prisma.classes.create({
		data: { name: "Grade 10" },
	});

	// 2. Create Section
	const section = await prisma.sections.create({
		data: { name: "Section A", classId: classObj.id },
	});

	// 3. Create Subject
	const subject = await prisma.subjects.create({
		data: { name: "Mathematics", code: "MATH101" },
	});

	// 4. Create Teacher User
	const teacherAuth = await auth.api.signUpEmail({
		body: {
			name: "Test Teacher",
			email: "teacher@school.com",
			password: "Password123",
		},
	});
	if (!teacherAuth) throw new Error("Failed to create teacher user");

	await prisma.user.update({
		where: { id: teacherAuth.user.id },
		data: { role: "TEACHER", emailVerified: true, mustChangePassword: false },
	});

	const teacher = await prisma.teachers.create({
		data: { userId: teacherAuth.user.id, employeeId: "EMP" + Date.now() },
	});

	// Link teacher to class
	await prisma.teacher_class_sections.create({
		data: { teacherId: teacher.id, classId: classObj.id, sectionId: section.id, subjectId: subject.id },
	});

	// 5. Create Parent User
	const parentAuth = await auth.api.signUpEmail({
		body: {
			name: "Test Parent",
			email: "parent@school.com",
			password: "Password123",
		},
	});
	if (!parentAuth) throw new Error("Failed to create parent user");

	await prisma.user.update({
		where: { id: parentAuth.user.id },
		data: { emailVerified: true, mustChangePassword: false },
	});

	const parent = await prisma.parents.create({
		data: { userId: parentAuth.user.id },
	});

	// 6. Create Student
	const student = await prisma.students.create({
		data: {
			name: "Johnny Doe",
			rollNumber: "10A",
			sectionId: section.id,
			classId: classObj.id,
			parentId: parent.id
		},
	});

	// 7. Create Mock Data
	// Attendance
	await prisma.attendance.create({
		data: {
			studentId: student.id,
			sectionId: section.id,
			date: new Date(),
			status: "PRESENT",
		},
	});

	// Assignment (Math homework 1)
	const assignment = await prisma.assignments.create({
		data: {
			title: "Math homework 1",
			dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), // 5 days from now
			maxMarks: 100,
			classId: classObj.id,
			subjectId: subject.id,
			teacherId: teacher.id,
			sectionId: section.id,
		},
	});

	// Marks
	await prisma.marks.create({
		data: {
			studentId: student.id,
			assignmentId: assignment.id,
			score: 85.0,
		},
	});

	// Teacher Remark
	await prisma.teacher_remarks.create({
		data: {
			teacherId: teacher.id,
			studentId: student.id,
			remark: "Excellent progress in math class!",
		},
	});

	// PTM Booking (scheduled meeting)
	await prisma.ptm_bookings.create({
		data: {
			teacherId: teacher.id,
			parentId: parent.id,
			studentId: student.id,
			bookingTime: new Date(Date.now() + 2 * 60 * 60 * 1000), // 2 hours from now
			status: "PENDING",
			notes: "Discuss math performance",
		},
	});

	console.log("Test data seeded successfully!");
}

run()
	.catch(console.error)
	.finally(() => prisma.$disconnect());
