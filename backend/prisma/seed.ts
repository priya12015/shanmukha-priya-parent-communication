import { prisma } from '../src/database/prisma';
import { randomBytes, scryptSync } from 'crypto';

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

async function main() {
  console.log('Starting seed...');

  // STEP 1 — CLEAR ALL EXISTING DATA
  console.log('Clearing existing data...');
  await prisma.audit_logs.deleteMany();
  await prisma.notification_deliveries.deleteMany();
  await prisma.notification_preferences.deleteMany();
  await prisma.notifications.deleteMany();
  await prisma.fee_receipts.deleteMany();
  await prisma.fee_payments.deleteMany();
  await prisma.student_fees.deleteMany();
  await prisma.complaint_replies.deleteMany();
  await prisma.complaints.deleteMany();
  await prisma.ptm_bookings.deleteMany();
  await prisma.teacher_remarks.deleteMany();
  await prisma.marks.deleteMany();
  await prisma.exam_results.deleteMany();
  await prisma.exams.deleteMany();
  await prisma.assignments.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.timetable.deleteMany();
  await prisma.teacher_class_sections.deleteMany();
  await prisma.message.deleteMany();
  await prisma.announcements.deleteMany();
  await prisma.twoFactor.deleteMany();
  await prisma.account.deleteMany();
  await prisma.session.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.students.deleteMany();
  await prisma.teachers.deleteMany();
  await prisma.parents.deleteMany();
  await prisma.user.deleteMany();
  await prisma.sections.deleteMany();
  await prisma.classes.deleteMany();
  await prisma.subjects.deleteMany();  // STEP 3 — CREATE SCHOOL
  console.log('Creating school...');
  const school = await prisma.schools.create({
    data: {
      name: 'Green Valley School',
      address: '123 School Road, Hyderabad, Telangana - 500001',
      phone: '9876543210',
      email: 'admin@greenvalleyschool.in',
    },
  });

  // STEP 4 — CREATE SUBJECTS
  console.log('Creating subjects...');
  const subjectsData = [
    { name: 'Mathematics', subjectCode: 'MATH', description: 'Numbers, algebra, geometry' },
    { name: 'Science', subjectCode: 'SCI', description: 'Physics, chemistry, biology basics' },
    { name: 'English', subjectCode: 'ENG', description: 'Language, grammar, literature' },
    { name: 'Social Studies', subjectCode: 'SS', description: 'History, geography, civics' },
    { name: 'Telugu', subjectCode: 'TEL', description: 'Telugu language and literature' },
    { name: 'Computer Science', subjectCode: 'CS', description: 'Programming and digital literacy' },
  ];
  await prisma.subjects.createMany({ data: subjectsData });
  const subjectsList = await prisma.subjects.findMany();
  const subjects: Record<string, any> = {};
  for (const s of subjectsList) {
    if (s.subjectCode) subjects[s.subjectCode] = s;
  }

  // STEP 5 — CREATE CLASSES AND SECTIONS
  console.log('Creating classes & sections...');
  const classNames = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
  const classesMap: Record<string, any> = {};
  const sectionsMap: Record<string, any> = {};
  
  for (const cName of classNames) {
    const cls = await prisma.classes.create({
      data: { name: cName },
    });
    classesMap[cName] = cls;
    
    sectionsMap[`${cName} A`] = await prisma.sections.create({
      data: { name: 'A', classId: cls.id },
    });
    sectionsMap[`${cName} B`] = await prisma.sections.create({
      data: { name: 'B', classId: cls.id },
    });
  }

  // STEP 6 — CREATE USERS WITH EXACT CREDENTIALS
  console.log('Creating users...');
  
  // Admin
  const adminPassword = await hashPassword('Edu@12345');
  const adminUser = await prisma.user.create({
    data: {
      name: 'EduTech Admin',
      email: 'edutechinstitutions24@gmail.com',
      role: 'ADMIN',
      emailVerified: true,
      status: 'ACTIVE',
      banned: false,
      mustChangePassword: false,
    },
  });
  await prisma.account.create({
    data: {
      userId: adminUser.id,
      accountId: adminUser.id,
      providerId: 'credential',
      password: adminPassword,
    }
  });

  // Teachers
  const teacherData = [
    { name: 'Priya Sharma', email: 'priya.sharma@greenvalleyschool.in', password: 'Teacher@123', empId: 'EMP-001', designation: 'Senior Teacher', phone: '9800000001' },
    { name: 'Rajiv Menon', email: 'rajiv.menon@greenvalleyschool.in', password: 'Teacher@234', empId: 'EMP-002', designation: 'Senior Teacher', phone: '9800000002' },
    { name: 'Anitha Krishnan', email: 'anitha.krishnan@greenvalleyschool.in', password: 'Teacher@345', empId: 'EMP-003', designation: 'Class Teacher', phone: '9800000003' },
    { name: 'Suresh Babu', email: 'suresh.babu@greenvalleyschool.in', password: 'Teacher@456', empId: 'EMP-004', designation: 'Class Teacher', phone: '9800000004' },
    { name: 'Kavitha Reddy', email: 'kavitha.reddy@greenvalleyschool.in', password: 'Teacher@567', empId: 'EMP-005', designation: 'Junior Teacher', phone: '9800000005' },
    { name: 'Arun Prakash', email: 'arun.prakash@greenvalleyschool.in', password: 'Teacher@678', empId: 'EMP-006', designation: 'Junior Teacher', phone: '9800000006' },
  ];
  
  const teachersMap: Record<string, any> = {};
  for (const t of teacherData) {
    const hashedPwd = await hashPassword(t.password);
    const user = await prisma.user.create({
      data: {
        name: t.name,
        email: t.email,
        role: 'TEACHER',
        emailVerified: true,
        status: 'ACTIVE',
        banned: false,
        mustChangePassword: false,
        phoneNumber: t.phone
      }
    });
    await prisma.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password: hashedPwd,
      }
    });
    
    const teacherProfile = await prisma.teachers.create({
      data: {
        userId: user.id,
        employeeId: t.empId,
        designation: t.designation,
        qualification: 'B.Ed, M.Sc',
        experience: '5 years',
        phone: t.phone
      }
    });
    teachersMap[t.name] = teacherProfile;
  }

  // Parents
  const parentData = [
    { name: 'Ramesh Reddy', email: 'ramesh.reddy@gmail.com', password: 'Parent@123', phone: '9000000001' },
    { name: 'Lakshmi Narayana', email: 'lakshmi.narayana@gmail.com', password: 'Parent@234', phone: '9000000002' },
    { name: 'Mohammed Farhan', email: 'mohammed.farhan@gmail.com', password: 'Parent@345', phone: '9000000003' },
    { name: 'Sunita Agarwal', email: 'sunita.agarwal@gmail.com', password: 'Parent@456', phone: '9000000004' },
    { name: 'Venkat Rao', email: 'venkat.rao@gmail.com', password: 'Parent@567', phone: '9000000005' },
    { name: 'Deepa Subramaniam', email: 'deepa.subramaniam@gmail.com', password: 'Parent@678', phone: '9000000006' },
    { name: 'Arjun Malhotra', email: 'arjun.malhotra@gmail.com', password: 'Parent@789', phone: '9000000007' },
    { name: 'Pooja Nair', email: 'pooja.nair@gmail.com', password: 'Parent@890', phone: '9000000008' },
  ];
  
  const parentsMap: Record<string, any> = {};
  for (const p of parentData) {
    const hashedPwd = await hashPassword(p.password);
    const user = await prisma.user.create({
      data: {
        name: p.name,
        email: p.email,
        role: 'PARENT',
        emailVerified: true,
        status: 'ACTIVE',
        banned: false,
        mustChangePassword: false,
        phoneNumber: p.phone
      }
    });
    await prisma.account.create({
      data: {
        userId: user.id,
        accountId: user.id,
        providerId: 'credential',
        password: hashedPwd,
      }
    });
    
    const parentProfile = await prisma.parents.create({
      data: {
        userId: user.id,
        phone: p.phone,
      }
    });
    parentsMap[p.name] = { user, profile: parentProfile };
  }

  // STEP 7 — CREATE STUDENTS
  console.log('Creating students...');
  const studentAssignments = [
    { parent: 'Ramesh Reddy', s1: 'Arjun Reddy', c1: 'Class 6', sec1: 'A', s2: 'Meera Reddy', c2: 'Class 8', sec2: 'A' },
    { parent: 'Lakshmi Narayana', s1: 'Kiran Narayana', c1: 'Class 7', sec1: 'A', s2: 'Divya Narayana', c2: 'Class 9', sec2: 'A' },
    { parent: 'Mohammed Farhan', s1: 'Zaid Farhan', c1: 'Class 6', sec1: 'B', s2: 'Ayesha Farhan', c2: 'Class 8', sec2: 'B' },
    { parent: 'Sunita Agarwal', s1: 'Rohan Agarwal', c1: 'Class 7', sec1: 'B', s2: 'Prerna Agarwal', c2: 'Class 10', sec2: 'A' },
    { parent: 'Venkat Rao', s1: 'Vikram Rao', c1: 'Class 9', sec1: 'B', s2: 'Shreya Rao', c2: 'Class 6', sec2: 'A' }, 
    { parent: 'Deepa Subramaniam', s1: 'Aditya Subramaniam', c1: 'Class 10', sec1: 'B', s2: 'Nithya Subramaniam', c2: 'Class 7', sec2: 'A' },
    { parent: 'Arjun Malhotra', s1: 'Kabir Malhotra', c1: 'Class 8', sec1: 'A', s2: 'Tanvi Malhotra', c2: 'Class 9', sec2: 'A' },
    { parent: 'Pooja Nair', s1: 'Advait Nair', c1: 'Class 6', sec1: 'B', s2: 'Lakshana Nair', c2: 'Class 10', sec2: 'A' },
  ];

  let admCounter = 1;
  const students = [];
  
  for (const a of studentAssignments) {
    const p = parentsMap[a.parent];
    
    // Student 1
    const sec1 = a.sec1 || a.sec2 || 'A';
    students.push(await prisma.students.create({
      data: {
        parentId: p.profile.id,
        classId: classesMap[a.c1].id,
        sectionId: sectionsMap[`${a.c1} ${sec1}`].id,
        name: a.s1,
        admissionNumber: `ADM-2024-${admCounter.toString().padStart(3, '0')}`,
        rollNumber: admCounter.toString().padStart(3, '0'),
        dob: new Date('2010-01-01'),
        gender: 'MALE',
        bloodGroup: 'O+',
        address: 'Hyderabad',
        status: 'ACTIVE'
      }
    }));
    admCounter++;

    // Student 2
    const sec2 = a.sec2 || a.sec1 || 'A';
    students.push(await prisma.students.create({
      data: {
        parentId: p.profile.id,
        classId: classesMap[a.c2].id,
        sectionId: sectionsMap[`${a.c2} ${sec2}`].id,
        name: a.s2,
        admissionNumber: `ADM-2024-${admCounter.toString().padStart(3, '0')}`,
        rollNumber: admCounter.toString().padStart(3, '0'),
        dob: new Date('2010-01-01'),
        gender: 'FEMALE',
        bloodGroup: 'A+',
        address: 'Hyderabad',
        status: 'ACTIVE'
      }
    }));
    admCounter++;
  }

  // STEP 8 — ASSIGN TEACHERS TO CLASS-SECTIONS-SUBJECTS
  console.log('Assigning teachers...');
  const tcsRecords: any[] = [];
  const addTcs = async (teacherName: string, subjCode: string, clsNames: string[]) => {
    const teacherId = teachersMap[teacherName].id;
    const subjectId = subjects[subjCode].id;
    for (const c of clsNames) {
      for (const s of ['A', 'B']) {
        const classId = classesMap[c].id;
        const sectionId = sectionsMap[`${c} ${s}`].id;
        
        const record = await prisma.teacher_class_sections.create({
          data: { teacherId, classId, sectionId, subjectId }
        });
        tcsRecords.push(record);
      }
    }
  };
  
  await addTcs('Priya Sharma', 'MATH', ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']); 
  await addTcs('Rajiv Menon', 'SCI', ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']);
  await addTcs('Anitha Krishnan', 'ENG', ['Class 6', 'Class 7']);
  await addTcs('Anitha Krishnan', 'SS', ['Class 6', 'Class 7']);
  await addTcs('Suresh Babu', 'SS', ['Class 8', 'Class 9', 'Class 10']);
  await addTcs('Kavitha Reddy', 'TEL', ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']);
  await addTcs('Arun Prakash', 'CS', ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10']);
  await addTcs('Arun Prakash', 'ENG', ['Class 8', 'Class 9', 'Class 10']);

  // STEP 9 — CREATE TIMETABLE
  console.log('Creating timetable...');
  const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
  const startTimes = ['08:00', '08:45', '09:30', '10:30', '11:15', '12:00'];
  const endTimes = ['08:45', '09:30', '10:15', '11:15', '12:00', '12:45'];
  
  for (const tcs of tcsRecords) {
    for (const day of days) {
      const periodIdx = Math.floor(Math.random() * 6);
      await prisma.timetable.create({
        data: {
          teacherClassSectionId: tcs.id,
          dayOfWeek: day,
          startTime: startTimes[periodIdx],
          endTime: endTimes[periodIdx]
        }
      });
    }
  }

  // STEP 10 — CREATE ATTENDANCE
  console.log('Creating attendance...');
  const today = new Date();
  const attendanceData = [];
  for (const student of students) {
    const mathTcs = tcsRecords.find(t => t.subjectId === subjects['MATH'].id && t.sectionId === student.sectionId);
    
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      if (d.getDay() === 0 || d.getDay() === 6) continue;
      
      const rand = Math.random();
      let status = 'P';
      if (rand > 0.92) status = 'A';
      else if (rand > 0.8) status = 'L';

      attendanceData.push({
        studentId: student.id,
        sectionId: student.sectionId,
        date: d,
        status,
        markedByTeacher: mathTcs?.teacherId || teachersMap['Priya Sharma'].id
      });
    }
  }
  await prisma.attendance.createMany({ data: attendanceData });

  // STEP 11 & 12 & 13 — ASSIGNMENTS, EXAMS
  console.log('Creating assignments & exams...');
  const marksData: any[] = [];
  const examResultsData: any[] = [];

  for (const tcs of tcsRecords) {
    for (let i = 1; i <= 3; i++) {
      const type = i === 1 ? 'HOMEWORK' : (i === 2 ? 'TEST' : 'PROJECT');
      const maxMarks = i === 3 ? 50 : 25;
      const dueDate = new Date();
      dueDate.setDate(today.getDate() + (i * 3));
      
      const assignment = await prisma.assignments.create({
        data: {
          title: `${type} ${i}`,
          description: `Description for ${type} ${i}`,
          teacherId: tcs.teacherId,
          classId: tcs.classId,
          sectionId: tcs.sectionId,
          subjectId: tcs.subjectId,
          dueDate,
          maxMarks,
          type
        }
      });

      const sectStudents = students.filter(s => s.sectionId === tcs.sectionId);
      for (const s of sectStudents) {
        let obtainedMarks = Math.floor(maxMarks * (0.6 + (Math.random() * 0.35)));
        if (Math.random() < 0.1) obtainedMarks = Math.floor(maxMarks * (Math.random() * 0.4)); 
        
        marksData.push({
          studentId: s.id,
          assignmentId: assignment.id,
          score: obtainedMarks,
        });
      }
    }

    const unitTest = await prisma.exams.create({
      data: {
        name: 'Unit Test 1',
        classId: tcs.classId,
        sectionId: tcs.sectionId,
        subjectId: tcs.subjectId,
        examDate: new Date(today.getTime() - 20 * 24 * 60 * 60 * 1000),
        maxMarks: 50,
      }
    });

    const midTerm = await prisma.exams.create({
      data: {
        name: 'Mid-Term',
        classId: tcs.classId,
        sectionId: tcs.sectionId,
        subjectId: tcs.subjectId,
        examDate: new Date(today.getTime() - 10 * 24 * 60 * 60 * 1000),
        maxMarks: 100,
      }
    });

    const sectStudents = students.filter(s => s.sectionId === tcs.sectionId);
    for (const s of sectStudents) {
      for (const exam of [unitTest, midTerm]) {
        let obtainedMarks = Math.floor(exam.maxMarks * (0.6 + (Math.random() * 0.35)));
        let grade = obtainedMarks >= (exam.maxMarks * 0.8) ? 'A' :
                    obtainedMarks >= (exam.maxMarks * 0.6) ? 'B' :
                    obtainedMarks >= (exam.maxMarks * 0.4) ? 'C' : 'F';
                    
        examResultsData.push({
          examId: exam.id,
          studentId: s.id,
          marks: obtainedMarks,
          grade
        });
      }
    }
  }

  if (marksData.length > 0) {
    console.log(`Inserting ${marksData.length} marks records...`);
    await prisma.marks.createMany({ data: marksData });
  }

  if (examResultsData.length > 0) {
    console.log(`Inserting ${examResultsData.length} exam results...`);
    await prisma.exam_results.createMany({ data: examResultsData });
  }

  // STEP 14 — FEES
  console.log('Creating fees...');
  for (const s of students) {
    const r = Math.random();
    let paidAmount = 0;
    if (r > 0.66) paidAmount = 45000;
    else if (r > 0.33) paidAmount = 22500;
    
    const fee = await prisma.student_fees.create({
      data: {
        studentId: s.id,
        totalFee: 45000,
        paidAmount,
        pendingAmount: 45000 - paidAmount,
        status: paidAmount === 45000 ? 'PAID' : (paidAmount > 0 ? 'PARTIAL' : 'PENDING'),
      }
    });

    if (paidAmount > 0) {
      const pmt = await prisma.fee_payments.create({
        data: {
          feeId: fee.id,
          paymentMode: r > 0.8 ? 'UPI' : 'CASH',
          paymentDate: new Date(today.getTime() - 15 * 24 * 60 * 60 * 1000),
          amount: paidAmount,
          receiptNumber: `RCP-2024-${s.id}`,
        }
      });
      await prisma.fee_receipts.create({
        data: {
          paymentId: pmt.id,
          receiptUrl: `https://greenvalleyschool.in/receipts/RCP-2024-${s.id}.pdf`,
          sentToParent: true
        }
      });
    }
  }

  // STEP 15 — ANNOUNCEMENTS
  console.log('Creating announcements...');
  await prisma.announcements.createMany({
    data: [
      { title: 'Annual Sports Day', content: 'Annual Sports Day on 15th.', targetType: 'ALL', createdBy: adminUser.id },
      { title: 'Parent-Teacher Meeting', content: 'PTM on 30th.', targetType: 'PARENTS', createdBy: adminUser.id },
      { title: 'Science Exhibition', content: 'Science teachers prepare.', targetType: 'TEACHERS', createdBy: adminUser.id }
    ]
  });

  // STEP 16 — NOTIFICATIONS
  console.log('Creating notifications...');
  for (const parent of Object.values(parentsMap)) {
    const p = parent as any;
    const notifs = await Promise.all([
      prisma.notifications.create({
        data: { userId: p.user.id, type: 'ATTENDANCE', title: 'Attendance Alert', message: 'Student was absent.', priority: 'HIGH', isRead: false, alertStatus: 'OPEN' }
      }),
      prisma.notifications.create({
        data: { userId: p.user.id, type: 'FEE', title: 'Fee Reminder', message: 'Fee due.', priority: 'MEDIUM', isRead: true, alertStatus: 'CLOSED' }
      })
    ]);
    
    for (const n of notifs) {
      await prisma.notification_deliveries.createMany({
        data: [
          { notificationId: n.id, channel: 'PORTAL', status: 'DELIVERED', sentAt: new Date(), deliveredAt: new Date() },
          { notificationId: n.id, channel: 'EMAIL', status: 'PENDING', sentAt: new Date() }
        ]
      });
    }
  }

  // STEP 17 — NOTIFICATION PREFERENCES
  console.log('Creating notification preferences...');
  const allUsers = await prisma.user.findMany();
  for (const u of allUsers) {
    await prisma.notification_preferences.create({
      data: {
        userId: u.id,
        smsEnabled: true, emailEnabled: true, pushEnabled: true,
        dailySummary: true, weeklyReport: true, achievements: true,
        attendanceAlerts: true, feeReminders: true
      }
    });
  }

  // STEP 18 — TEACHER REMARKS
  console.log('Creating remarks...');
  for (const tName of Object.keys(teachersMap)) {
    const teacherId = teachersMap[tName].id;
    for (let i = 0; i < 2; i++) {
      const rS = students[Math.floor(Math.random() * students.length)];
      await prisma.teacher_remarks.create({
        data: {
          teacherId, studentId: rS.id,
          remark: 'Excellent participation in class discussions. Keep it up.',
          aiGeneratedVersion: 'The student participates excellently in class discussions.',
          priority: i % 2 === 0 ? 'NORMAL' : 'HIGH',
          status: 'APPROVED',
        }
      });
    }
  }

  // STEP 19 & 20 & 21
  console.log('Creating PTM, Complaints, Messages...');
  let parentIndex = 0;
  for (const parent of Object.values(parentsMap)) {
    const p = parent as any;
    const bookingTime = new Date(today.getTime() + 5 * 24 * 60 * 60 * 1000 + (parentIndex * 30 * 60 * 1000)); // 30 mins slot each
    // PTM
    await prisma.ptm_bookings.create({
      data: {
        parentId: p.profile.id,
        teacherId: teachersMap['Priya Sharma'].id,
        studentId: students.find(s => s.parentId === p.profile.id)!.id,
        bookingTime,
        durationMinutes: 15,
        status: 'CONFIRMED'
      }
    });
    parentIndex++;
    
    // Complaints
    const c1 = await prisma.complaints.create({
      data: {
        parentId: p.profile.id,
        complaintType: 'Academic', subject: 'Homework load is too high',
        description: 'My child is being given excessive homework which is affecting their health.',
        priority: 'MEDIUM', status: 'OPEN'
      }
    });
    const c2 = await prisma.complaints.create({
      data: {
        parentId: p.profile.id,
        complaintType: 'Behaviour', subject: 'Bullying incident in class',
        description: 'My child reported an incident of bullying and I would like this addressed urgently.',
        priority: 'HIGH', status: 'IN_PROGRESS'
      }
    });
    await prisma.complaint_replies.create({
      data: {
        complaintId: c2.id,
        userId: adminUser.id,
        message: 'We have noted your complaint and the class teacher has been informed.'
      }
    });

    // Messages
    await prisma.message.create({
      data: {
        senderId: p.user.id,
        receiverId: teachersMap['Priya Sharma'].userId,
        message: "Hello, I wanted to check on my child's progress this month.",
        isRead: true
      }
    });
    await prisma.message.create({
      data: {
        senderId: teachersMap['Priya Sharma'].userId,
        receiverId: p.user.id,
        message: "Your child is doing well.",
        isRead: true
      }
    });
  }

  // Audit Logs
  for (const u of allUsers) {
    await prisma.audit_logs.create({ data: { action: "USER_CREATED", entity: "User", entityId: u.id, userId: adminUser.id } });
  }

  console.log("✅ Seed completed successfully");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
}).finally(async () => {
  console.log('Disconnecting from DB...');
  await prisma.$disconnect();
});
