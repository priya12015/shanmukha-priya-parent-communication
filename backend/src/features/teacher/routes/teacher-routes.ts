import { Role } from "@prisma/client";
import { type Router as ExpressRouter, Router } from "express";
import { requireAuth, requireRole } from "../../../middleware/auth-middleware";
import {
	createAnnouncement,
	createAssignment,
	getPtmRequests,
	getTeacherDashboard,
	submitBulkAttendance,
	submitMarks,
	submitRemark,
	updatePtmStatus,
	getTeacherStudents,
	getTeacherAssignments,
	updateTeacherAssignment,
	deleteTeacherAssignment,
	getTeacherExams,
	createTeacherExam,
	deleteExam,
	submitExamResults,
	getTeacherRemarks,
	updateTeacherRemark,
	deleteTeacherRemark,
	createPtm,
	deleteTeacherPtm,
	getTeacherNotifications,
	getTeacherUnreadCount,
	markTeacherNotificationAsRead,
	markAllTeacherNotificationsAsRead,
	getTeacherProfile,
	updateTeacherProfile,
	uploadSyllabusPdf,
	listTeacherComplaints,
	teacherReplyToComplaint,
	updateTeacherComplaintStatus,
	uploadAttendanceExcel,
	uploadExamResultsExcel,
	raiseTeacherComplaint,
	getTeacherDocuments,
	updateExamSyllabus
} from "../controllers/teacher-controller";

const router: ExpressRouter = Router();

// Protect all routes
router.use(requireAuth, requireRole([Role.TEACHER]));

router.get("/dashboard", getTeacherDashboard);
router.get("/students", getTeacherStudents);
router.post("/attendance", submitBulkAttendance);
router.post("/attendance/excel-upload", uploadAttendanceExcel);
router.post("/announcements", createAnnouncement);
router.post("/assignments", createAssignment);
router.get("/assignments", getTeacherAssignments);
router.put("/assignments/:id", updateTeacherAssignment);
router.delete("/assignments/:id", deleteTeacherAssignment);
router.post("/marks", submitMarks);
router.post("/remarks", submitRemark);
router.get("/remarks", getTeacherRemarks);
router.put("/remarks/:id", updateTeacherRemark);
router.delete("/remarks/:id", deleteTeacherRemark);
router.get("/ptm", getPtmRequests);
router.post("/ptm", createPtm);
router.put("/ptm/:id", updatePtmStatus);
router.delete("/ptm/:id", deleteTeacherPtm);

// Exams
router.get("/exams", getTeacherExams);
router.post("/exams", createTeacherExam);
router.delete("/exams/:id", deleteExam);
router.put("/exams/:examId/syllabus", updateExamSyllabus);
router.post("/results", submitExamResults);
router.post("/exams/:examId/results/excel-upload", uploadExamResultsExcel);

// Documents (admin-uploaded, filtered to teacher's subjects)
router.get("/documents", getTeacherDocuments);

// Notifications
router.get("/notifications", getTeacherNotifications);
router.get("/notifications/unread/count", getTeacherUnreadCount);
router.put("/notifications/:notificationId/read", markTeacherNotificationAsRead);
router.put("/notifications/read-all", markAllTeacherNotificationsAsRead);

// Profile
router.get("/profile", getTeacherProfile);
router.put("/profile", updateTeacherProfile);

// Syllabus file upload
router.post("/upload", uploadSyllabusPdf);

// Complaints
router.get("/complaints", listTeacherComplaints);
router.post("/complaints", raiseTeacherComplaint);
router.post("/complaints/:complaintId/replies", teacherReplyToComplaint);
router.put("/complaints/:complaintId/status", updateTeacherComplaintStatus);

export { router as teacherRouter };
