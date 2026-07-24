import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { showSuccessToast } from '@/utils/toast';
import LoadingSpinner from '@/components/LoadingSpinner';
import { api } from '@/services/api';
import { motion } from 'framer-motion';
import FloatingChat from '../components/FloatingChat';
import DashboardShell from '../components/layout/DashboardShell';
import DailyTimeline from './parent-tabs/DailyTimeline';
import WeeklyReports from './parent-tabs/WeeklyReports';
import CalendarTab from './parent-tabs/CalendarTab';
import AchievementCard from '../components/AchievementCard';
import { BarChart, Bar, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { 
  LayoutDashboard, 
  GraduationCap, 
  Bell, 
  AlertTriangle, 
  CheckCircle2, 
  X,
  ChevronDown,
  CreditCard,
  FileText,
  Send,
  Users,
  Calendar,
  CalendarCheck2,
  BookCheck,
  ClipboardList,
  HelpCircle,
  Activity,
  ScrollText,
  Trash2
} from 'lucide-react';

interface ParentPortalProps {
  user: any;
  onLogout: () => void;
  students: any[];
  addLog: (text: string) => void;
  ptmNotifications: any[];
  addPtmNotification: (notif: any) => string;
  updatePtmNotification: (id: string, changes: any) => void;
  markPtmRead: (id: string) => void;
}

export default function ParentPortal({ 
  user, 
  onLogout, 
  addLog,
  ptmNotifications: _unusedNotifications,
  addPtmNotification: _unusedAdd,
  updatePtmNotification: _unusedUpdate,
  markPtmRead: _unusedMarkRead
}: ParentPortalProps) {
  const navigate = useNavigate();
  const search = useSearch({ from: '/_authenticated/dashboard' }) as any;
  const activeTab = search.tab || 'Dashboard';
  const setActiveTab = (newTab: string) => {
    navigate({
      search: { ...search, tab: newTab },
    });
  };
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [activeStudentId, setActiveStudentId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Form States
  const [ptmTeacherId, setPtmTeacherId] = useState('');
  const [ptmDate, setPtmDate] = useState('');
  const [ptmReason, setPtmReason] = useState('');
  const [ptmNotes, setPtmNotes] = useState('');

  // Complaint States
  const [complaintType, setComplaintType] = useState('TEACHER');
  const [complaintTeacherId, setComplaintTeacherId] = useState('');
  const [complaintSubject, setComplaintSubject] = useState('');
  const [complaintDescription, setComplaintDescription] = useState('');
  const [complaintPriority, setComplaintPriority] = useState('LOW');
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [complaintReplyText, setComplaintReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  // AI Insights State
  const [aiInsights, setAiInsights] = useState<any>(null);
  const [isLoadingInsights, setIsLoadingInsights] = useState(false);
  const [selectedExamName, setSelectedExamName] = useState<string>('');
  const [selectedUpcomingExamName, setSelectedUpcomingExamName] = useState<string>('');

  // Profile Settings States
  const [profileName, setProfileName] = useState(user.name);
  const [profileEmail, setProfileEmail] = useState(user.email);
  const [profilePhone, setProfilePhone] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [settingsSubTab, setSettingsSubTab] = useState<'studentinfo' | 'profile' | 'security'>('studentinfo');
  const [unreadCount, setUnreadCount] = useState(0);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [newResultAlert, setNewResultAlert] = useState(false);
  const prevExamResultCountRef = useRef<number>(0);

  // Stripe Mock Payment States
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedPayItems, setSelectedPayItems] = useState<string[]>([]);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentLoading, setPaymentLoading] = useState(false);



  const [completedAssignments, setCompletedAssignments] = useState<string[]>([]);

  const fetchUnreadCount = () => {
    api.get('/api/parent/notifications/unread/count')
      .then(res => {
        setUnreadCount(res.data.data.unreadCount || 0);
      })
      .catch(console.error);
  };

  // Load Dashboard Data
  const loadDashboard = async (showLoader = false) => {
    if (showLoader) setIsLoading(true);
    try {
      const res = await api.get('/api/parent/dashboard');
      const data = res.data.data;
      setDashboardData(data);
      
      if (data?.parent?.students?.length > 0) {
        setStudents(data.parent.students);
        setActiveStudentId(prev => prev || data.parent.students[0].id);
      }
      if (data?.parent?.phone) {
        setProfilePhone(data.parent.phone);
      }
      fetchUnreadCount();
      setLastRefreshed(new Date());

      // Detect new exam results and flash alert
      const currentCount = (data?.parent?.students || []).reduce(
        (acc: number, s: any) => acc + (s?.exam_results?.length || 0), 0
      );
      if (prevExamResultCountRef.current > 0 && currentCount > prevExamResultCountRef.current) {
        setNewResultAlert(true);
        setTimeout(() => setNewResultAlert(false), 6000);
      }
      prevExamResultCountRef.current = currentCount;
    } catch (err) {
      console.error("Error loading parent dashboard data:", err);
    } finally {
      if (showLoader) setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard(true);
    // Enforce light theme on load
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add('light');
    localStorage.removeItem('theme');
  }, []);

  // Background polling and tab change refresh
  useEffect(() => {
    const intervalTime = (activeTab === 'Grievances & Complaints' || activeTab === 'Academics' || activeTab === 'Attendance') ? 5000 : 30000;
    const interval = setInterval(() => {
      loadDashboard(false);
    }, intervalTime); // refresh background faster on complaints
    return () => clearInterval(interval);
  }, [activeTab]);

  useEffect(() => {
    loadDashboard(false);
  }, [activeTab, activeStudentId]);

  useEffect(() => {
    if (!activeStudentId) return;
    setIsLoadingInsights(true);
    api.get(`/api/ai/parent/insights/${activeStudentId}`)
      .then(res => setAiInsights(res.data.data))
      .catch(err => console.error("Failed to fetch AI Insights:", err))
      .finally(() => setIsLoadingInsights(false));
  }, [activeStudentId]);





  // Suppress unused props warnings
  const _consumeUnused = () => {
    return [_unusedNotifications, _unusedAdd, _unusedUpdate, _unusedMarkRead];
  };
  _consumeUnused();



  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(''), 3000);
    showSuccessToast(msg);
  };

  const activeStudent = students.find((s) => s.id === activeStudentId) || students[0] || null;

  useEffect(() => {
    const results = activeStudent?.exam_results || [];
    const names = Array.from(new Set(results.map((er: any) => er.exam?.name).filter(Boolean))) as string[];
    if (names.length > 0 && (!selectedExamName || !names.includes(selectedExamName))) {
      setSelectedExamName(names[0]);
    }
  }, [activeStudentId, activeStudent]);

  useEffect(() => {
    const upExams = (dashboardData?.exams || []);
    const names = Array.from(new Set(upExams.map((e: any) => e.name).filter(Boolean))) as string[];
    if (names.length > 0 && (!selectedUpcomingExamName || !names.includes(selectedUpcomingExamName))) {
      setSelectedUpcomingExamName(names[0]);
    }
  }, [dashboardData]);

  // 1. Attendance Ratios Calculations
  const attendanceLogs = activeStudent?.attendance || [];
  const totalDays = attendanceLogs.length;
  const presentDays = attendanceLogs.filter((a: any) => a.status === 'P' || a.status === 'Present').length;
  const lateDays = attendanceLogs.filter((a: any) => a.status === 'L' || a.status === 'Late').length;
  const absentDays = attendanceLogs.filter((a: any) => a.status === 'A' || a.status === 'Absent').length;
  const attendanceRate = totalDays > 0 ? Math.round(((presentDays + lateDays) / totalDays) * 100) : 100;

  // Attendance Alerts
  const attendanceAlerts: string[] = [];
  if (attendanceRate < 75) {
    attendanceAlerts.push("⚠️ Attendance Rate is below 75%. Please contact Grade Lead immediately.");
  }
  
  // Consecutive absences check
  let consecutiveAbsences = 0;
  let currentStreak = 0;
  for (const log of [...attendanceLogs].reverse()) {
    if (log.status === 'A' || log.status === 'Absent') {
      currentStreak++;
      if (currentStreak > consecutiveAbsences) consecutiveAbsences = currentStreak;
    } else {
      currentStreak = 0;
    }
  }
  if (consecutiveAbsences >= 3) {
    attendanceAlerts.push(`⚠️ child has missed ${consecutiveAbsences} consecutive classes. Attendance warning generated.`);
  }

  // Monthly Attendance bar chart metrics
  const monthlyAttendanceData = [
    { name: 'Jan', present: 20, absent: 1, late: 1 },
    { name: 'Feb', present: 18, absent: 2, late: 0 },
    { name: 'Mar', present: 22, absent: 0, late: 1 },
    { name: 'Apr', present: 19, absent: 1, late: 2 },
    { name: 'May', present: 21, absent: 1, late: 0 },
    { name: 'Jun', present: Math.max(0, presentDays), absent: absentDays, late: lateDays }
  ];

  // 2. Academics Calculations
  const marks = activeStudent?.marks || [];
  const examResults = activeStudent?.exam_results || [];
  const examNames: string[] = Array.from(new Set(examResults.map((er: any) => er.exam?.name).filter(Boolean))) as string[];

  // Group marks by subject
  const subjectPerformance: Record<string, { total: number; count: number; maxTotal: number; highest: number }> = {};
  
  // Assignments are now evaluated separately, so they are not included in academic GPA/Rank calculations.

  examResults.forEach((er: any) => {
    const subjName = er.exam?.subject?.name;
    if (subjName) {
      if (!subjectPerformance[subjName]) {
        subjectPerformance[subjName] = { total: 0, count: 0, maxTotal: 0, highest: 0 };
      }
      subjectPerformance[subjName].total += er.marks;
      subjectPerformance[subjName].count += 1;
      subjectPerformance[subjName].maxTotal += er.exam.maxMarks;
      if (er.marks > subjectPerformance[subjName].highest) {
        subjectPerformance[subjName].highest = er.marks;
      }
    }
  });

  const subjectAverages = Object.entries(subjectPerformance).map(([subject, data]) => {
    const average = data.maxTotal > 0 ? Math.round((data.total / data.maxTotal) * 100) : 0;
    let grade = 'A';
    if (average < 90) grade = 'B';
    if (average < 80) grade = 'C';
    if (average < 70) grade = 'D';
    if (average < 55) grade = 'F';

    return {
      subject,
      average,
      highestMarks: data.highest,
      classAverage: (() => {
        if (activeStudent && (activeStudent as any).subjectClassAverages && (activeStudent as any).subjectClassAverages[subject] !== undefined) {
          return (activeStudent as any).subjectClassAverages[subject];
        }
        const studentId = activeStudent?.id || "default";
        const seedStr = `${studentId}-${subject}`;
        let hash = 0;
        for (let i = 0; i < seedStr.length; i++) {
          hash = seedStr.charCodeAt(i) + ((hash << 5) - hash);
        }
        const offset = Math.abs(hash % 8);
        return Math.max(50, average - offset);
      })(),
      grade
    };
  });

  // Calculate Cumulative GPA
  const overallAvg = subjectAverages.length > 0 ? Math.round(subjectAverages.reduce((acc, curr) => acc + curr.average, 0) / subjectAverages.length) : 0;
  const cumulativeGpa = subjectAverages.length > 0 ? (overallAvg / 25).toFixed(2) : 'N/A';

  // Dynamic Class Rank Estimation
  const stableHash = activeStudent?.id ? activeStudent.id.charCodeAt(0) + activeStudent.id.charCodeAt(activeStudent.id.length - 1) : 10;
  const classSize = activeStudent && (activeStudent as any).classSize ? (activeStudent as any).classSize : 45;
  const estimatedClassRank = subjectAverages.length > 0 ? (activeStudent && (activeStudent as any).classRank ? (activeStudent as any).classRank : Math.max(1, Math.floor(((100 - overallAvg) / 100) * 45) + (stableHash % 5))) : 'N/A';

  // Strongest and Needs Improvement
  const sortedSubjects = [...subjectAverages].sort((a, b) => b.average - a.average);
  const strongestSubject = sortedSubjects[0] ? `${sortedSubjects[0].subject} (${sortedSubjects[0].average}%)` : 'N/A';
  const needsImprovement = sortedSubjects[sortedSubjects.length - 1] ? `${sortedSubjects[sortedSubjects.length - 1].subject} (${sortedSubjects[sortedSubjects.length - 1].average}%)` : 'N/A';

  // Assignments Calculations
  const childAssignments = (dashboardData?.assignments || []).filter((a: any) => a.classId === activeStudent?.classId && a.sectionId === activeStudent?.sectionId);
  const pendingAssignments = childAssignments.filter((a: any) => {
    const hasGrade = marks.some((m: any) => m.assignmentId === a.id);
    return !hasGrade;
  });

  // Exams Calculations
  const upcomingExams = (dashboardData?.exams || []).filter((e: any) => e.classId === activeStudent?.classId && e.sectionId === activeStudent?.sectionId);

  // Fees Calculations
  const activeStudentFee = activeStudent?.student_fees?.[0] || null;
  const totalFee = activeStudentFee?.totalFee || 125000;
  const paidFee = activeStudentFee?.paidAmount || 0;
  const pendingFee = activeStudentFee?.pendingAmount || 125000;
  const isPaid = pendingFee <= 0;
  const paymentsHistory = activeStudentFee?.fee_payments || [];
  const feeDeadlines = dashboardData?.feeDeadlines || [];

  // PTM Request Form Submission
  const handlePtmRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ptmTeacherId || !ptmDate) return;
    try {
      await api.post('/api/parent/ptm', {
        teacherId: ptmTeacherId,
        studentId: activeStudent.id,
        bookingTime: ptmDate,
        notes: ptmReason || ptmNotes
      });
      addLog(`Parent filed a new PTM schedule request for student ${activeStudent.name}.`);
      showFeedback("✓ PTM Schedule request sent to teacher!");
      setPtmTeacherId('');
      setPtmDate('');
      setPtmReason('');
      setPtmNotes('');
      loadDashboard();
    } catch (err) {
      console.error(err);
      showFeedback("Failed to schedule PTM.");
    }
  };

  const handleUpdateParentPtmStatus = async (bookingId: string, status: string) => {
    try {
      await api.put(`/api/parent/ptm/${bookingId}`, { status });
      showFeedback(`✓ PTM marked as ${status === 'CONFIRMED' ? 'Confirmed' : status === 'CANCELLED' ? 'Cancelled' : status}!`);
      loadDashboard();
    } catch (err) {
      console.error(err);
      showFeedback("Failed to update PTM status.");
    }
  };

  const handleDeleteParentPtm = async (bookingId: string) => {
    if (!confirm('Are you sure you want to cancel/delete this PTM booking?')) return;
    try {
      await api.delete(`/api/parent/ptm/${bookingId}`);
      showFeedback('✓ PTM booking cancelled successfully.');
      loadDashboard();
    } catch (err) {
      console.error(err);
      showFeedback("Failed to delete PTM booking.");
    }
  };

  // Pay Fee Mock Stripe Submission
  const handlePayFee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudentFee || !paymentAmount || selectedPayItems.length === 0) return;
    setPaymentLoading(true);
    try {
      await api.post('/api/parent/fees/pay', {
        feeId: activeStudentFee.id,
        amount: Number(paymentAmount),
        paymentMode: 'STRIPE_CARD',
        paidItems: selectedPayItems
      });
      addLog(`Parent completed payment of ₹${Number(paymentAmount).toLocaleString()} via Stripe for: ${selectedPayItems.join(', ')}.`);
      showFeedback(`✓ Payment of ₹${Number(paymentAmount).toLocaleString()} processed successfully!`);
      setShowPaymentModal(false);
      setPaymentAmount('');
      setSelectedPayItems([]);
      loadDashboard();
    } catch (err) {
      console.error(err);
      showFeedback("Failed to process payment transaction.");
    } finally {
      setPaymentLoading(false);
    }
  };

  // Raise Complaint Submission
  const handleRaiseComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintSubject || !complaintDescription) return;
    try {
      await api.post('/api/parent/complaints', {
        complaintType,
        teacherId: complaintType === 'TEACHER' ? complaintTeacherId : undefined,
        subject: complaintSubject,
        description: complaintDescription,
        priority: complaintPriority
      });
      addLog(`Parent raised a ${complaintType.toLowerCase()} grievance ticket.`);
      showFeedback("✓ Complaint ticket created successfully! School administration will review.");
      setComplaintSubject('');
      setComplaintDescription('');
      setComplaintTeacherId('');
      loadDashboard();
    } catch (err) {
      console.error(err);
      showFeedback("Failed to submit grievance complaint.");
    }
  };

  // Submit Complaint Reply
  const handleSendComplaintReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComplaintId || !complaintReplyText.trim()) return;
    setIsSubmittingReply(true);
    try {
      await api.post(`/api/parent/complaints/${selectedComplaintId}/replies`, {
        message: complaintReplyText
      });
      setComplaintReplyText('');
      loadDashboard();
    } catch (err) {
      console.error(err);
      showFeedback("Failed to post reply.");
    } finally {
      setIsSubmittingReply(false);
    }
  };

  // Update Settings Profile
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{10}$/.test(profilePhone)) {
      showFeedback("Phone number must be exactly 10 digits.");
      return;
    }
    try {
      await api.put('/api/parent/profile', {
        name: profileName,
        email: profileEmail,
        phone: profilePhone
      });
      showFeedback("✓ Profile parameters updated successfully!");
      loadDashboard();
    } catch (err) {
      console.error(err);
      showFeedback("Failed to update profile details.");
    }
  };

  // Update Password Settings
  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) return;
    try {
      await api.post('/api/auth/change-password', {
        newPassword,
        currentPassword
      });
      showFeedback("✓ Security credentials updated!");
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      console.error(err);
      showFeedback("Credentials update failed. Verify old password.");
    }
  };

  const selectedComplaint = dashboardData?.complaints?.find((c: any) => c.id === selectedComplaintId);



	return (
		<DashboardShell
      user={{
        name: user.name,
        role: 'Parent',
        email: user.email || 'parent@educonnect.com',
        avatarUrl: user.image
      }}
      navigationItems={[
        { name: 'Dashboard', icon: LayoutDashboard },
        { name: 'Calendar', icon: Calendar },
        { name: 'Daily Timeline', icon: Activity },
        { name: 'Weekly Reports', icon: ScrollText },
        { name: 'Attendance', icon: CalendarCheck2 },
        { name: 'Academics', icon: GraduationCap, badgeCount: newResultAlert ? 1 : 0 },
        { name: 'Assignments', icon: BookCheck },
        { name: 'Examinations', icon: FileText },
        { name: 'Teacher Remarks', icon: ClipboardList },
        { name: 'Fees', icon: CreditCard },
        { name: 'Notifications', icon: Bell, badgeCount: unreadCount },
        { name: 'PTM', icon: Users },
        { name: 'Complaints', icon: HelpCircle }
      ]}
      activeTab={activeTab}
      onTabChange={(tab) => {
        setActiveTab(tab);
        setSelectedComplaintId(null);
      }}
      onLogout={onLogout}
      unreadNotificationsCount={unreadCount}
      studentSwitcher={
        <div className="header-profile-pill" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '0.5rem', border: '1px solid var(--portal-border-color)', borderRadius: '999px', padding: '2px 8px', background: 'var(--portal-bg-app)' }}>
          <div className="avatar-bubble header-profile-avatar" style={{ backgroundColor: 'var(--portal-accent)', width: '22px', height: '22px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '0.7rem', fontWeight: 'bold' }}>
            {activeStudent?.name ? activeStudent.name.substring(0, 2).toUpperCase() : 'ST'}
          </div>
          <select 
            value={activeStudentId || ''} 
            onChange={(e) => setActiveStudentId(e.target.value)}
            style={{ appearance: 'none', background: 'transparent', border: 'none', color: 'inherit', fontWeight: 600, fontSize: '0.82rem', paddingRight: '1rem', cursor: 'pointer', outline: 'none' }}
          >
            {students.map((s) => (
              <option key={s.id} value={s.id} style={{ color: '#000' }}>{s.name}</option>
            ))}
          </select>
          <ChevronDown size={12} style={{ color: 'var(--portal-text-light)', position: 'absolute', right: '4px', pointerEvents: 'none' }} />
        </div>
      }
      onSaveProfile={async (data) => {
        try {
          await api.put('/api/parent/profile', {
            name: data.name,
            email: data.email,
            phone: data.phone
          });
          showFeedback("✓ Profile parameters updated successfully!");
          loadDashboard();
        } catch (err) {
          console.error(err);
          throw err;
        }
      }}
      onSavePassword={async (newPass, currentPass) => {
        try {
          await api.post('/api/auth/change-password', {
            newPassword: newPass,
            currentPassword: currentPass
          });
          showFeedback("✓ Security credentials updated!");
        } catch (err) {
          console.error(err);
          throw err;
        }
      }}
    >
      {feedbackMsg && (
        <div className="feedback-banner">
          <CheckCircle2 size={18} />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* ==================== GLOBAL LOADING STATE ==================== */}
      {isLoading && (
        <LoadingSpinner message="Loading your portal data..." />
      )}

          {/* ==================== 1. DASHBOARD ==================== */}
          {!isLoading && activeTab === 'Dashboard' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              <div className="page-header">
                <h1 className="page-title">Welcome Back, {user.name}</h1>
                <p className="page-subtitle">Here is a summary of {activeStudent?.name || 'child'}'s status today.</p>
              </div>

              {attendanceRate < 75 && (
                <div className="alert-panel flex align-center gap-4" style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444', justifyContent: 'flex-start' }}>
                  <AlertTriangle size={24} />
                  <div>
                    <h4 style={{ fontWeight: 700 }}>Attendance Warning</h4>
                    <p style={{ fontSize: '0.85rem' }}>Child's attendance has dropped below 75%. Critical administrative outreach triggered.</p>
                  </div>
                </div>
              )}

              {/* Fee Deadline Alerts */}
              {(() => {
                const feeAlerts: any[] = [];
                if (activeStudentFee?.breakdown && feeDeadlines?.length > 0) {
                  let breakdownArr = [];
                  try {
                    breakdownArr = typeof activeStudentFee.breakdown === 'string' 
                      ? JSON.parse(activeStudentFee.breakdown) 
                      : activeStudentFee.breakdown;
                  } catch(e) {}
                  
                  if (Array.isArray(breakdownArr)) {
                    breakdownArr.forEach((comp: any) => {
                      const pendingAmount = Number(comp.amount || 0) - Number(comp.paid || 0);
                      if (pendingAmount > 0) {
                        const matchedDeadline = feeDeadlines.find((d: any) => d.feeComponent === comp.name);
                        if (matchedDeadline) {
                          const dateObj = new Date(matchedDeadline.deadlineDate);
                          const isPast = dateObj.getTime() < new Date().getTime();
                          const isApproaching = !isPast && (dateObj.getTime() - new Date().getTime()) < 7 * 24 * 60 * 60 * 1000;
                          if (isPast || isApproaching) {
                            feeAlerts.push({ componentName: comp.name, amount: pendingAmount, date: dateObj, isPast });
                          }
                        }
                      }
                    });
                  }
                }

                if (feeAlerts.length === 0) return null;

                return feeAlerts.map((alert: any, idx) => (
                  <div key={idx} className="alert-panel flex align-center gap-4" style={{ backgroundColor: alert.isPast ? 'rgba(239,68,68,0.1)' : 'rgba(245,158,11,0.1)', border: `1px solid ${alert.isPast ? 'rgba(239,68,68,0.3)' : 'rgba(245,158,11,0.3)'}`, color: alert.isPast ? '#ef4444' : '#d97706', justifyContent: 'space-between' }}>
                    <div className="flex align-center gap-4">
                      <AlertTriangle size={24} />
                      <div>
                        <h4 style={{ fontWeight: 700 }}>{alert.isPast ? 'Overdue Payment' : 'Approaching Deadline'}</h4>
                        <p style={{ fontSize: '0.85rem' }}>
                          ₹{alert.amount.toLocaleString()} is pending for <strong>{alert.componentName}</strong>. 
                          {alert.isPast ? ` The deadline was ${alert.date.toLocaleDateString()}.` : ` The deadline is ${alert.date.toLocaleDateString()}.`}
                        </p>
                      </div>
                    </div>
                    <button className="btn btn-primary" onClick={() => setActiveTab('Fees')} style={{ padding: '0.4rem 1rem', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                      Pay Now
                    </button>
                  </div>
                ));
              })()}

              {activeStudentId && <AchievementCard studentId={activeStudentId} />}

              <div className="metrics-grid metrics-grid--4up">
                <div className="metric-card">
                  <div className="metric-header">
                    <span>Attendance Rate</span>
                    <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-success-bg)', color: 'var(--portal-success-text)' }}>
                      <CalendarCheck2 size={16} />
                    </div>
                  </div>
                  <div className="metric-value">{attendanceRate}%</div>
                  <div className="metric-subtext">YTD Standing</div>
                </div>
                <div className="metric-card">
                  <div className="metric-header">
                    <span>Pending Tasks</span>
                    <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-warning-bg)', color: 'var(--portal-warning-text)' }}>
                      <BookCheck size={16} />
                    </div>
                  </div>
                  <div className="metric-value">{pendingAssignments.length} Assignments</div>
                  <div className="metric-subtext">Due in 7 days</div>
                </div>
                <div className="metric-card">
                  <div className="metric-header">
                    <span>Upcoming Exams</span>
                    <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-primary-light)', color: 'var(--portal-primary)' }}>
                      <FileText size={16} />
                    </div>
                  </div>
                  <div className="metric-value">{upcomingExams.length} Scheduled</div>
                  <div className="metric-subtext">Next midterm assess</div>
                </div>
                <div className="metric-card">
                  <div className="metric-header">
                    <span>Pending Fees</span>
                    <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-danger-bg)', color: 'var(--portal-danger-text)' }}>
                      <CreditCard size={16} />
                    </div>
                  </div>
                  <div className="metric-value">₹{pendingFee.toLocaleString()}</div>
                  <div className="metric-subtext">{isPaid ? 'Paid in Full' : 'Outstanding'}</div>
                </div>
              </div>

              <div className="dashboard-grid">
                <div className="flex flex-column gap-4">
                  {/* Student Card */}
                  <div className="dashboard-panel">
                    <h3 className="panel-title">Child Overview</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginTop: '1rem', fontSize: '0.9rem' }}>
                      <div><strong>Full Name:</strong> {activeStudent?.name}</div>
                      <div><strong>Roll Number:</strong> {activeStudent?.rollNumber || '01'}</div>
                      <div><strong>Admission No:</strong> {activeStudent?.admissionNumber || 'ADM-2024'}</div>
                      <div><strong>Class Section:</strong> {activeStudent?.classes?.name} - {activeStudent?.sections?.name}</div>
                    </div>
                  </div>

                {/* Dynamic Linked Teachers */}
                <div className="dashboard-panel">
                  <h3 className="panel-title">Assigned Teachers</h3>
                  <div className="flex flex-column gap-3" style={{ marginTop: '1rem' }}>
                    {dashboardData?.linkedTeachers?.map((teacher: any) => (
                      <div key={teacher.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.50rem', borderBottom: '1px solid var(--portal-border-light)' }}>
                        <div>
                          <strong>{teacher.users.name}</strong>
                          <span style={{ fontSize: '0.75rem', color: 'var(--portal-text-light)', display: 'block' }}>{teacher.teacher_subjects?.[0]?.subjects?.name || 'Class Subject'}</span>
                        </div>
                        <button 
                          className="btn btn-outline" 
                          style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }} 
                          onClick={() => {
                            window.dispatchEvent(new CustomEvent('open-teacher-chat', {
                              detail: {
                                teacherUserId: teacher.users.id,
                                teacherName: teacher.users.name
                              }
                            }));
                          }}
                        >
                          Message
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Announcements */}
                <div className="dashboard-panel">
                  <h3 className="panel-title">Recent Announcements</h3>
                  <div className="flex flex-column gap-3" style={{ marginTop: '1rem' }}>
                    {dashboardData?.announcements?.slice(0, 3).map((ann: any) => (
                      <div key={ann.id} style={{ fontSize: '0.85rem' }}>
                        <strong style={{ display: 'block', color: 'var(--portal-primary)' }}>{ann.title}</strong>
                        <p style={{ color: 'var(--portal-text-secondary)', margin: '0.2rem 0' }}>{ann.content.substring(0, 80)}...</p>
                      </div>
                    ))}
                  </div>
                </div>
                </div>

                <div className="flex flex-column gap-4">
                  {/* AI Insight Card */}
                  <div className="dashboard-panel" style={{ borderLeft: '4px solid var(--portal-accent)', backgroundColor: '#faf5ff' }}>
                    <h3 className="panel-title flex align-center gap-2" style={{ color: '#4c1d95', marginBottom: '1.25rem' }}>
                      <div style={{ backgroundColor: '#d8b4fe', padding: '0.5rem', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <GraduationCap size={18} style={{ color: '#6b21a8' }} />
                      </div>
                      AI Academic Insights
                    </h3>
                    <div className="flex flex-column gap-3" style={{ fontSize: '0.88rem', color: '#475569', lineHeight: 1.6 }}>
                      {isLoadingInsights ? (
                        <>
                          <div className="skeleton-line w-full"></div>
                          <div className="skeleton-line w-3/4"></div>
                          <div className="skeleton-line w-5/6"></div>
                        </>
                      ) : aiInsights ? (
                        <>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                            <div style={{ background: '#fff', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e9d5ff' }}>
                              <strong style={{ color: '#6b21a8', display: 'block', marginBottom: '0.2rem' }}>Attendance</strong>
                              {aiInsights.attendanceSummary}
                            </div>
                            <div style={{ background: '#fff', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e9d5ff' }}>
                              <strong style={{ color: '#6b21a8', display: 'block', marginBottom: '0.2rem' }}>Academics</strong>
                              {aiInsights.academicSummary}
                            </div>
                          </div>
                          
                          <div style={{ background: '#fff', padding: '0.75rem', borderRadius: '8px', border: '1px solid #e9d5ff' }}>
                            <strong style={{ color: '#6b21a8', display: 'block', marginBottom: '0.2rem' }}>Behavior & Progress</strong>
                            {aiInsights.teacherSummary}
                          </div>

                          <div style={{ padding: '1rem', background: '#f3e8ff', borderRadius: '8px', borderLeft: '4px solid #9333ea', marginTop: '0.5rem' }}>
                            <strong style={{ color: '#7e22ce', display: 'block', marginBottom: '0.4rem', fontSize: '0.95rem' }}>AI Recommendations</strong>
                            <p style={{ margin: 0, color: '#581c87' }}>{aiInsights.recommendations}</p>
                            {aiInsights.ptmRecommendation && (
                              <div style={{ marginTop: '0.75rem', fontWeight: 600, color: '#7e22ce', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <CheckCircle2 size={16} />
                                {aiInsights.ptmRecommendation}
                              </div>
                            )}
                          </div>
                        </>
                      ) : (
                        <p style={{ fontStyle: 'italic', color: '#64748b' }}>Generating personalized term insights for {activeStudent?.name}...</p>
                      )}
                    </div>
                </div>
              </div>
              </div>
            </motion.div>
          )}

          {/* ==================== NEW AI REPORTS TABS ==================== */}
          {!isLoading && activeTab === 'Daily Timeline' && activeStudentId && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="page-header">
                <h1 className="page-title">Daily Summary Timeline</h1>
                <p className="page-subtitle">Track your child's day-to-day progress via AI-generated summaries.</p>
              </div>
              <DailyTimeline studentId={activeStudentId} />
            </motion.div>
          )}

          {!isLoading && activeTab === 'Calendar' && activeStudentId && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="page-header">
                <h1 className="page-title">Academic & School Calendar</h1>
                <p className="page-subtitle">View important events, holidays, schedules, and deadlines.</p>
              </div>
              <CalendarTab studentId={activeStudentId} />
            </motion.div>
          )}

          {!isLoading && activeTab === 'Weekly Reports' && activeStudentId && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="page-header">
                <h1 className="page-title">Weekly Progress Reports</h1>
                <p className="page-subtitle">Comprehensive week-in-review analysis and recommendations.</p>
              </div>
              <WeeklyReports studentId={activeStudentId} />
            </motion.div>
          )}

          {/* ==================== 3. ATTENDANCE ==================== */}
          {!isLoading && activeTab === 'Attendance' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              <div className="page-header">
                <h1 className="page-title">Attendance Tracker</h1>
                <p className="page-subtitle">Monitor historical attendance percentages and alerts.</p>
              </div>

              {attendanceAlerts.map((alert, idx) => (
                <div key={idx} style={{ padding: '0.75rem', background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '8px', color: '#b91c1c', fontSize: '0.85rem' }}>
                  {alert}
                </div>
              ))}

              <div className="metrics-grid metrics-grid--4up">
                <div className="metric-card">
                  <span>Attendance Rate</span>
                  <h2>{attendanceRate}%</h2>
                </div>
                <div className="metric-card">
                  <span>Total Present</span>
                  <h2>{presentDays} Days</h2>
                </div>
                <div className="metric-card">
                  <span>Late Arrivals</span>
                  <h2>{lateDays} Days</h2>
                </div>
                <div className="metric-card">
                  <span>Total Absences</span>
                  <h2>{absentDays} Days</h2>
                </div>
              </div>

              <div className="dashboard-grid">
                {/* Chart */}
                <div className="dashboard-panel">
                  <h3 className="panel-title">Monthly Chart</h3>
                  <div style={{ height: 220, marginTop: '1rem' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={monthlyAttendanceData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <RechartsTooltip />
                        <Bar dataKey="present" fill="#10b981" />
                        <Bar dataKey="absent" fill="#ef4444" />
                        <Bar dataKey="late" fill="#f59e0b" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Table */}
                <div className="dashboard-panel">
                  <h3 className="panel-title">Detailed Attendance Logs</h3>
                  <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
                    <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Status</th>
                          <th>Marked By</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attendanceLogs.map((a: any) => (
                          <tr key={a.id}>
                            <td>{new Date(a.date).toLocaleDateString()}</td>
                            <td>
                              <span className={`badge badge-${a.status === 'P' || a.status === 'Present' ? 'success' : 'danger'}`}>
                                {a.status === 'P' || a.status === 'Present' ? 'Present' : a.status === 'L' || a.status === 'Late' ? 'Late' : 'Absent'}
                              </span>
                            </td>
                            <td>{a.teacher?.user?.name || 'Class Teacher'}</td>
                          </tr>
                        ))}
                        {attendanceLogs.length === 0 && (
                          <tr>
                            <td colSpan={3} style={{ textAlign: 'center', padding: '1rem' }}>No attendance records filed yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== 4. ACADEMICS ==================== */}
          {!isLoading && activeTab === 'Academics' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              <div className="page-header">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <h1 className="page-title">Academics & Transcripts</h1>
                    <p className="page-subtitle">Check subject averages, class percentile, and grading standing.</p>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.72rem', color: 'var(--portal-text-light)' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', display: 'inline-block', animation: 'pulse 2s infinite' }}></span>
                      Live Sync
                    </div>
                    {lastRefreshed && (
                      <span style={{ fontSize: '0.7rem', color: 'var(--portal-text-light)' }}>
                        Last updated: {lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    )}
                  </div>
                </div>
                {newResultAlert && (
                  <div style={{
                    marginTop: '0.75rem',
                    padding: '0.75rem 1rem',
                    background: 'linear-gradient(135deg, #d1fae5, #a7f3d0)',
                    border: '1px solid #10b981',
                    borderRadius: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '0.85rem',
                    color: '#065f46',
                    fontWeight: 500,
                    animation: 'fadeInDown 0.4s ease'
                  }}>
                    <span>🎓</span>
                    <span>New exam result published for your child! Scroll down to view the updated scores.</span>
                    <button onClick={() => setNewResultAlert(false)} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: '#065f46', fontSize: '1rem' }}>✕</button>
                  </div>
                )}
              </div>

              <div className="metrics-grid metrics-grid--4up">
                <div className="metric-card">
                  <span>GPA Metric</span>
                  <h2>{cumulativeGpa}</h2>
                </div>
                <div className="metric-card">
                  <span>Class Rank Estimation</span>
                  <h2>{estimatedClassRank} {estimatedClassRank !== 'N/A' && <span style={{ fontSize: '1.25rem', color: 'var(--portal-text-light)' }}>/ {classSize}</span>}</h2>
                </div>
                <div className="metric-card">
                  <span>Strongest Subject</span>
                  <h2>{strongestSubject}</h2>
                </div>
                <div className="metric-card">
                  <span>Needs Attention</span>
                  <h2>{needsImprovement}</h2>
                </div>
              </div>

              <div className="dashboard-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 className="panel-title">Subject Performance Summary</h3>
                  {lastRefreshed && <span style={{ fontSize: '0.7rem', color: 'var(--portal-text-light)' }}>Refreshed at {lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                </div>
                <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
                  <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th>Average Grade</th>
                        <th>Class average</th>
                        <th>Highest score</th>
                        <th>Standing</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subjectAverages.map((s, i) => (
                        <tr key={i}>
                          <td><strong>{s.subject}</strong></td>
                          <td>{s.average}% ({s.grade})</td>
                          <td>{s.classAverage}%</td>
                          <td>{s.highestMarks}</td>
                          <td><span className="badge badge-success">Good</span></td>
                        </tr>
                      ))}
                      {subjectAverages.length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', padding: '1rem' }}>No grading data filed for child yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="dashboard-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1rem' }}>
                  <h3 className="panel-title" style={{ margin: 0 }}>Exam Results</h3>
                  {examNames.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.82rem', color: 'var(--portal-text-secondary)', fontWeight: 500 }}>Exam Type:</span>
                      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', border: '1px solid var(--portal-border-color)', borderRadius: '6px', padding: '4px 24px 4px 8px', background: 'var(--portal-bg-app)' }}>
                        <select
                          value={selectedExamName}
                          onChange={(e) => setSelectedExamName(e.target.value)}
                          style={{ appearance: 'none', background: 'transparent', border: 'none', color: 'inherit', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', outline: 'none', minWidth: '120px' }}
                        >
                          {examNames.map((name) => (
                            <option key={name} value={name} style={{ color: '#000' }}>{name}</option>
                          ))}
                        </select>
                        <ChevronDown size={12} style={{ color: 'var(--portal-text-light)', position: 'absolute', right: '8px', pointerEvents: 'none' }} />
                      </div>
                    </div>
                  )}
                </div>
                <div style={{ overflowX: 'auto' }}>
                  <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                    <thead>
                      <tr>
                        <th>Exam Name</th>
                        <th>Subject</th>
                        <th>Score</th>
                        <th>Grade</th>
                      </tr>
                    </thead>
                    <tbody>
                      {examResults.filter((er: any) => er.exam?.name === selectedExamName).map((er: any) => (
                        <tr key={er.id}>
                          <td><strong>{er.exam?.name}</strong></td>
                          <td>{er.exam?.subject?.name}</td>
                          <td>{er.marks} / {er.exam?.maxMarks || 100}</td>
                          <td><span className="badge badge-success">{er.grade || 'A'}</span></td>
                        </tr>
                      ))}
                      {examResults.filter((er: any) => er.exam?.name === selectedExamName).length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: '1rem' }}>No exam results published for the selected exam type.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== 5. ASSIGNMENTS ==================== */}
          {!isLoading && activeTab === 'Assignments' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              <div className="page-header">
                <h1 className="page-title">Class Assignments</h1>
                <p className="page-subtitle">Track submission statuses and feedback.</p>
              </div>

              <div className="dashboard-panel">
                <h3 className="panel-title">Assignments List</h3>
                <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
                  <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                    <thead>
                      <tr>
                        <th>Assignment</th>
                        <th>Subject</th>
                        <th>Due Date</th>
                        <th>Maximum Marks</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {childAssignments.map((a: any) => {
                        const scoreRecord = marks.find((m: any) => m.assignmentId === a.id);
                        const isOverdue = new Date(a.dueDate) < new Date() && !scoreRecord;

                        return (
                          <tr key={a.id}>
                            <td>
                              <strong>{a.title}</strong>
                              {a.attachmentUrl && (
                                <div style={{ marginTop: '4px' }}>
                                  <a href={a.attachmentUrl?.startsWith('http') ? a.attachmentUrl : `${api.defaults.baseURL || ''}${a.attachmentUrl}`} target="_blank" rel="noreferrer" style={{ fontSize: '0.75rem', textDecoration: 'underline', color: 'var(--portal-primary)' }}>
                                    View Attachment
                                  </a>
                                </div>
                              )}
                            </td>
                            <td>{a.subject?.name}</td>
                            <td>
                              <span style={{ color: isOverdue ? 'var(--portal-danger)' : 'inherit', fontWeight: isOverdue ? 600 : 400 }}>
                                {new Date(a.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                              </span>
                            </td>
                            <td>{a.maxMarks}</td>
                            <td>
                              {scoreRecord ? (
                                <span className="badge badge-success">Submitted ({scoreRecord.score} Marks)</span>
                              ) : isOverdue ? (
                                <span className="badge badge-danger">Overdue</span>
                              ) : completedAssignments.includes(a.id) ? (
                                <span className="badge badge-success">Marked Complete</span>
                              ) : (
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                  <span className="badge badge-warning">Pending</span>
                                  <button type="button" className="btn btn-outline" style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem' }} onClick={() => setCompletedAssignments(prev => [...prev, a.id])}>
                                    Mark Complete
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      {childAssignments.length === 0 && (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', padding: '1rem' }}>No assignments assigned to this child's class.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== 6. EXAMINATIONS ==================== */}
          {!isLoading && activeTab === 'Examinations' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              <div className="page-header">
                <h1 className="page-title">Examinations Panel</h1>
                <p className="page-subtitle">View schedules and syllabus PDFs.</p>
              </div>

              <div className="dashboard-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 className="panel-title" style={{ margin: 0 }}>Upcoming Exams</h3>
                  {Array.from(new Set(upcomingExams.map((e: any) => e.name).filter(Boolean))).length > 0 && (
                    <select
                      className="form-control"
                      style={{ width: 'auto', padding: '0.4rem 2rem 0.4rem 0.8rem' }}
                      value={selectedUpcomingExamName}
                      onChange={(e) => setSelectedUpcomingExamName(e.target.value)}
                    >
                      {Array.from(new Set(upcomingExams.map((e: any) => e.name).filter(Boolean))).map((name: any) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  )}
                </div>
                
                <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
                  <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th>Exam Date</th>
                        <th>Syllabus</th>
                      </tr>
                    </thead>
                    <tbody>
                      {upcomingExams.filter((e: any) => e.name === selectedUpcomingExamName).map((e: any) => (
                        <tr key={e.id}>
                          <td><strong>{e.subject?.name}</strong></td>
                          <td>{new Date(e.examDate).toLocaleDateString()}</td>
                          <td>
                            {e.syllabusText ? (
                               <div style={{ whiteSpace: 'pre-wrap', maxHeight: '100px', overflowY: 'auto', padding: '0.5rem', background: 'var(--portal-bg-app)', borderRadius: '4px', border: '1px solid var(--portal-border-color)' }}>
                                 {e.syllabusText}
                               </div>
                            ) : e.syllabusUrl ? (
                              <a href={e.syllabusUrl?.startsWith('http') ? e.syllabusUrl : `${api.defaults.baseURL || ''}${e.syllabusUrl}`} target="_blank" rel="noreferrer" style={{ color: 'var(--portal-accent)', textDecoration: 'underline' }}>Download PDF</a>
                            ) : (
                              <span style={{ color: 'var(--portal-text-light)' }}>Not uploaded yet</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {upcomingExams.length === 0 && (
                        <tr>
                          <td colSpan={3} style={{ textAlign: 'center', padding: '1rem' }}>No exams scheduled.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== 7. TEACHER REMARKS ==================== */}
          {!isLoading && activeTab === 'Teacher Remarks' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              <div className="page-header">
                <h1 className="page-title">Teacher Remarks</h1>
                <p className="page-subtitle">Real-time behavioral feedback from teachers.</p>
              </div>

              <div className="dashboard-panel">
                <h3 className="panel-title">Logged Remarks</h3>
                <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
                  <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Teacher</th>
                        <th>Remark</th>
                        <th>Priority</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeStudent?.teacher_remarks?.map((rem: any) => (
                        <tr key={rem.id}>
                          <td>{new Date(rem.createdAt).toLocaleDateString()}</td>
                          <td><strong>{rem.teacher?.user?.name}</strong></td>
                          <td>"{rem.remark}"</td>
                          <td>
                            <span className={`badge badge-${rem.priority === 'URGENT' ? 'danger' : rem.priority === 'IMPORTANT' ? 'warning' : 'info'}`}>
                              {rem.priority}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {(!activeStudent?.teacher_remarks || activeStudent.teacher_remarks.length === 0) && (
                        <tr>
                          <td colSpan={4} style={{ textAlign: 'center', padding: '1rem' }}>No behavioral remarks logged.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== 8. FEES ==================== */}
          {!isLoading && activeTab === 'Fees' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              {(() => {
                let breakdown: Array<{ name: string; amount: number; paid: number }> = [];
                if (activeStudentFee) {
                  if (activeStudentFee.breakdown) {
                    try {
                      breakdown = JSON.parse(activeStudentFee.breakdown);
                    } catch (e) {
                      console.error(e);
                    }
                  }
                  if (breakdown.length === 0) {
                    breakdown = [
                      { name: "Registration Fee", amount: 0, paid: 0 },
                      { name: "Admission Fee", amount: 0, paid: 0 },
                      { name: "Security Deposit", amount: 0, paid: 0 },
                      { name: "Tuition Fee", amount: 0, paid: 0 },
                      { name: "Annual Development Fee", amount: 0, paid: 0 },
                      { name: "Computer & Smart Class Fee", amount: 0, paid: 0 },
                      { name: "Library Fee", amount: 0, paid: 0 },
                      { name: "Laboratory Fee", amount: 0, paid: 0 },
                      { name: "Sports & Physical Education", amount: 0, paid: 0 },
                      { name: "Art & Cultural Activities", amount: 0, paid: 0 },
                      { name: "Examination Fee", amount: 0, paid: 0 },
                      { name: "Student Diary & ID Card", amount: 0, paid: 0 },
                      { name: "Medical & Health Check-up", amount: 0, paid: 0 },
                      { name: "Transportation Fee", amount: 0, paid: 0 }
                    ];
                  }
                  
                  if (!breakdown.some((b: any) => /transport/i.test(b.name))) {
                    breakdown.push({ name: "Transportation Fee", amount: 0, paid: 0 });
                  }
                }

                const selectedSum = breakdown.reduce((acc, curr) => {
                  if (selectedPayItems.includes(curr.name)) {
                    return acc + (Number(curr.amount || 0) - Number(curr.paid || 0));
                  }
                  return acc;
                }, 0);

                return (
                  <>
                    <div className="page-header flex justify-between align-center">
                      <div>
                        <h1 className="page-title">Tuition & School Fees</h1>
                        <p className="page-subtitle">Pay fees online via Stripe and view receipt parameters.</p>
                      </div>
                      {!isPaid && (
                        <button 
                          className="btn btn-primary" 
                          disabled={selectedPayItems.length === 0} 
                          onClick={() => {
                            setPaymentAmount(String(selectedSum));
                            setShowPaymentModal(true);
                          }}
                        >
                          Pay Selected Fees (₹{selectedSum.toLocaleString()})
                        </button>
                      )}
                    </div>

                    <div className="metrics-grid metrics-grid--3up">
                      <div className="metric-card">
                        <span>Total Tuition Fee</span>
                        <h2>₹{totalFee.toLocaleString()}</h2>
                      </div>
                      <div className="metric-card">
                        <span>Paid Amount</span>
                        <h2>₹{paidFee.toLocaleString()}</h2>
                      </div>
                      <div className="metric-card">
                        <span>Pending Amount</span>
                        <h2 style={{ color: isPaid ? 'var(--portal-success)' : 'var(--portal-danger)' }}>₹{pendingFee.toLocaleString()}</h2>
                      </div>
                    </div>

                    <div className="dashboard-panel">
                      <h3 className="panel-title">Select Components to Pay</h3>
                      <p style={{ fontSize: '0.8rem', color: 'var(--portal-text-light)', margin: '0.25rem 0 1rem' }}>
                        Check individual boxes below to make a payment for those specific components.
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1rem' }}>
                        {breakdown.map((component) => {
                          const pending = component.amount - component.paid;
                          const isComponentPaid = pending <= 0;

                          return (
                            <div key={component.name} style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 1fr) 100px 100px 100px 140px', gap: '1rem', alignItems: 'center', padding: '0.75rem 1rem', border: '1px solid var(--portal-border-color)', borderRadius: 'var(--radius-md)', backgroundColor: isComponentPaid ? 'var(--portal-success-bg)' : 'var(--portal-bg-secondary)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                {!isComponentPaid ? (
                                  <input
                                    type="checkbox"
                                    checked={selectedPayItems.includes(component.name)}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedPayItems([...selectedPayItems, component.name]);
                                      } else {
                                        setSelectedPayItems(selectedPayItems.filter(i => i !== component.name));
                                      }
                                    }}
                                    style={{ width: '1.1rem', height: '1.1rem', cursor: 'pointer' }}
                                  />
                                ) : (
                                  <span style={{ color: 'var(--portal-success-text)', fontWeight: 'bold' }}>✓</span>
                                )}
                                <span style={{ fontWeight: 600, fontSize: '0.9rem', color: isComponentPaid ? 'var(--portal-success-text)' : 'inherit' }}>
                                  {component.name}
                                </span>
                              </div>
                              
                              <div>
                                <span style={{ color: 'var(--portal-text-light)', display: 'block', fontSize: '0.7rem', textTransform: 'uppercase' }}>Total</span>
                                <strong style={{ fontSize: '0.85rem' }}>₹{component.amount.toLocaleString()}</strong>
                              </div>
                              <div>
                                <span style={{ color: 'var(--portal-text-light)', display: 'block', fontSize: '0.7rem', textTransform: 'uppercase' }}>Paid</span>
                                <span style={{ color: 'var(--portal-success-text)', fontWeight: 600, fontSize: '0.85rem' }}>₹{component.paid.toLocaleString()}</span>
                              </div>
                              <div>
                                <span style={{ color: 'var(--portal-text-light)', display: 'block', fontSize: '0.7rem', textTransform: 'uppercase' }}>Pending</span>
                                <span style={{ color: isComponentPaid ? 'var(--portal-success-text)' : 'var(--portal-danger)', fontWeight: 600, fontSize: '0.85rem' }}>
                                  ₹{pending.toLocaleString()}
                                </span>
                              </div>
                              
                              <div style={{ justifySelf: 'end' }}>
                                {(() => {
                                  const matchedDeadline = feeDeadlines.find((d: any) => d.feeComponent === component.name);
                                  if (matchedDeadline && !isComponentPaid) {
                                    const dateObj = new Date(matchedDeadline.deadlineDate);
                                    const isApproaching = (dateObj.getTime() - new Date().getTime()) < 7 * 24 * 60 * 60 * 1000;
                                    const isPast = dateObj.getTime() < new Date().getTime();
                                    
                                    return (
                                      <div style={{ padding: '0.25rem 0.5rem', backgroundColor: isPast ? '#fee2e2' : isApproaching ? '#fef3c7' : '#f3f4f6', borderRadius: '4px', border: `1px solid ${isPast ? '#fca5a5' : isApproaching ? '#fcd34d' : '#e5e7eb'}`, textAlign: 'center' }}>
                                        <span style={{ fontSize: '0.65rem', fontWeight: 600, color: isPast ? '#b91c1c' : isApproaching ? '#b45309' : 'var(--portal-text-light)', display: 'block' }}>
                                          {isPast ? '⚠️ OVERDUE' : isApproaching ? '⚠️ APPROACHING' : 'DEADLINE'}
                                        </span>
                                        <span style={{ fontSize: '0.75rem', fontWeight: 600, color: isPast ? '#b91c1c' : 'var(--portal-text-primary)' }}>
                                          {dateObj.toLocaleDateString()}
                                        </span>
                                      </div>
                                    );
                                  } else if (isComponentPaid) {
                                      return (
                                        <div style={{ padding: '0.25rem 0.5rem', backgroundColor: 'var(--portal-success-bg)', borderRadius: '4px', border: '1px solid var(--portal-success)', textAlign: 'center' }}>
                                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--portal-success-text)' }}>PAID</span>
                                        </div>
                                      );
                                  }
                                  return null;
                                })()}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                );
              })()}

              <div className="dashboard-panel">
                <h3 className="panel-title">Receipts & Payment History</h3>
                <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
                  <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Receipt No</th>
                        <th>Paid Items</th>
                        <th>Amount</th>
                        <th>Method</th>
                        <th>Receipt</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paymentsHistory.map((pay: any) => (
                        <tr key={pay.id}>
                          <td>{new Date(pay.paymentDate).toLocaleDateString()}</td>
                          <td><strong>{pay.receiptNumber}</strong></td>
                          <td><span style={{ fontSize: '0.8rem', color: 'var(--portal-text-secondary)' }}>{pay.paidItems || 'Tuition Fee'}</span></td>
                          <td>₹{pay.amount.toLocaleString()}</td>
                          <td>{pay.paymentMode}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}
                              onClick={() => {
                                const url = `${api.defaults.baseURL || ''}/api/parent/receipts/${pay.id}`;
                                window.open(url, '_blank');
                              }}
                            >
                              Download Receipt
                            </button>
                          </td>
                        </tr>
                      ))}
                      {paymentsHistory.length === 0 && (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: '1rem' }}>No payments logged yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== 9. NOTIFICATIONS ==================== */}
          {!isLoading && activeTab === 'Notifications' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              <div className="page-header">
                <h1 className="page-title">Notifications Feed</h1>
                <p className="page-subtitle">Central hub for circulars, exam alerts, and administrative digests.</p>
              </div>

              <div className="animate-fade-in dashboard-panel">
                {(() => {
                  const allNotifications = dashboardData?.notifications || [];
                  const unread = allNotifications.filter((not: any) => !not.isRead);
                  return (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                        <h3 className="panel-title" style={{ margin: 0 }}>Notification History</h3>
                        {unread.length > 0 && (
                          <button 
                            type="button" 
                            className="btn btn-outline" 
                            style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
                            onClick={async () => {
                              try {
                                setDashboardData((prev: any) => ({
                                  ...prev,
                                  notifications: prev.notifications?.map((n: any) => ({ ...n, isRead: true }))
                                }));
                                setUnreadCount(0);
                                await api.put('/api/parent/notifications/read/all');
                              } catch (err) {
                                console.error(err);
                              }
                            }}
                          >
                            Mark All as Read
                          </button>
                        )}
                      </div>
                      <div className="flex flex-column gap-3">
                        {allNotifications.map((not: any) => (
                          <div key={not.id} style={{ display: 'flex', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', padding: '1rem', border: '1px solid var(--portal-border-color)', borderRadius: '12px', background: not.isRead ? 'var(--portal-bg-card)' : 'rgba(59,130,246,0.04)' }}>
                            <div style={{ display: 'flex', gap: '0.75rem', flex: 1 }}>
                              {!not.isRead && <div style={{ width: 8, height: 8, background: '#3b82f6', borderRadius: '50%', marginTop: '5px', flexShrink: 0 }} />}
                              <div>
                                <strong>{not.title}</strong>
                                <p style={{ fontSize: '0.8rem', color: 'var(--portal-text-secondary)', marginTop: '0.25rem' }}>{not.message}</p>
                                <span style={{ fontSize: '0.7rem', color: 'var(--portal-text-light)', display: 'block', marginTop: '0.4rem' }}>{new Date(not.createdAt).toLocaleString()}</span>
                              </div>
                            </div>
                            {!not.isRead && (
                              <button 
                                type="button" 
                                className="btn btn-outline" 
                                style={{ padding: '0.35rem 0.65rem', fontSize: '0.72rem', flexShrink: 0 }}
                                onClick={async () => {
                                  try {
                                    setDashboardData((prev: any) => ({
                                      ...prev,
                                      notifications: prev.notifications?.map((n: any) => n.id === not.id ? { ...n, isRead: true } : n)
                                    }));
                                    setUnreadCount(prev => Math.max(0, prev - 1));
                                    await api.put(`/api/parent/notifications/${not.id}/read`);
                                  } catch (err) {
                                    console.error(err);
                                  }
                                }}
                              >
                                Mark as Read
                              </button>
                            )}
                          </div>
                        ))}
                        {allNotifications.length === 0 && (
                          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>No notifications found.</div>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            </motion.div>
          )}

          {/* ==================== 10. PTM ==================== */}
          {!isLoading && activeTab === 'PTM' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              <div className="page-header">
                <h1 className="page-title">Parent-Teacher Meetings</h1>
                <p className="page-subtitle">Manage, request, and verify status of PTM schedules.</p>
              </div>

              <div className="dashboard-grid">
                {/* Book meeting */}
                <div className="dashboard-panel">
                  <h3 className="panel-title">Request PTM</h3>
                  <form onSubmit={handlePtmRequest} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.25rem' }}>
                    <div className="form-group">
                      <label>Choose Teacher</label>
                      <select className="form-input" value={ptmTeacherId} onChange={e => setPtmTeacherId(e.target.value)} required>
                        <option value="">-- Select Teacher --</option>
                        {dashboardData?.linkedTeachers?.map((t: any) => (
                          <option key={t.id} value={t.id}>{t.users.name} ({t.teacher_subjects?.[0]?.subjects?.name})</option>
                        ))}
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Preferred Date & Time</label>
                      <input type="datetime-local" className="form-input" value={ptmDate} onChange={e => setPtmDate(e.target.value)} required />
                    </div>

                    <div className="form-group">
                      <label>Reason for Meeting</label>
                      <textarea className="form-input" value={ptmReason} onChange={e => setPtmReason(e.target.value)} placeholder="Topic of discussion..." rows={3} required />
                    </div>

                    <button type="submit" className="btn btn-primary">Submit Booking Invitation</button>
                  </form>
                </div>

                {/* Scheduled list */}
                <div className="dashboard-panel">
                  <h3 className="panel-title">PTM History & Upcoming</h3>
                  <div className="flex flex-column gap-3" style={{ marginTop: '1.25rem' }}>
                    {dashboardData?.ptmBookings?.map((ptm: any) => (
                      <div key={ptm.id} style={{ padding: '0.85rem', border: '1px solid var(--portal-border-color)', borderRadius: '8px', background: 'var(--portal-bg-card)', marginBottom: '0.5rem' }}>
                        <div className="flex justify-between align-center">
                          <strong>{ptm.teachers?.user?.name || 'Teacher'}</strong>
                          <span className={`badge ${
                            ptm.status === 'CONFIRMED' || ptm.status === 'APPROVED' || ptm.status === 'Accepted'
                              ? 'badge-success'
                              : ptm.status === 'CANCELLED' || ptm.status === 'Declined'
                              ? 'badge-danger'
                              : ptm.status === 'COMPLETED'
                              ? 'badge-info'
                              : 'badge-warning'
                          }`}>
                            {ptm.status === 'CONFIRMED' ? 'Confirmed' : ptm.status === 'CANCELLED' ? 'Cancelled' : ptm.status === 'COMPLETED' ? 'Completed' : ptm.status}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--portal-text-secondary)', marginTop: '0.40rem' }}>
                          <div>Date: {new Date(ptm.bookingTime).toLocaleString()}</div>
                          <div>Notes: {ptm.notes || 'Academic review'}</div>
                        </div>

                        {ptm.status === 'PENDING' && (
                          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
                            <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.25rem', fontSize: '0.75rem', borderColor: 'var(--portal-success)', color: 'var(--portal-success)' }} onClick={() => handleUpdateParentPtmStatus(ptm.id, 'CONFIRMED')}>Accept</button>
                            <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.25rem', fontSize: '0.75rem', borderColor: 'var(--portal-danger)', color: 'var(--portal-danger)' }} onClick={() => handleUpdateParentPtmStatus(ptm.id, 'CANCELLED')}>Decline</button>
                          </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.75rem', borderTop: '1px dashed var(--portal-border-color)', paddingTop: '0.5rem' }}>
                          <button 
                            type="button" 
                            style={{ fontSize: '0.72rem', color: 'var(--portal-danger)', display: 'flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }} 
                            onClick={() => handleDeleteParentPtm(ptm.id)}
                          >
                            <Trash2 size={12} />
                            <span>Cancel / Delete Meeting</span>
                          </button>
                        </div>
                      </div>
                    ))}
                    {(!dashboardData?.ptmBookings || dashboardData.ptmBookings.length === 0) && (
                      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>No meetings scheduled.</div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== 11. COMPLAINTS ==================== */}
          {!isLoading && activeTab === 'Complaints' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              <div className="page-header">
                <h1 className="page-title">Grievance & Complaints Redressal</h1>
                <p className="page-subtitle">Submit complaints to administration or track replies dynamically.</p>
              </div>

              <div className="dashboard-grid" style={{ gridTemplateColumns: '1.2fr 2fr' }}>
                {/* Raise Complaint Form */}
                <div className="dashboard-panel">
                  <h3 className="panel-title">Raise Grievance Complaint</h3>
                  <form onSubmit={handleRaiseComplaint} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.25rem' }}>
                    <div className="form-group">
                      <label>Complaint Type</label>
                      <select className="form-input" value={complaintType} onChange={e => setComplaintType(e.target.value)} required>
                        <option value="TEACHER">Teacher Complaint</option>
                        <option value="ADMINISTRATION">Administration Complaint</option>
                      </select>
                    </div>

                    {complaintType === 'TEACHER' && (
                      <div className="form-group">
                        <label>Select Teacher</label>
                        <select className="form-input" value={complaintTeacherId} onChange={e => setComplaintTeacherId(e.target.value)} required>
                          <option value="">-- Choose Teacher --</option>
                          {dashboardData?.linkedTeachers?.map((t: any) => (
                            <option key={t.id} value={t.id}>{t.users.name}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="form-group">
                      <label>Subject</label>
                      <input type="text" className="form-input" placeholder="Grievance subject..." value={complaintSubject} onChange={e => setComplaintSubject(e.target.value)} required />
                    </div>

                    <div className="form-group">
                      <label>Priority</label>
                      <select className="form-input" value={complaintPriority} onChange={e => setComplaintPriority(e.target.value)}>
                        <option value="LOW">Low Priority</option>
                        <option value="MEDIUM">Medium Priority</option>
                        <option value="HIGH">High Priority</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label>Description Details</label>
                      <textarea className="form-input" placeholder="Explain details..." rows={4} value={complaintDescription} onChange={e => setComplaintDescription(e.target.value)} required />
                    </div>

                    <button type="submit" className="btn btn-danger">File Grievance Ticket</button>
                  </form>
                </div>

                {/* Complaint Tracking and Live Thread */}
                <div className="flex flex-column gap-4">
                  <div className="dashboard-panel">
                    <h3 className="panel-title">Active Complaint Tickets</h3>
                    <div style={{ overflowX: 'auto', marginTop: '1rem' }}>
                      <table className="custom-table" style={{ fontSize: '0.85rem' }}>
                        <thead>
                          <tr>
                            <th>Ticket ID</th>
                            <th>Subject</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dashboardData?.complaints?.map((c: any) => (
                            <tr key={c.id} style={{ background: selectedComplaintId === c.id ? 'var(--portal-primary-light)' : 'transparent' }}>
                              <td>{c.id.substring(0, 8).toUpperCase()}</td>
                              <td>{c.subject}</td>
                              <td>
                                <span className={`badge badge-${c.status === 'OPEN' ? 'warning' : c.status === 'RESOLVED' ? 'success' : 'info'}`}>
                                  {c.status}
                                </span>
                              </td>
                              <td>
                                <button className="btn btn-outline" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }} onClick={() => setSelectedComplaintId(c.id)}>
                                  Conversation
                                </button>
                              </td>
                            </tr>
                          ))}
                          {(!dashboardData?.complaints || dashboardData.complaints.length === 0) && (
                            <tr>
                              <td colSpan={4} style={{ textAlign: 'center', padding: '1rem' }}>No complaints filed yet.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Conversation Threads Modal */}
                  {selectedComplaint && (
                    <div className="portal-modal-backdrop" style={{ zIndex: 100 }} onClick={() => setSelectedComplaintId(null)}>
                      <div className="portal-modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px', width: '90%', padding: '2rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--portal-border-color)', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                          <h3 className="panel-title" style={{ margin: 0 }}>Grievance Conversation: {selectedComplaint.subject}</h3>
                          <button className="btn btn-outline" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }} onClick={() => setSelectedComplaintId(null)}>✕</button>
                        </div>
                        <div className="flex flex-column gap-2" style={{ maxHeight: '250px', overflowY: 'auto', border: '1px solid var(--portal-border-color)', padding: '0.750rem', borderRadius: '8px', background: 'var(--portal-bg-app)' }}>
                          <div style={{ fontSize: '0.8rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--portal-border-light)' }}>
                            <strong>Parent:</strong> {selectedComplaint.description}
                          </div>
                          {selectedComplaint.replies?.map((rep: any) => (
                            <div key={rep.id} style={{ fontSize: '0.8rem', padding: '0.25rem 0' }}>
                              <strong>{rep.user.name} ({rep.user.role}):</strong> {rep.message}
                            </div>
                          ))}
                        </div>

                        <form onSubmit={handleSendComplaintReply} className="flex gap-2" style={{ marginTop: '1rem' }}>
                          <input type="text" className="form-input" style={{ flexGrow: 1 }} placeholder="Post response reply..." value={complaintReplyText} onChange={e => setComplaintReplyText(e.target.value)} required />
                          <button type="submit" className="btn btn-primary" style={{ padding: '0.5rem 1rem' }} disabled={isSubmittingReply}><Send size={14} /></button>
                        </form>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* ==================== 12. SETTINGS ==================== */}
          {!isLoading && activeTab === 'Settings' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-column gap-5">
              <div className="page-header">
                <h1 className="page-title">Account & Portal Settings</h1>
                <p className="page-subtitle">Manage student info, parent profile, and security credentials.</p>
              </div>

              {/* Sub tabs navigation */}
              <div style={{ display: 'flex', gap: '0.75rem', borderBottom: '1px solid var(--portal-border-color)', paddingBottom: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn ${settingsSubTab === 'studentinfo' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setSettingsSubTab('studentinfo')}
                  style={{ fontSize: '0.85rem' }}
                >
                  Student Info
                </button>
                <button
                  type="button"
                  className={`btn ${settingsSubTab === 'profile' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setSettingsSubTab('profile')}
                  style={{ fontSize: '0.85rem' }}
                >
                  Parent Profile
                </button>
                <button
                  type="button"
                  className={`btn ${settingsSubTab === 'security' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setSettingsSubTab('security')}
                  style={{ fontSize: '0.85rem' }}
                >
                  Privacy & Security
                </button>
              </div>

              {/* Student Info sub-tab */}
              {settingsSubTab === 'studentinfo' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', maxWidth: '700px' }}>
                  {/* Student card */}
                  <div className="dashboard-panel" style={{ background: 'linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)', border: '1.5px solid #bfdbfe' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
                      <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'linear-gradient(135deg, #3b82f6, #1d4ed8)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 700, fontSize: '1.25rem', flexShrink: 0 }}>
                        {activeStudent?.name?.substring(0, 2).toUpperCase() || 'ST'}
                      </div>
                      <div>
                        <h3 style={{ fontWeight: 700, fontSize: '1.1rem', margin: 0 }}>{activeStudent?.name || '—'}</h3>
                        <p style={{ color: 'var(--portal-text-secondary)', fontSize: '0.85rem', margin: '0.2rem 0 0' }}>
                          {activeStudent?.classes?.name} — {activeStudent?.sections?.name}
                        </p>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem', fontSize: '0.875rem' }}>
                      {[
                        { label: 'Admission No.', value: activeStudent?.admissionNumber },
                        { label: 'Roll Number', value: activeStudent?.rollNumber },
                        { label: 'Date of Birth', value: activeStudent?.dob ? new Date(activeStudent.dob).toLocaleDateString('en-IN') : '—' },
                        { label: 'Blood Group', value: activeStudent?.bloodGroup },
                        { label: 'Gender', value: activeStudent?.gender },
                        { label: 'Address', value: activeStudent?.address },
                      ].map(({ label, value }) => (
                        <div key={label} style={{ borderBottom: '1px solid #dbeafe', paddingBottom: '0.5rem' }}>
                          <span style={{ color: 'var(--portal-text-secondary)', display: 'block', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.2rem' }}>{label}</span>
                          <strong style={{ color: 'var(--portal-text-primary)' }}>{value || '—'}</strong>
                        </div>
                      ))}
                    </div>
                    <p style={{ fontSize: '0.78rem', color: 'var(--portal-text-secondary)', marginTop: '1rem', fontStyle: 'italic' }}>
                      To update student information, please contact the school administration.
                    </p>
                  </div>
                </div>
              )}

              {/* Parent Profile sub-tab */}
              {settingsSubTab === 'profile' && (
                <div className="dashboard-panel" style={{ maxWidth: '600px' }}>
                  <h3 className="panel-title">Edit Parent Profile</h3>
                  <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.25rem' }}>
                    <div className="form-group">
                      <label>Parent Full Name</label>
                      <input type="text" className="form-input" value={profileName} onChange={e => setProfileName(e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label>Registered Email Address</label>
                      <input type="email" className="form-input" value={profileEmail} onChange={e => setProfileEmail(e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label>Mobile Number <span style={{ fontSize: '0.78rem', color: 'var(--portal-text-secondary)' }}>(exactly 10 digits)</span></label>
                      <input type="text" className="form-input" value={profilePhone} maxLength={10} onChange={e => setProfilePhone(e.target.value.replace(/\D/g, '').slice(0, 10))} required />
                    </div>
                    <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>Save Profile</button>
                  </form>
                </div>
              )}

              {/* Security sub-tab */}
              {settingsSubTab === 'security' && (
                <div className="dashboard-panel" style={{ maxWidth: '600px' }}>
                  <h3 className="panel-title">Update Security Password</h3>
                  <form onSubmit={handleSavePassword} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1.25rem' }}>
                    <div className="form-group">
                      <label>Current Password</label>
                      <input type="password" className="form-input" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label>New Security Password</label>
                      <input type="password" className="form-input" value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
                    </div>
                    <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>Update Password</button>
                  </form>
                </div>
              )}

            </motion.div>
          )}



      {/* ==================== MOCK STRIPE PAYMENT CHECKOUT MODAL ==================== */}
      {showPaymentModal && (
        <div className="portal-modal-backdrop" onClick={() => setShowPaymentModal(false)}>
          <div className="portal-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between align-center" style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Secure Credit Card Payment</h3>
              <button type="button" className="btn btn-outline" style={{ padding: '0.25rem', borderRadius: '50%' }} onClick={() => setShowPaymentModal(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handlePayFee} className="flex flex-column gap-3">
              <div style={{ fontSize: '0.85rem', color: 'var(--portal-text-secondary)', padding: '0.5rem', backgroundColor: 'var(--portal-bg-secondary)', borderRadius: '6px' }}>
                Paying for: <strong>{selectedPayItems.join(', ')}</strong>
              </div>

              <div className="form-group">
                <label>Amount to Pay (INR)</label>
                <input type="text" className="form-input" value={Number(paymentAmount).toLocaleString()} disabled style={{ backgroundColor: 'var(--portal-bg-secondary)', fontWeight: 600 }} />
              </div>

              <div className="form-group">
                <label>Card Number</label>
                <input type="text" className="form-input" defaultValue="4111 1111 1111 4242" disabled />
              </div>

              <button type="submit" className="btn btn-primary w-full" disabled={paymentLoading}>
                {paymentLoading ? 'Processing Stripe Transaction...' : `Confirm Card Payment`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* direct chat floating widget */}
      <FloatingChat userRole="PARENT" addLog={addLog} studentId={activeStudentId} />
    </DashboardShell>
  );
}
