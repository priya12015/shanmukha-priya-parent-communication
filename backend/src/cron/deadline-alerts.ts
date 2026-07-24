import cron from 'node-cron';
import { adminService } from '../features/admin/services/admin-service';

export function startDeadlineAlertsCron() {
	// Run every day at 8:00 AM server time
	cron.schedule('0 8 * * *', async () => {
		console.log('[Cron] Running daily fee deadline alerts check...');
		try {
			const result = await adminService.checkAndAlertFeeDeadlines();
			console.log(`[Cron] Deadline alerts check completed. Generated ${result.alertsSent ?? 0} alerts.`);
		} catch (error) {
			console.error('[Cron] Error running fee deadline alerts:', error);
		}
	});

	console.log('[Cron] Deadline alerts cron job scheduled (Runs daily at 8:00 AM).');
}
