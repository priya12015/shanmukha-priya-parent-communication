import { prisma } from './src/database/prisma';

async function main() {
    const dl = await prisma.fee_deadlines.deleteMany();
    console.log('Deleted ' + dl.count + ' deadlines');

    const pay = await prisma.fee_payments.deleteMany();
    console.log('Deleted ' + pay.count + ' payment history records');

    const fees = await prisma.student_fees.findMany();
    for (const f of fees) {
        let breakdown = [];
        if (f.breakdown) {
            try {
                breakdown = JSON.parse(f.breakdown as string);
                breakdown = breakdown.map((b: any) => ({
                    ...b,
                    paid: 0
                }));
            } catch (e) {}
        }
        await prisma.student_fees.update({
            where: { id: f.id },
            data: {
                paidAmount: 0,
                pendingAmount: f.totalFee,
                status: 'PENDING',
                breakdown: JSON.stringify(breakdown)
            }
        });
    }
    console.log('Reset ' + fees.length + ' student fee ledgers');
}
main().catch(console.error).finally(() => prisma.$disconnect());
