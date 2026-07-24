import { Role } from "@prisma/client";
import { type Router as ExpressRouter, Router } from "express";
import { requireAuth, requireRole } from "../../../middleware/auth-middleware";
import {
	bookPtm,
	updateParentPtmStatus,
	deleteParentPtm,
	deleteNotification,
	getNotifications,
	getParentDashboard,
	getUnreadCount,
	markAllAsRead,
	markNotificationAsRead,
	payFee,
	raiseComplaint,
	replyToComplaint,
	updateParentProfile,
	downloadParentReceipt,
	getParentCalendar,
} from "../controllers/parent-controller";

const router: ExpressRouter = Router();

// Protect all routes
router.use(requireAuth, requireRole([Role.PARENT]));

router.get("/dashboard", getParentDashboard);
router.get("/calendar", getParentCalendar);
router.post("/ptm", bookPtm);
router.put("/ptm/:id", updateParentPtmStatus);
router.delete("/ptm/:id", deleteParentPtm);

// Fees payment
router.post("/fees/pay", payFee);
router.get("/receipts/:paymentId", downloadParentReceipt);

// Grievances / Complaints
router.post("/complaints", raiseComplaint);
router.post("/complaints/:complaintId/replies", replyToComplaint);

// Profile
router.put("/profile", updateParentProfile);

// Notification routes
router.get("/notifications", getNotifications);
router.get("/notifications/unread/count", getUnreadCount);
router.put("/notifications/:notificationId/read", markNotificationAsRead);
router.put("/notifications/read/all", markAllAsRead);
router.delete("/notifications/:notificationId", deleteNotification);

export { router as parentRouter };
