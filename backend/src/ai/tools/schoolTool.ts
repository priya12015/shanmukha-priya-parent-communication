import { prisma } from '@/database';

export async function getSchoolData() {
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // 1. Overall attendance for today
  const todayAttendance = await prisma.attendance.findMany({
    where: { date: { gte: startOfDay } },
    include: {
      student: {
        include: { classes: true, sections: true }
      }
    }
  });

  const totalStudentsWithAttendance = todayAttendance.length;
  const presentCount = todayAttendance.filter(a => a.status === 'P').length;
  const absentCount = todayAttendance.filter(a => a.status === 'A').length;

  // Breakdown by class
  const classAttendance: Record<string, { total: number; present: number }> = {};
  for (const a of todayAttendance) {
    if (!a.student?.classes || !a.student?.sections) continue;
    const className = `${a.student.classes.name} ${a.student.sections.name}`;
    if (!classAttendance[className]) classAttendance[className] = { total: 0, present: 0 };
    classAttendance[className].total += 1;
    if (a.status === 'P') classAttendance[className].present += 1;
  }

  const classBreakdown = Object.entries(classAttendance).map(([name, data]) => ({
    name,
    percentage: data.total > 0 ? Math.round((data.present / data.total) * 100) : 0
  }));

  const classesNeedingAttention = classBreakdown.filter(c => c.percentage < 80);

  // 2. Fees summary
  const studentFees = await prisma.student_fees.findMany({
    include: {
      fee_payments: true
    }
  });

  let totalExpected = 0;
  let totalCollected = 0;
  for (const sf of studentFees) {
    totalExpected += sf.totalFee;
    for (const payment of sf.fee_payments) {
      totalCollected += Number(payment.amount);
    }
  }

  // 3. Teacher activity & Parent requests
  const pendingPTMs = await prisma.ptm_bookings.count({
    where: { status: 'PENDING' }
  });

  const recentComplaints = await prisma.complaints.count({
    where: { status: 'OPEN' }
  });

  return {
    attendance: {
      totalRecorded: totalStudentsWithAttendance,
      present: presentCount,
      absent: absentCount,
      percentage: totalStudentsWithAttendance > 0 ? Math.round((presentCount / totalStudentsWithAttendance) * 100) : 0,
      classesNeedingAttention,
    },
    fees: {
      totalExpected,
      totalCollected,
      pending: totalExpected - totalCollected
    },
    activity: {
      pendingComplaints: recentComplaints,
      pendingPTMs
    }
  };
}
