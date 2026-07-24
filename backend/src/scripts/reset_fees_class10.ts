import { prisma } from '../database/prisma';

async function main() {
  console.log('Clearing old payments, receipts and deadlines...');
  
  await prisma.fee_receipts.deleteMany({});
  await prisma.fee_payments.deleteMany({});
  await prisma.fee_deadlines.deleteMany({});
  
  console.log('Old payment data cleared.');

  // Find all students and reset their fee structures
  // For the sake of this prompt, we will assume all students are class 10 for demonstration,
  // or apply specifically to a student if their name matches 'Sahithi Challagundla'.
  const students = await prisma.students.findMany({
    include: { student_fees: true }
  });
  
  console.log(`Resetting fee structures for ${students.length} students...`);

  const class10Breakdown = [
    { name: "Registration Fee", amount: 500, paid: 0 },
    { name: "Admission Fee", amount: 18000, paid: 0 },
    { name: "Security Deposit", amount: 5000, paid: 0 },
    { name: "Tuition Fee", amount: 78000, paid: 0 },
    { name: "Annual Development Fee", amount: 8000, paid: 0 },
    { name: "Computer & Smart Class Fee", amount: 5000, paid: 0 },
    { name: "Library Fee", amount: 1200, paid: 0 },
    { name: "Laboratory Fee", amount: 4000, paid: 0 },
    { name: "Sports & Physical Education", amount: 3500, paid: 0 },
    { name: "Art & Cultural Activities", amount: 3000, paid: 0 },
    { name: "Examination Fee", amount: 3000, paid: 0 },
    { name: "Student Diary & ID Card", amount: 500, paid: 0 },
    { name: "Medical & Health Check-up", amount: 500, paid: 0 },
    { name: "Transportation Fee", amount: 2500, paid: 0 }
  ];

  const totalFeeClass10 = 131700;

  for (const student of students) {
    if (student.student_fees && student.student_fees.length > 0) {
      await prisma.student_fees.update({
        where: { id: student.student_fees[0].id },
        data: {
          totalFee: totalFeeClass10,
          paidAmount: 0,
          pendingAmount: totalFeeClass10,
          status: 'PENDING',
          breakdown: JSON.stringify(class10Breakdown)
        }
      });
    } else {
      await prisma.student_fees.create({
        data: {
          studentId: student.id,
          totalFee: totalFeeClass10,
          paidAmount: 0,
          pendingAmount: totalFeeClass10,
          status: 'PENDING',
          breakdown: JSON.stringify(class10Breakdown)
        }
      });
    }
  }

  console.log(`Fee reset complete. All students set to Class 10 breakdown of ₹${totalFeeClass10} (0 Paid).`);

  // Create standard fee deadlines for Class 10
  const deadlineDate = new Date();
  deadlineDate.setDate(deadlineDate.getDate() + 30); // Due in 30 days
  
  for (const item of class10Breakdown) {
    try {
      await prisma.fee_deadlines.create({
        data: {
          className: '10', // Default to 10 for now since these are class 10 fees
          feeComponent: item.name,
          deadlineDate: deadlineDate
        }
      });
    } catch (e) {
      // ignore unique constraint errors if already exists
    }
  }
  
  console.log('Fee deadlines generated.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
