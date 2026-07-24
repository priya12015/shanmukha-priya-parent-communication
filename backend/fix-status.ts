import { prisma } from './src/database';

async function main() {
    console.log('Fixing PARTIAL statuses...');
    const result = await prisma.student_fees.updateMany({
        where: { status: 'PARTIAL' },
        data: { status: 'PARTIALLY_PAID' }
    });
    console.log(`Updated ${result.count} records from PARTIAL to PARTIALLY_PAID.`);
    
    const result2 = await prisma.student_fees.updateMany({
        where: {
            status: 'PENDING',
            paidAmount: { gt: 0 }
        },
        data: { status: 'PARTIALLY_PAID' }
    });
    console.log(`Updated ${result2.count} incorrectly pending records to PARTIALLY_PAID.`);
    
    console.log('Testing alert check...');
    const { adminService } = require('./src/features/admin/services/admin-service');
    const alerts = await adminService.checkAndAlertFeeDeadlines();
    console.log('Generated alerts:', alerts);
}

main().catch(console.error).finally(() => process.exit(0));
