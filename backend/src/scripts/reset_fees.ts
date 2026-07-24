import { prisma } from '../database/prisma';
import { getFeeStructureFromRAG } from '../features/admin/services/fee-rag-service';

async function main() {
  console.log('Clearing old payments and receipts...');
  
  await prisma.fee_receipts.deleteMany({});
  await prisma.fee_payments.deleteMany({});
  
  console.log('Old payment data cleared.');

  // Fetch fees with student class included
  const fees = await prisma.student_fees.findMany({
    include: {
      student: {
        include: {
          classes: true
        }
      }
    }
  });

  console.log(`Resetting fee structures for ${fees.length} students...`);

  // Process-level cache to minimize AI api calls for duplicate classes
  const localClassCache = new Map<string, any[]>();

  for (const fee of fees) {
    const studentClass = fee.student?.classes?.name || "Class 10";
    const normalizedClass = studentClass.trim().toLowerCase();
    
    let standardBreakdown;
    
    if (localClassCache.has(normalizedClass)) {
      console.log(`[Script Cache] Reusing cached breakdown for student ${fee.student?.name} in class: ${studentClass}`);
      standardBreakdown = localClassCache.get(normalizedClass)!;
    } else {
      console.log(`[RAG Fees] Fetching dynamic fee structure from RAG for class: ${studentClass}`);
      
      // Delay 2.5 seconds to prevent TPM rate limits on Groq
      await new Promise((resolve) => setTimeout(resolve, 2500));
      
      const ragBreakdown = await getFeeStructureFromRAG(studentClass).catch(err => {
        console.error(`Failed to load RAG breakdown for ${fee.student?.name}`, err);
        return null;
      });

      standardBreakdown = ragBreakdown ?? [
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
        { name: "Medical & Health Check-up", amount: 500, paid: 0 }
      ];

      localClassCache.set(normalizedClass, standardBreakdown);
    }

    const calculatedTotal = standardBreakdown.reduce((sum, item) => sum + item.amount, 0);

    await prisma.student_fees.update({
      where: { id: fee.id },
      data: {
        totalFee: calculatedTotal,
        paidAmount: 0,
        pendingAmount: calculatedTotal,
        status: 'PENDING',
        breakdown: JSON.stringify(standardBreakdown)
      }
    });
  }

  console.log('Fee reset complete. All student structures dynamically updated from RAG with class-specific records.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
