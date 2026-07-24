import { Role } from "@prisma/client";
import { type Router as ExpressRouter, Router } from "express";
import {
	enforcePasswordChange,
	requireAuth,
	requireRole,
} from "../../../middleware/auth-middleware";
import {
	createClass,
	createParent,
	createSection,
	createStudent,
	createTeacher,
	listClasses,
	listParents,
	listStudents,
	deleteStudent,
	listTeachers,
	deleteTeacher,
	resendParentCredentials,
	resendTeacherCredentials,
	getDashboard,
	listFees,
	getPaymentHistory,
	recordPayment,
	downloadReceipt,
	updateFeeStructure,
	listDocuments,
	uploadDocument,
	deleteDocument,
	listAnnouncements,
	createAnnouncement,
	getTeacherTimetable,
	addTeacherTimetableEntry,
	deleteTeacherTimetableEntry,
	listComplaints,
	adminReplyToComplaint,
	updateComplaintStatus,
	getAdminNotifications,
	getAdminUnreadCount,
	markAdminNotificationAsRead,
	markAllAdminNotificationsAsRead,
	listFeeDeadlines,
	setFeeDeadline,
	updateFeeDeadline,
	triggerAgentAlerts,
	getAttendanceHistory
} from "../controllers/admin-controller";
import { bulkEnrollStudents, bulkEnrollTeachers } from "../controllers/bulkController";


const router: ExpressRouter = Router();

// All admin routes require: authentication + password changed + ADMIN role
router.use(requireAuth, enforcePasswordChange, requireRole([Role.ADMIN]));

// ── Dashboard ──
router.get("/dashboard", getDashboard);

// ── Teacher Management ──
router.post("/teachers", createTeacher);
router.post("/create-teacher", createTeacher);
router.post("/teachers/resend-credentials", resendTeacherCredentials);
router.get("/teachers", listTeachers);
router.get("/teachers/:id/timetable", getTeacherTimetable);
router.post("/teachers/:id/timetable", addTeacherTimetableEntry);
router.delete("/timetable/:id", deleteTeacherTimetableEntry);
router.post("/teachers/bulk-enroll", bulkEnrollTeachers);
router.delete("/teachers/:id", deleteTeacher);

// ── Student Management (auto-creates Parent accounts) ──
router.post("/students", createStudent);
router.post("/students/bulk-enroll", bulkEnrollStudents);
router.get("/students", listStudents);
router.delete("/students/:id", deleteStudent);

// ── Parent Management ──
router.post("/parents", createParent);
router.post("/create-parent", createParent);
router.post("/parents/resend-credentials", resendParentCredentials);
router.get("/parents", listParents);

// ── Class & Section Management ──
router.post("/classes", createClass);
router.get("/classes", listClasses);
router.post("/sections", createSection);

// ── Fee Management ──
router.get("/fees/deadlines", listFeeDeadlines);
router.post("/fees/deadlines", setFeeDeadline);
router.put("/fees/deadlines/:id", updateFeeDeadline);
router.post("/fees/agent-alerts", triggerAgentAlerts);
router.get("/fees", listFees);
router.get("/payments/history", getPaymentHistory);
router.post("/payments", recordPayment);
router.get("/receipts/:paymentId", downloadReceipt);
router.put("/fees/:id", updateFeeStructure);

// ── Documents (pre-RAG) ──
router.get("/documents", listDocuments);
router.post("/documents", uploadDocument);
router.delete("/documents/:id", deleteDocument);

// ── Announcements ──
router.get("/announcements", listAnnouncements);
router.post("/announcements", createAnnouncement);

// ── Complaints ──
router.get("/complaints", listComplaints);
router.post("/complaints/:complaintId/replies", adminReplyToComplaint);
router.put("/complaints/:complaintId/status", updateComplaintStatus);

// ── Notifications ──
router.get("/notifications", getAdminNotifications);
router.get("/notifications/unread/count", getAdminUnreadCount);
router.put("/notifications/:notificationId/read", markAdminNotificationAsRead);
router.put("/notifications/read-all", markAllAdminNotificationsAsRead);

// ── Attendance Audit ──
router.get("/attendance-history", getAttendanceHistory);

export { router as adminRouter };
