import React, { useState, useEffect } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { api } from '@/services/api';
import * as XLSX from 'xlsx';
import type { PtmNotification } from '../App';
import DashboardShell from '../components/layout/DashboardShell';
import {
  LayoutDashboard,
  CalendarCheck2,
  GraduationCap,
  BookCheck,
  ClipboardList,
  Users,
  Bell,
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Download,
  Search,
  Sparkles,
  MessageSquare,
  FileText,
  Edit2,
  Trash2,
  Send
} from 'lucide-react';
import FloatingChat from '../components/FloatingChat';

interface TeacherPortalProps {
  user: any;
  onLogout: () => void;
  students: any[];
  addLog: (text: string) => void;
  ptmNotifications: PtmNotification[];
  addPtmNotification: (notif: Omit<PtmNotification, 'id' | 'createdAt' | 'read'>) => string;
  updatePtmNotification: (id: string, changes: Partial<PtmNotification>) => void;
  markPtmRead: (id: string) => void;
}

interface ParsedRow {
  rollOrAdm: string;
  name: string;
  value: string;
}

const parseSpreadsheet = (file: File, expectedType: 'attendance' | 'marks'): Promise<ParsedRow[]> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<any[]>(worksheet, { header: 1 });
        if (rows.length === 0) {
          resolve([]);
          return;
        }

        // Find header row or default to 0
        let headerRowIndex = -1;
        let rollIndex = 0;
        let nameIndex = 1;
        let valueIndex = 2; // status or marks

        // Search first 5 rows for a header
        for (let i = 0; i < Math.min(rows.length, 5); i++) {
          const row = rows[i];
          if (!row || !Array.isArray(row)) continue;
          
          let foundRoll = -1;
          let foundName = -1;
          let foundValue = -1;

          row.forEach((cell, idx) => {
            if (cell === null || cell === undefined) return;
            const str = String(cell).toLowerCase().trim();
            // Roll no / admission no
            if (str.includes('roll') || str.includes('adm') || str.includes('admission') || str === 'no' || str === 'id' || str === 'roll no' || str === 'roll number') {
              foundRoll = idx;
            } else if (str.includes('name') || str.includes('student')) {
              foundName = idx;
            } else if (expectedType === 'attendance' && (str.includes('status') || str.includes('attendance') || str === 'p/a/l' || str === 'marked' || str === 'mark')) {
              foundValue = idx;
            } else if (expectedType === 'marks' && (str.includes('marks') || str.includes('score') || str.includes('grade') || str.includes('marks obtained') || str === 'marks/100')) {
              foundValue = idx;
            }
          });

          if (foundRoll !== -1 && foundValue !== -1) {
            headerRowIndex = i;
            rollIndex = foundRoll;
            if (foundName !== -1) nameIndex = foundName;
            valueIndex = foundValue;
            break;
          }
        }

        // If no header row was matched, default indices
        if (headerRowIndex === -1) {
          headerRowIndex = 0; // assume first row is data
          const firstRow = rows[0];
          if (firstRow && firstRow.length === 2) {
            rollIndex = 0;
            valueIndex = 1;
            nameIndex = -1;
          } else {
            rollIndex = 0;
            nameIndex = 1;
            valueIndex = 2;
          }
        }

        const parsedData: ParsedRow[] = [];
        // Parse rows starting after headerRowIndex
        for (let i = headerRowIndex; i < rows.length; i++) {
          // If we matched a header row, we skip it
          if (i === headerRowIndex && headerRowIndex !== 0) continue;
          
          // If headerRowIndex was assumed to be 0 but the row looks like header text, skip it
          if (i === 0 && headerRowIndex === 0) {
            const firstCell = String(rows[0]?.[rollIndex] || '').toLowerCase().trim();
            if (firstCell.includes('roll') || firstCell.includes('adm') || firstCell.includes('name')) {
              continue;
            }
          }

          const row = rows[i];
          if (!row || !Array.isArray(row) || row.length === 0) continue;

          const rollCell = row[rollIndex];
          if (rollCell === undefined || rollCell === null || String(rollCell).trim() === '') continue;

          const rollOrAdm = String(rollCell).trim();
          const name = nameIndex !== -1 && nameIndex < row.length ? String(row[nameIndex] || '').trim() : '';
          let valueVal = valueIndex < row.length ? String(row[valueIndex] || '').trim() : '';

          if (expectedType === 'attendance') {
            let statusMapped = valueVal.toUpperCase().trim();
            if (statusMapped.startsWith('P') || statusMapped.includes('PRESENT')) statusMapped = 'P';
            else if (statusMapped.startsWith('A') || statusMapped.includes('ABSENT')) statusMapped = 'A';
            else if (statusMapped.startsWith('L') || statusMapped.includes('LATE')) statusMapped = 'L';
            else statusMapped = 'P'; // Default fallback
            valueVal = statusMapped;
          }

          parsedData.push({
            rollOrAdm,
            name,
            value: valueVal
          });
        }

        resolve(parsedData);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsArrayBuffer(file);
  });
};

export default function TeacherPortal({
  user,
  onLogout,
  students: initialStudents,
  addLog,
  ptmNotifications,
  addPtmNotification,
  updatePtmNotification,
  markPtmRead
}: TeacherPortalProps) {
  // Navigation
  const navigate = useNavigate();
  const search = useSearch({ from: '/_authenticated/dashboard' }) as any;
  const activeTab = search.tab || 'Dashboard';
  const setActiveTab = (newTab: string) => {
    navigate({
      search: { ...search, tab: newTab },
    });
  };
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [isLoading, setIsLoading] = useState(true);



  // Mappings & selections
  const [teacherClassSections, setTeacherClassSections] = useState<any[]>([]);
  const [selectedClass, setSelectedClass] = useState(''); // Stores the teacher_class_section id

  // Dashboard state
  const [dashboardData, setDashboardData] = useState<any>(null);

  // Attendance Tab States
  const [students, setStudents] = useState<any[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [attendanceNotes, setAttendanceNotes] = useState<Record<string, string>>({});
  const [expandedNoteId, setExpandedNoteId] = useState<string>('');
  const [isSavingNote, setIsSavingNote] = useState<Record<string, boolean>>({});
  const [isSavingAttendance, setIsSavingAttendance] = useState(false);

  // Marks Tab States
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('');
  const [marksMap, setMarksMap] = useState<Record<string, number>>({});
  const [marksSearchQuery, setMarksSearchQuery] = useState<string>('');
  const [isSyncingGrades, setIsSyncingGrades] = useState(false);

  // Assignments Tab States
  const [assignments, setAssignments] = useState<any[]>([]);
  const [assignmentTab, setAssignmentTab] = useState<'list' | 'create' | 'grades'>('list');
  const [editingAssignmentId, setEditingAssignmentId] = useState<string | null>(null);
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentDesc, setAssignmentDesc] = useState('');
  const [assignmentDueDate, setAssignmentDueDate] = useState('');
  const [assignmentType, setAssignmentType] = useState('HOMEWORK');
  const [assignmentMaxMarks, setAssignmentMaxMarks] = useState('100');
  const [assignmentFileUrl, setAssignmentFileUrl] = useState('');
  const [assignmentUploadMode, setAssignmentUploadMode] = useState<'LINK'|'FILE'>('LINK');
  const [isUploadingAssignment, setIsUploadingAssignment] = useState(false);

  // Examination Tab States
  const [exams, setExams] = useState<any[]>([]);
  const [examTab, setExamTab] = useState<'list' | 'create' | 'grades'>('list');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [newExamName, setNewExamName] = useState('');
  const [newExamDate, setNewExamDate] = useState('');
  const [newExamMaxMarks, setNewExamMaxMarks] = useState('100');
  const [newExamSyllabusUrl, setNewExamSyllabusUrl] = useState('');
  const [uploadingSyllabus, setUploadingSyllabus] = useState(false);

  const [examMarksMap, setExamMarksMap] = useState<Record<string, number>>({});
  const [examGradesMap, setExamGradesMap] = useState<Record<string, string>>({});
  const [isPublishingExamResults, setIsPublishingExamResults] = useState(false);
  const [selectedListExamName, setSelectedListExamName] = useState<string>('All');

  // Remarks Tab States
  const [remarks, setRemarks] = useState<any[]>([]);
  const [remarkStudentId, setRemarkStudentId] = useState('');
  const [remarkContent, setRemarkContent] = useState('Excellent performance');
  const [remarkPriority, setRemarkPriority] = useState('NORMAL');
  const [isGeneratingRemark, setIsGeneratingRemark] = useState(false);
  const [editingRemarkId, setEditingRemarkId] = useState<string | null>(null);
  const [editRemarkContent, setEditRemarkContent] = useState('');

  // AI Teacher Dashboard Insights
  const [aiTeacherInsights, setAiTeacherInsights] = useState<any>(null);
  const [isLoadingTeacherInsights, setIsLoadingTeacherInsights] = useState(false);
  const [selectedTimetableDay, setSelectedTimetableDay] = useState<string>(
    ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][new Date().getDay()]
  );

  // PTM Tab States
  const [ptmBookings, setPtmBookings] = useState<any[]>([]);
  const [ptmStudentId, setPtmStudentId] = useState('');
  const [ptmDate, setPtmDate] = useState('');
  const [ptmDuration, setPtmDuration] = useState(20);
  const [ptmNotes, setPtmNotes] = useState('');

  // Notifications Tab States
  const [notifications, setNotifications] = useState<any[]>([]);

  // Complaints Tab States
  const [complaints, setComplaints] = useState<any[]>([]);
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [complaintReplyText, setComplaintReplyText] = useState('');

  // Settings Tab States
  const [profileName, setProfileName] = useState(user.name || '');
  const [profileEmail, setProfileEmail] = useState(user.email || '');
  const [profilePhone, setProfilePhone] = useState(user.phone || '');
  const [profileDesignation, setProfileDesignation] = useState(user.designation || '');
  const [settingsNewPassword, setSettingsNewPassword] = useState('');
  const [settingsConfirmPassword, setSettingsConfirmPassword] = useState('');
  const [settingsPassError, setSettingsPassError] = useState('');
  const [settingsSubTab, setSettingsSubTab] = useState<'profile' | 'security'>('profile');
  const [unreadCount, setUnreadCount] = useState(0);
  const [newComplaintSubject, setNewComplaintSubject] = useState('');
  const [newComplaintDesc, setNewComplaintDesc] = useState('');
  const [newComplaintPriority, setNewComplaintPriority] = useState('LOW');

  // Toast helper
  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(''), 3000);
  };

  // Reset theme selection to default light mode
  useEffect(() => {
    document.documentElement.classList.remove('dark');
    localStorage.removeItem('theme');
  }, []);

  const fetchUnreadCount = () => {
    api.get('/api/teacher/notifications/unread/count')
      .then(res => {
        setUnreadCount(res.data.data.unreadCount || 0);
      })
      .catch(console.error);
  };

  // Initial Load: Dashboard mapping data
  useEffect(() => {
    setIsLoading(true);
    api.get('/api/teacher/dashboard')
      .then((res) => {
        const data = res.data.data;
        setDashboardData(data);
        const tcs = data?.teacher?.teacher_class_sections || [];
        setTeacherClassSections(tcs);
        if (tcs.length > 0) {
          setSelectedClass(tcs[0].id);
        }
        fetchUnreadCount();
      })
      .catch((err) => console.error("Error loading teacher dashboard:", err))
      .finally(() => setIsLoading(false));
  }, []);

  // Background polling (every 8 seconds)
  useEffect(() => {
    const interval = setInterval(() => {
      fetchUnreadCount();
      if (activeTab === 'Dashboard') {
        api.get('/api/teacher/dashboard').then((res) => {
          setDashboardData(res.data.data);
        }).catch(console.error);
      } else if (activeTab === 'Complaints') {
        fetchComplaints();
      } else if (activeTab === 'Notifications') {
        api.get('/api/teacher/notifications').then((res) => {
          setNotifications(res.data.data || []);
        }).catch(console.error);
      } else if (activeTab === 'PTM') {
        api.get('/api/teacher/ptm').then((res) => {
          setPtmBookings(res.data.data || []);
        }).catch(console.error);
      }
    }, 8000);
    return () => clearInterval(interval);
  }, [activeTab]);

  // Fetch tab-specific data on change
  useEffect(() => {
    setIsLoading(true);
    const fetchPromises: Promise<any>[] = [];

    if (activeTab === 'Dashboard') {
      fetchPromises.push(api.get('/api/teacher/dashboard').then((res) => {
        setDashboardData(res.data.data);
      }).catch(console.error));
      setIsLoadingTeacherInsights(true);
      fetchPromises.push(api.get('/api/ai/teacher/dashboard-insights').then((res) => {
        setAiTeacherInsights(res.data.data);
      }).catch((err) => {
        console.error("Failed to fetch AI Teacher Insights:", err);
      }).finally(() => {
        setIsLoadingTeacherInsights(false);
      }));
    } else if (activeTab === 'Assignments') {
      fetchPromises.push(api.get('/api/teacher/assignments').then((res) => {
        setAssignments(res.data.data || []);
      }).catch(console.error));
    } else if (activeTab === 'Examination') {
      fetchPromises.push(api.get('/api/teacher/exams').then((res) => {
        setExams(res.data.data || []);
      }).catch(console.error));
    } else if (activeTab === 'Remarks') {
      fetchPromises.push(api.get('/api/teacher/remarks').then((res) => {
        setRemarks(res.data.data || []);
      }).catch(console.error));
    } else if (activeTab === 'PTM') {
      fetchPromises.push(api.get('/api/teacher/ptm').then((res) => {
        setPtmBookings(res.data.data || []);
      }).catch(console.error));
    } else if (activeTab === 'Notifications') {
      fetchPromises.push(api.get('/api/teacher/notifications').then((res) => {
        setNotifications(res.data.data || []);
      }).catch(console.error));
    } else if (activeTab === 'Complaints') {
      // fetchComplaints doesn't return a promise, so we just call it
      fetchPromises.push(Promise.resolve().then(() => fetchComplaints()));
    } else if (activeTab === 'Settings') {
      fetchPromises.push(api.get('/api/teacher/profile').then((res) => {
        const p = res.data.data;
        if (p) {
          setProfileName(p.user?.name || '');
          setProfileEmail(p.user?.email || '');
          setProfilePhone(p.phone || p.user?.phoneNumber || '');
          setProfileDesignation(p.designation || '');
        }
      }).catch(console.error));
    }

    // When all active fetches are complete, hide loading spinner
    Promise.all(fetchPromises).finally(() => {
      setIsLoading(false);
    });
  }, [activeTab]);

  // Load roster students for Attendance / Marks when active class section or date changes
  useEffect(() => {
    if (!selectedClass || selectedClass === 'Loading...') return;
    const tcs = teacherClassSections.find(t => t.id === selectedClass);
    if (!tcs) return;

    api.get('/api/teacher/students', {
      params: {
        classId: tcs.classId,
        sectionId: tcs.sectionId,
        date: selectedDate
      }
    })
    .then(res => {
      setStudents(res.data.data || []);
      if (res.data.data?.length > 0) {
        setRemarkStudentId(res.data.data[0].id);
        setPtmStudentId(res.data.data[0].id);
      }
    })
    .catch(err => console.error("Error loading student roster:", err));
  }, [selectedClass, selectedDate, teacherClassSections]);

  // Real-time roster calculation for Attendance UI stats
  const totalStudents = students.length;
  const markedToday = students.filter(s => s.status === 'P' || s.status === 'A' || s.status === 'L').length;
  const pendingCount = totalStudents - markedToday;
  const presentCount = students.filter(s => s.status === 'P').length;
  const lateCount = students.filter(s => s.status === 'L').length;
  const absentCount = students.filter(s => s.status === 'A').length;
  const attendanceRate = markedToday > 0
    ? Math.round(((presentCount + lateCount) / markedToday) * 100)
    : 100;

  // Filtered student rosters based on search & pills
  const filteredStudents = students.filter(student => {
    const matchesSearch = student.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      student.roll.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = statusFilter === 'ALL' ||
      (statusFilter === 'P' && student.status === 'P') ||
      (statusFilter === 'A' && student.status === 'A') ||
      (statusFilter === 'L' && student.status === 'L') ||
      (statusFilter === 'PENDING' && (student.status !== 'P' && student.status !== 'A' && student.status !== 'L'));
    return matchesSearch && matchesFilter;
  });

  const filterCounts = {
    ALL: students.length,
    P: students.filter(s => s.status === 'P').length,
    A: students.filter(s => s.status === 'A').length,
    L: students.filter(s => s.status === 'L').length,
    PENDING: students.filter(s => s.status !== 'P' && s.status !== 'A' && s.status !== 'L').length
  };

  const atRiskStudents = students.filter(s => {
    const historyAbsences = s.history.filter((h: string) => h === 'A').length;
    const currentAbsence = s.status === 'A' ? 1 : 0;
    return (historyAbsences + currentAbsence) >= 2;
  });

  // Read variables to bypass strict compiler errors
  const dummyRead = () => {
    return [
      initialStudents,
      ptmNotifications,
      addPtmNotification,
      updatePtmNotification,
      markPtmRead,
      pendingCount,
      absentCount,
      atRiskStudents
    ];
  };
  dummyRead();

  // Grade helper info
  const getGradeInfo = (score: number, max: number) => {
    const p = (score / max) * 100;
    if (p >= 90) return { grade: 'A+', color: '#10b981', bg: 'rgba(16,185,129,0.12)' };
    if (p >= 75) return { grade: 'A',  color: '#10b981', bg: 'rgba(16,185,129,0.08)' };
    if (p >= 60) return { grade: 'B',  color: '#3b82f6', bg: 'rgba(59,130,246,0.12)' };
    if (p >= 45) return { grade: 'C',  color: '#f59e0b', bg: 'rgba(245,158,11,0.12)' };
    if (p >= 33) return { grade: 'D',  color: '#fb923c', bg: 'rgba(251,146,60,0.12)' };
    return             { grade: 'F',  color: '#ef4444', bg: 'rgba(239,68,68,0.12)' };
  };

  // Status changers (Attendance tab)
  const handleStatusChange = (roll: string, status: string) => {
    const updated = students.map(student => {
      if (student.roll === roll) {
        const newStatus = student.status === status ? '' : status;
        const newHistory = newStatus ? [newStatus, ...student.history.slice(0, 4)] : student.history;
        return { ...student, status: newStatus, history: newHistory };
      }
      return student;
    });
    setStudents(updated);
  };

  const handleMarkAll = (status: string) => {
    const updated = students.map(student => {
      const newHistory = [status, ...student.history.slice(0, 4)];
      return { ...student, status, history: newHistory };
    });
    setStudents(updated);
    addLog(`Teacher marked all students as ${status === 'P' ? 'Present' : status === 'A' ? 'Absent' : 'Late'}.`);
    showFeedback(`All marked as ${status === 'P' ? 'Present' : status === 'A' ? 'Absent' : 'Late'}`);
  };

  const handleResetAll = () => {
    const updated = students.map(student => ({ ...student, status: '' }));
    setStudents(updated);
    showFeedback('Roster selection cleared');
  };

  // Submit Remark dynamically on notes trigger
  const handleSyncRemark = async (studentId: string, noteText: string) => {
    if (!noteText.trim()) return;
    setIsSavingNote(prev => ({ ...prev, [studentId]: true }));
    try {
      await api.post('/api/teacher/remarks', {
        studentId,
        remark: noteText,
        priority: "NORMAL"
      });
      showFeedback('Remark synced to Parent Dashboard!');
      addLog(`Teacher synced attendance remark for student.`);
    } catch (err) {
      console.error(err);
      showFeedback('Failed to sync remark.');
    } finally {
      setIsSavingNote(prev => ({ ...prev, [studentId]: false }));
    }
  };

  // CSV Report Exporter
  const handleExportCSV = () => {
    if (students.length === 0) {
      showFeedback('No students found to export.');
      return;
    }
    const headers = ['Roll Number', 'Student Name', 'Date', 'Status', 'Note'];
    const rows = students.map(s => [
      s.roll,
      s.name,
      selectedDate,
      s.status === 'P' ? 'Present' : s.status === 'A' ? 'Absent' : s.status === 'L' ? 'Late' : 'Unmarked',
      attendanceNotes[s.id] || ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(r => r.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Attendance_Report_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showFeedback('CSV report downloaded successfully!');
  };

  // Save Attendance dynamically
  const handleSaveAttendance = async () => {
    if (students.length === 0) return;
    const sectionId = students[0].sectionId;
    setIsSavingAttendance(true);
    try {
      await api.post('/api/teacher/attendance', {
        sectionId,
        date: selectedDate,
        records: students.map(s => ({ studentId: s.id, status: s.status || 'P' }))
      });
      addLog(`Teacher saved attendance for ${selectedDate}.`);
      showFeedback('Attendance roster saved & synced successfully!');
      const res = await api.get('/api/teacher/dashboard');
      setDashboardData(res.data.data);
    } catch (error) {
      console.error(error);
      showFeedback('Failed to save attendance roster.');
    } finally {
      setIsSavingAttendance(false);
    }
  };

  // Grade Book submissions
  const handleGradeChange = (studentId: string, val: string) => {
    const numVal = parseInt(val) || 0;
    setMarksMap(prev => ({ ...prev, [studentId]: numVal }));
  };

  const handleSyncGrades = async () => {
    if (!selectedAssignmentId) {
      showFeedback('Please select an assignment first.');
      return;
    }
    const assignment = dashboardData?.assignments?.find((a: any) => `${a.id}` === selectedAssignmentId);
    if (!assignment) return;

    const records = Object.keys(marksMap).map(studentId => ({
      studentId,
      marksObtained: Number(marksMap[studentId])
    }));

    setIsSyncingGrades(true);
    try {
      await api.post('/api/teacher/marks', {
        assignmentId: assignment.id,
        subjectId: assignment.subjectId,
        records
      });
      showFeedback(`Gradebook successfully saved to database!`);
      addLog(`Teacher updated marks for assignment: ${assignment.title}`);
    } catch (error) {
      console.error(error);
      showFeedback('Failed to sync grade records.');
    } finally {
      setIsSyncingGrades(false);
    }
  };

  // Assignments CRUD
  const handleAssignmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingAssignment(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64Data = (reader.result as string).split(',')[1];
        const res = await api.post('/api/teacher/upload', {
          fileName: file.name,
          fileType: file.type,
          fileData: base64Data
        });
        setAssignmentFileUrl(res.data.data.fileUrl);
        showFeedback('Assignment PDF uploaded successfully!');
      } catch (err) {
        console.error('Upload Error:', err);
        showFeedback('Failed to upload assignment PDF.');
      } finally {
        setIsUploadingAssignment(false);
      }
    };
    reader.onerror = () => {
      showFeedback('Error reading file.');
      setIsUploadingAssignment(false);
    };
    reader.readAsDataURL(file);
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    const tcs = teacherClassSections.find(t => t.id === selectedClass);
    if (!tcs || !assignmentTitle || !assignmentDueDate) {
      showFeedback('Please map class-sections and fill mandatory fields.');
      return;
    }

    try {
      if (editingAssignmentId) {
        await api.put(`/api/teacher/assignments/${editingAssignmentId}`, {
          title: assignmentTitle,
          description: assignmentDesc || 'No description provided.',
          dueDate: new Date(assignmentDueDate).toISOString(),
          subjectId: tcs.subjectId,
          classId: tcs.classId,
          sectionId: tcs.sectionId,
          maxMarks: Number(assignmentMaxMarks) || 100,
          type: assignmentType,
          attachmentUrl: assignmentFileUrl || undefined
        });
        showFeedback('Assignment updated successfully!');
      } else {
        await api.post('/api/teacher/assignments', {
          title: assignmentTitle,
          description: assignmentDesc || 'No description provided.',
          dueDate: new Date(assignmentDueDate).toISOString(),
          subjectId: tcs.subjectId,
          classId: tcs.classId,
          sectionId: tcs.sectionId,
          maxMarks: Number(assignmentMaxMarks) || 100,
          type: assignmentType,
          attachmentUrl: assignmentFileUrl || undefined
        });
        showFeedback('Assignment created successfully!');
      }

      setAssignmentTitle('');
      setAssignmentDesc('');
      setAssignmentDueDate('');
      setAssignmentFileUrl('');
      setAssignmentType('HOMEWORK');
      setAssignmentMaxMarks('100');
      setEditingAssignmentId(null);
      setAssignmentTab('list');

      // Reload assignments
      const res = await api.get('/api/teacher/assignments');
      setAssignments(res.data.data || []);
      const dash = await api.get('/api/teacher/dashboard');
      setDashboardData(dash.data.data);
    } catch (error) {
      console.error(error);
      showFeedback('Failed to process assignment.');
    }
  };

  const handleEditAssignmentTrigger = (assign: any) => {
    setEditingAssignmentId(assign.id);
    setAssignmentTitle(assign.title);
    setAssignmentDesc(assign.description || '');
    setAssignmentDueDate(assign.dueDate ? new Date(assign.dueDate).toISOString().split('T')[0] : '');
    setAssignmentType(assign.type || 'HOMEWORK');
    setAssignmentMaxMarks(String(assign.maxMarks || 100));
    setAssignmentFileUrl(assign.attachmentUrl || '');
    
    // find mapped class
    const match = teacherClassSections.find(t => t.classId === assign.classId && t.sectionId === assign.sectionId);
    if (match) setSelectedClass(match.id);
    
    setAssignmentTab('create');
  };

  const handleDeleteAssignment = async (id: string) => {
    if (!confirm('Delete this assignment permanently?')) return;
    try {
      await api.delete(`/api/teacher/assignments/${id}`);
      showFeedback('Assignment deleted.');
      setAssignments(prev => prev.filter(a => a.id !== id));
      const dash = await api.get('/api/teacher/dashboard');
      setDashboardData(dash.data.data);
    } catch (err) {
      console.error(err);
      showFeedback('Failed to delete assignment.');
    }
  };

  // Syllabus PDF upload
  const handleSyllabusUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingSyllabus(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64Data = (reader.result as string).split(',')[1];
        const res = await api.post('/api/teacher/upload', {
          fileName: file.name,
          fileType: file.type,
          fileData: base64Data
        });
        setNewExamSyllabusUrl(res.data.data.fileUrl);
        showFeedback('Syllabus PDF uploaded successfully!');
        setUploadingSyllabus(false);
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error(err);
      showFeedback('Failed to upload syllabus PDF.');
      setUploadingSyllabus(false);
    }
  };

  // Exam CRUD
  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const tcs = teacherClassSections.find(t => t.id === selectedClass);
    if (!tcs || !newExamName || !newExamDate) {
      showFeedback('Please select class mapping and fill required fields.');
      return;
    }

    try {
      await api.post('/api/teacher/exams', {
        name: newExamName,
        subjectId: tcs.subjectId,
        classId: tcs.classId,
        sectionId: tcs.sectionId,
        examDate: new Date(newExamDate).toISOString(),
        maxMarks: Number(newExamMaxMarks) || 100,
        syllabusUrl: newExamSyllabusUrl || undefined
      });

      showFeedback('Examination scheduled successfully!');
      setNewExamName('');
      setNewExamDate('');
      setNewExamMaxMarks('100');
      setNewExamSyllabusUrl('');
      setExamTab('list');

      // Reload exams
      const res = await api.get('/api/teacher/exams');
      setExams(res.data.data || []);
    } catch (err) {
      console.error(err);
      showFeedback('Failed to schedule examination.');
    }
  };

  const handleDeleteExam = async (id: string) => {
    if (!confirm('Cancel/Delete this exam schedule?')) return;
    try {
      await api.delete(`/api/teacher/exams/${id}`);
      showFeedback('Exam schedule deleted.');
      setExams(prev => prev.filter(e => e.id !== id));
    } catch (err) {
      console.error(err);
      showFeedback('Failed to delete exam.');
    }
  };

  // Exam result publishers
  const handleExamGradeChange = (studentId: string, marksVal?: string, gradeVal?: string) => {
    if (marksVal !== undefined) {
      const numVal = parseFloat(marksVal) || 0;
      setExamMarksMap(prev => ({ ...prev, [studentId]: numVal }));
    }
    if (gradeVal !== undefined) {
      setExamGradesMap(prev => ({ ...prev, [studentId]: gradeVal }));
    }
  };

  const handlePublishExamResults = async () => {
    if (!selectedExamId) {
      showFeedback('Please select an exam before publishing results.');
      return;
    }
    const records = Object.keys(examMarksMap).map(studentId => ({
      studentId,
      marks: Number(examMarksMap[studentId]),
      grade: examGradesMap[studentId] || undefined
    }));

    setIsPublishingExamResults(true);
    try {
      await api.post('/api/teacher/results', {
        examId: selectedExamId,
        records
      });
      showFeedback('Examination grades published successfully!');
      setExamTab('list');
      // reload
      const res = await api.get('/api/teacher/exams');
      setExams(res.data.data || []);
    } catch (err) {
      console.error(err);
      showFeedback('Failed to publish exam results.');
    } finally {
      setIsPublishingExamResults(false);
    }
  };


  const handleGenerateAIRemark = async () => {
    if (!remarkStudentId) {
      showFeedback('Please select a student first.');
      return;
    }
    setIsGeneratingRemark(true);
    try {
      await api.post('/api/ai/teacher/remark/generate', {
        studentId: remarkStudentId,
        context: remarkContent || 'Excellent student'
      });
      // Refetch all remarks to ensure student object is populated correctly
      const refreshRes = await api.get('/api/teacher/remarks');
      setRemarks(refreshRes.data.data || []);
      setRemarkContent('');
      showFeedback('AI remark drafted! Review it in the history below.');
    } catch (err) {
      console.error('Failed to generate AI remark', err);
      showFeedback('Failed to generate AI remark.');
    } finally {
      setIsGeneratingRemark(false);
    }
  };

  // Remarks CRUD
  const handleLogRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remarkStudentId || !remarkContent) return;
    try {
      await api.post('/api/teacher/remarks', {
        studentId: remarkStudentId,
        remark: remarkContent,
        priority: remarkPriority
      });
      showFeedback('Remark logged successfully!');
      setRemarkContent('');
      setRemarkPriority('NORMAL');
      const res = await api.get('/api/teacher/remarks');
      setRemarks(res.data.data || []);
    } catch (error) {
      console.error(error);
      showFeedback('Failed to log remark.');
    }
  };

  const handleDeleteRemark = async (id: string) => {
    if (!confirm('Delete this remark?')) return;
    try {
      await api.delete(`/api/teacher/remarks/${id}`);
      showFeedback('Remark deleted!');
      setRemarks(prev => prev.filter(r => r.id !== id));
    } catch (err) {
      console.error(err);
      showFeedback('Error deleting remark.');
    }
  };

  const handleApproveRemark = async (id: string) => {
    try {
      await api.put(`/api/teacher/remarks/${id}`, { status: 'APPROVED' });
      showFeedback('Remark approved!');
      const refreshRes = await api.get('/api/teacher/remarks');
      setRemarks(refreshRes.data.data || []);
    } catch (err) {
      console.error(err);
      showFeedback('Error approving remark.');
    }
  };

  const handleSaveRemarkEdit = async (id: string) => {
    try {
      await api.put(`/api/teacher/remarks/${id}`, { remark: editRemarkContent });
      showFeedback('Remark updated!');
      setEditingRemarkId(null);
      const refreshRes = await api.get('/api/teacher/remarks');
      setRemarks(refreshRes.data.data || []);
    } catch (err) {
      console.error(err);
      showFeedback('Error updating remark.');
    }
  };

  // PTM Scheduling & Status Updates
  const handleSchedulePtm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ptmStudentId || !ptmDate) return;
    try {
      await api.post('/api/teacher/ptm', {
        studentId: ptmStudentId,
        bookingTime: new Date(ptmDate).toISOString(),
        durationMinutes: Number(ptmDuration),
        notes: ptmNotes || undefined
      });
      showFeedback('PTM booked successfully!');
      setPtmDate('');
      setPtmNotes('');
      const res = await api.get('/api/teacher/ptm');
      setPtmBookings(res.data.data || []);
    } catch (err) {
      console.error(err);
      showFeedback('Failed to schedule PTM.');
    }
  };

  const handleUpdatePtmStatus = async (bookingId: string, status: string) => {
    try {
      await api.put(`/api/teacher/ptm/${bookingId}`, { status });
      showFeedback(`PTM marked as ${status}!`);
      setPtmBookings(prev =>
        prev.map(b => (b.id === bookingId ? { ...b, status } : b))
      );
    } catch (err) {
      console.error(err);
      showFeedback('Failed to update PTM status.');
    }
  };

  const handleDeletePtm = async (bookingId: string) => {
    if (!confirm('Are you sure you want to cancel/delete this PTM booking?')) return;
    try {
      await api.delete(`/api/teacher/ptm/${bookingId}`);
      showFeedback('PTM booking cancelled successfully.');
      setPtmBookings(prev => prev.filter(b => b.id !== bookingId));
    } catch (err) {
      console.error(err);
      showFeedback('Failed to delete PTM booking.');
    }
  };

  // Settings profile updating
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{10}$/.test(profilePhone)) {
      showFeedback('Phone number must be exactly 10 digits.');
      return;
    }
    try {
      await api.put('/api/teacher/profile', {
        name: profileName,
        email: profileEmail,
        phone: profilePhone,
        designation: profileDesignation
      });
      showFeedback('Profile settings saved successfully!');
      addLog(`Teacher updated their profile and portal settings.`);
    } catch (err) {
      console.error(err);
      showFeedback('Failed to save settings.');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsNewPassword || settingsNewPassword !== settingsConfirmPassword) {
      setSettingsPassError('Passwords do not match');
      return;
    }
    setSettingsPassError('');

    try {
      await api.post('/api/auth/change-password', {
        newPassword: settingsNewPassword
      });
      showFeedback('Password changed successfully!');
      setSettingsNewPassword('');
      setSettingsConfirmPassword('');
    } catch (err: any) {
      setSettingsPassError(err.response?.data?.message || 'Failed to change password');
    }
  };

  const fetchComplaints = async () => {
    try {
      const res = await api.get('/api/teacher/complaints');
      setComplaints(res.data.data || []);
    } catch (err) {
      console.error("Failed to load complaints:", err);
    }
  };

  const handleSendComplaintReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComplaintId || !complaintReplyText.trim()) return;
    try {
      await api.post(`/api/teacher/complaints/${selectedComplaintId}/replies`, {
        message: complaintReplyText
      });
      setComplaintReplyText('');
      fetchComplaints();
      showFeedback('Reply posted successfully!');
    } catch (err) {
      console.error(err);
      showFeedback('Failed to post reply.');
    }
  };

  const handleUpdateComplaintStatus = async (complaintId: string, newStatus: string) => {
    try {
      await api.put(`/api/teacher/complaints/${complaintId}/status`, {
        status: newStatus
      });
      fetchComplaints();
      showFeedback(`Complaint status updated to ${newStatus}`);
    } catch (err) {
      console.error(err);
      showFeedback('Failed to update complaint status.');
    }
  };

  const handleRaiseAdminComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComplaintSubject.trim() || !newComplaintDesc.trim()) return;
    try {
      await api.post('/api/teacher/complaints', {
        subject: newComplaintSubject,
        description: newComplaintDesc,
        priority: newComplaintPriority
      });
      setNewComplaintSubject('');
      setNewComplaintDesc('');
      setNewComplaintPriority('LOW');
      setSelectedComplaintId(null);
      fetchComplaints();
      showFeedback('Complaint raised to administration successfully.');
    } catch (err: any) {
      console.error(err);
      showFeedback(err.response?.data?.message || 'Failed to submit complaint.');
    }
  };



	return (
		<DashboardShell
      user={{
        name: profileName || 'Teacher',
        role: 'Teacher',
        email: profileEmail || 'teacher@educonnect.com',
        avatarUrl: undefined
      }}
      navigationItems={[
        { name: 'Dashboard', icon: LayoutDashboard },
        { name: 'Attendance', icon: CalendarCheck2 },
        { name: 'Marks', icon: GraduationCap },
        { name: 'Assignments', icon: BookCheck },
        { name: 'Examination', icon: FileText },
        { name: 'Remarks', icon: ClipboardList },
        { name: 'PTM', icon: Users },
        { name: 'Notifications', icon: Bell, badgeCount: unreadCount },
        { name: 'Complaints', icon: MessageSquare }
      ]}
      activeTab={activeTab}
      onTabChange={(tab) => setActiveTab(tab)}
      onLogout={onLogout}
      unreadNotificationsCount={unreadCount}
      onSaveProfile={async (data) => {
        try {
          await api.put('/api/teacher/profile', {
            name: data.name,
            email: data.email,
            phone: data.phone,
            designation: data.designation
          });
          setProfileName(data.name);
          setProfileEmail(data.email);
          setProfilePhone(data.phone || '');
          setProfileDesignation(data.designation || '');
          showFeedback("✓ Profile parameters updated successfully!");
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
      {feedbackMsg && (() => {
        const isError = feedbackMsg.toLowerCase().includes('failed') || 
                        feedbackMsg.toLowerCase().includes('error') || 
                        feedbackMsg.toLowerCase().includes('invalid');
        const Icon = isError ? AlertCircle : CheckCircle2;
        
        return (
          <div className="feedback-banner" style={isError ? { backgroundColor: '#fef2f2', borderColor: '#fee2e2', color: '#b91c1c' } : undefined}>
            <Icon size={18} style={isError ? { color: '#b91c1c' } : undefined} />
            <span>{feedbackMsg}</span>
          </div>
        );
      })()}

      {/* ==================== GLOBAL LOADING STATE ==================== */}
      {isLoading && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: '1.5rem', color: 'var(--portal-text-secondary)' }}>
          <div style={{ width: 48, height: 48, border: '4px solid var(--portal-border-color)', borderTopColor: 'var(--primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          <p style={{ fontWeight: 500 }}>Loading your portal data...</p>
        </div>
      )}

          {/* ──────────────────────────────────────────────────────── */}
          {/* TAB 1: DASHBOARD                                         */}
          {/* ──────────────────────────────────────────────────────── */}
          {!isLoading && activeTab === 'Dashboard' && (() => {
            const stats = dashboardData?.summary || {
              totalStudents: 0,
              attendanceRate: 100,
              tasksGraded: '0 / 0',
              ptmMeetings: 0
            };
            const weeklySchedule = dashboardData?.weeklySchedule || [];
            const schedule = weeklySchedule.length > 0
              ? weeklySchedule.filter((slot: any) => slot.dayOfWeek === selectedTimetableDay)
              : (dashboardData?.schedule || []);

            return (
              <div className="animate-fade-in">
                <div className="page-header">
                  <h1 className="page-title">Welcome, {profileName.split(' ')[0]}</h1>
                  <p className="page-subtitle">Your daily operations overview and pending tasks.</p>
                </div>

                <div className="metrics-grid">
                  <div className="metric-card">
                    <div className="metric-header">
                      <span>Students Taught</span>
                      <div className="metric-icon-wrapper">
                        <GraduationCap size={16} />
                      </div>
                    </div>
                    <div className="metric-value">{stats.totalStudents}</div>
                    <div className="metric-subtext"><span className="trend-up">↑ Stable</span> cohort</div>
                  </div>

                  <div className="metric-card">
                    <div className="metric-header">
                      <span>Attendance Avg</span>
                      <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-success-bg)', color: 'var(--portal-success-text)' }}>
                        <TrendingUp size={16} />
                      </div>
                    </div>
                    <div className="metric-value">{stats.attendanceRate}%</div>
                    <div className="metric-subtext"><span style={{ color: 'var(--portal-success-text)' }}>+2.1%</span> this week</div>
                  </div>

                  <div className="metric-card">
                    <div className="metric-header">
                      <span>Tasks Graded</span>
                      <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-warning-bg)', color: 'var(--portal-warning-text)' }}>
                        <CheckCircle2 size={16} />
                      </div>
                    </div>
                    <div className="metric-value">{stats.tasksGraded}</div>
                    <div className="metric-subtext">Graded / Scheduled tasks</div>
                  </div>

                  <div className="metric-card">
                    <div className="metric-header">
                      <span>PTM Bookings</span>
                      <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-primary-light)', color: 'var(--portal-primary)' }}>
                        <Users size={16} />
                      </div>
                    </div>
                    <div className="metric-value">{stats.ptmMeetings}</div>
                    <div className="metric-subtext">Meetings this week</div>
                  </div>
                </div>

                <div className="dashboard-grid">
                  <div className="flex flex-column gap-6">
                    {/* Today's schedule slots */}
                    <div className="dashboard-panel">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <h3 className="panel-title" style={{ margin: 0 }}>Timetable Slots</h3>
                        <div style={{ display: 'flex', gap: '4px', backgroundColor: 'var(--portal-bg-secondary)', padding: '4px', borderRadius: 'var(--radius-md)' }}>
                          {[
                            { key: 'MONDAY', label: 'Mon' },
                            { key: 'TUESDAY', label: 'Tue' },
                            { key: 'WEDNESDAY', label: 'Wed' },
                            { key: 'THURSDAY', label: 'Thu' },
                            { key: 'FRIDAY', label: 'Fri' },
                            { key: 'SATURDAY', label: 'Sat' },
                            { key: 'SUNDAY', label: 'Sun' }
                          ].map(day => (
                            <button
                              key={day.key}
                              type="button"
                              onClick={() => setSelectedTimetableDay(day.key)}
                              style={{
                                padding: '4px 10px',
                                fontSize: '0.75rem',
                                fontWeight: selectedTimetableDay === day.key ? 600 : 500,
                                border: 'none',
                                borderRadius: 'var(--radius-sm)',
                                cursor: 'pointer',
                                backgroundColor: selectedTimetableDay === day.key ? '#ffffff' : 'transparent',
                                color: selectedTimetableDay === day.key ? 'var(--portal-text-primary)' : 'var(--portal-text-secondary)',
                                boxShadow: selectedTimetableDay === day.key ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              {day.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="timeline-list">
                        {schedule.map((slot: any) => (
                          <div key={slot.id} className="timeline-card" style={{ borderLeftColor: 'var(--portal-accent)' }}>
                            <div className="timeline-card-content">
                              <span className="timeline-card-title">{slot.class} - {slot.section} · {slot.subject}</span>
                              <span className="timeline-card-time">{slot.startTime} - {slot.endTime} • Room {slot.room || 'N/A'}</span>
                            </div>
                          </div>
                        ))}
                        {schedule.length === 0 && (
                          <div style={{ color: 'var(--portal-text-light)', padding: '1rem', fontSize: '0.82rem' }}>
                            No class slots scheduled for {selectedTimetableDay.charAt(0) + selectedTimetableDay.slice(1).toLowerCase()}.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* AI Insights & Suggested actions */}
                  <div className="flex flex-column gap-4">
                    <div className="dashboard-panel" style={{ borderLeft: '4px solid var(--portal-accent)' }}>
                      <h3 className="panel-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Sparkles size={18} style={{ color: 'var(--portal-accent)' }} />
                        <span>AI Teacher Copilot</span>
                      </h3>

                      {isLoadingTeacherInsights ? (
                        <div style={{ padding: '1rem', color: 'var(--portal-text-light)', fontSize: '0.85rem' }}>
                          Analyzing class roster with AI...
                        </div>
                      ) : aiTeacherInsights ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '0.5rem' }}>
                          <div>
                            <strong style={{ fontSize: '0.85rem', color: 'var(--portal-text-primary)' }}>Today's Class Summary:</strong>
                            <p style={{ margin: '0.25rem 0 0 0', color: 'var(--portal-text-secondary)', fontSize: '0.82rem', lineHeight: '1.4' }}>
                              {aiTeacherInsights.classSummary}
                            </p>
                          </div>
                          
                          <div>
                            <strong style={{ fontSize: '0.85rem', color: 'var(--portal-text-primary)' }}>Today's Schedule Summary:</strong>
                            <p style={{ margin: '0.25rem 0 0 0', color: 'var(--portal-text-secondary)', fontSize: '0.82rem', lineHeight: '1.4' }}>
                              {aiTeacherInsights.todaySummary || "No schedule summary available."}
                            </p>
                          </div>

                          {aiTeacherInsights.atRiskStudents && aiTeacherInsights.atRiskStudents.length > 0 && (
                            <div>
                              <strong style={{ fontSize: '0.85rem', color: 'var(--portal-danger-text)' }}>Students At Risk:</strong>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.25rem' }}>
                                {aiTeacherInsights.atRiskStudents.map((st: any) => (
                                  <div key={st.studentId} style={{ backgroundColor: '#fff5f5', border: '1px solid #fee2e2', borderRadius: '6px', padding: '0.5rem', fontSize: '0.78rem' }}>
                                    <strong style={{ color: '#c53030' }}>{st.studentName}</strong>: <span style={{ color: 'var(--portal-text-secondary)' }}>{st.reason}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {aiTeacherInsights.ptmSuggestions && aiTeacherInsights.ptmSuggestions.length > 0 && (
                            <div>
                              <strong style={{ fontSize: '0.85rem', color: 'var(--portal-accent)' }}>PTM Suggestions:</strong>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginTop: '0.25rem' }}>
                                {aiTeacherInsights.ptmSuggestions.map((st: any) => (
                                  <div key={st.studentId} style={{ backgroundColor: '#fef3c7', border: '1px solid #fde68a', borderRadius: '6px', padding: '0.5rem', fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div style={{ flex: 1, marginRight: '0.5rem' }}>
                                      <strong style={{ color: '#b45309' }}>{st.studentName}</strong>: <span style={{ color: 'var(--portal-text-secondary)' }}>{st.reason}</span>
                                    </div>
                                    <button
                                      type="button"
                                      className="btn btn-outline"
                                      style={{ padding: '0.2rem 0.4rem', fontSize: '0.68rem', backgroundColor: 'white', flexShrink: 0 }}
                                      onClick={() => {
                                        setActiveTab('PTM');
                                        setPtmStudentId(st.studentId);
                                      }}
                                    >
                                      Schedule PTM
                                    </button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div style={{ color: 'var(--portal-text-light)', fontSize: '0.82rem' }}>No AI insights generated yet.</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ──────────────────────────────────────────────────────── */}
          {/* TAB 2: ATTENDANCE                                        */}
          {/* ──────────────────────────────────────────────────────── */}
          {activeTab === 'Attendance' && (
            <div className="animate-fade-in">
              <div className="page-header flex justify-between align-center" style={{ flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--portal-border-light)', paddingBottom: '1.25rem', marginBottom: '1.5rem' }}>
                <div>
                  <h1 className="page-title">Attendance Management</h1>
                  <p className="page-subtitle">Mark and review roster attendance records.</p>
                </div>

                <div className="flex align-center gap-2">
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--portal-text-secondary)' }}>Class Assignment</span>
                  <div className="dropdown-wrapper">
                    <select
                      className="form-input"
                      value={selectedClass}
                      onChange={(e) => setSelectedClass(e.target.value)}
                      style={{ paddingRight: '2rem', cursor: 'pointer' }}
                    >
                      <option value="">— Select Class Section —</option>
                      {teacherClassSections.map(tcs => (
                        <option key={tcs.id} value={tcs.id}>{tcs.class?.name || 'Class'} - {tcs.section?.name || 'Section'} ({tcs.subject?.name || 'Subject'})</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Filters bar */}
              <div className="attendance-filters-bar">
                <div className="attendance-search-wrapper" style={{ position: 'relative' }}>
                  <Search size={16} className="attendance-search-icon" />
                  <input
                    type="text"
                    className="attendance-search-input"
                    placeholder="Search students..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>

                <div className="filter-pills-group">
                  {[
                    { key: 'ALL', label: 'All Students' },
                    { key: 'P', label: 'Present' },
                    { key: 'A', label: 'Absent' },
                    { key: 'L', label: 'Late' },
                    { key: 'PENDING', label: 'Pending' }
                  ].map(pill => (
                    <button
                      key={pill.key}
                      type="button"
                      className={`filter-badge-pill ${statusFilter === pill.key ? 'active' : ''}`}
                      onClick={() => setStatusFilter(pill.key)}
                    >
                      <span>{pill.label}</span>
                      <span className="filter-badge-count">
                        {filterCounts[pill.key as keyof typeof filterCounts]}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="attendance-layout-grid">
                <div className="dashboard-panel">
                  <div className="panel-header" style={{ marginBottom: '1.25rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h3 className="panel-title">Class Roster</h3>
                    <div className="flex align-center gap-2">
                      <button type="button" className="btn btn-outline" style={{ fontSize: '0.75rem', borderColor: '#10b981', color: '#0f766e' }} onClick={() => handleMarkAll('P')}>
                        All Present
                      </button>
                      <button type="button" className="btn btn-outline" style={{ fontSize: '0.75rem', borderColor: '#ef4444', color: '#b91c1c' }} onClick={() => handleMarkAll('A')}>
                        All Absent
                      </button>
                      <button type="button" className="btn btn-outline" style={{ fontSize: '0.75rem' }} onClick={handleResetAll}>
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="premium-roster-list">
                    {filteredStudents.map((student) => {
                      const isExpanded = expandedNoteId === student.id;
                      const hasRisk = student.status === 'A' || student.history.filter((h: string) => h === 'A').length >= 2;

                      return (
                        <div key={student.id} className="student-roster-row" style={{
                          borderLeft: student.status === 'P' ? '4px solid #10b981' : student.status === 'A' ? '4px solid #ef4444' : student.status === 'L' ? '4px solid #f59e0b' : '4px solid var(--portal-border-color)'
                        }}>
                          <div className="student-roster-content">
                            <div className="student-basic-info">
                              <div className="avatar-bubble" style={{ backgroundColor: '#3b82f6', width: 40, height: 40, fontWeight: 'bold' }}>
                                {student.initials}
                              </div>
                              <div className="student-meta">
                                <span className="student-name-text">
                                  {student.name}
                                  {hasRisk && <span style={{ color: '#ef4444', marginLeft: '0.4rem', fontSize: '0.75rem' }} title="Attendance Risk">⚠️</span>}
                                </span>
                                <span className="student-roll-text">Roll No: {student.roll}</span>
                              </div>
                            </div>

                            <div className="flex flex-column gap-1" style={{ minWidth: '120px' }}>
                              <span style={{ fontSize: '0.65rem', color: 'var(--portal-text-light)', fontWeight: 600 }}>HISTORY</span>
                              <div className="student-history-dots">
                                {student.history.map((dayStatus: string, idx: number) => {
                                  const shortStatus = dayStatus === 'Present' || dayStatus === 'P' ? 'P' : 
                                                      dayStatus === 'Absent' || dayStatus === 'A' ? 'A' : 
                                                      dayStatus === 'Late' || dayStatus === 'L' ? 'L' : '?';
                                  return (
                                    <span key={idx} className={`history-dot ${shortStatus}`}>{shortStatus}</span>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="student-status-control">
                              <button type="button" className={`status-btn-pill present ${student.status === 'P' ? 'active' : ''}`} onClick={() => handleStatusChange(student.roll, 'P')}>P</button>
                              <button type="button" className={`status-btn-pill absent ${student.status === 'A' ? 'active' : ''}`} onClick={() => handleStatusChange(student.roll, 'A')}>A</button>
                              <button type="button" className={`status-btn-pill late ${student.status === 'L' ? 'active' : ''}`} onClick={() => handleStatusChange(student.roll, 'L')}>L</button>
                            </div>

                            <div className="student-action-triggers">
                              <button type="button" className={`icon-trigger-btn ${isExpanded ? 'active' : ''}`} onClick={() => setExpandedNoteId(isExpanded ? '' : student.id)}>
                                <MessageSquare size={14} />
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="student-note-expansion">
                              <input
                                type="text"
                                className="note-input-field"
                                placeholder="Sync behavioral remark to parents..."
                                value={attendanceNotes[student.id] || ''}
                                onChange={(e) => setAttendanceNotes(prev => ({ ...prev, [student.id]: e.target.value }))}
                              />
                              <button
                                type="button"
                                className="sync-note-btn"
                                disabled={isSavingNote[student.id] || !(attendanceNotes[student.id] || '').trim()}
                                onClick={() => handleSyncRemark(student.id, attendanceNotes[student.id])}
                              >
                                {isSavingNote[student.id] ? 'Syncing...' : 'Sync to Parent Portal'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex justify-end" style={{ borderTop: '1px solid var(--portal-border-light)', paddingTop: '1.25rem', marginTop: '1.5rem' }}>
                    <button type="button" className="btn btn-primary" onClick={handleSaveAttendance} disabled={isSavingAttendance}>
                      {isSavingAttendance ? 'Saving...' : `Save & Sync Attendance (${markedToday}/${totalStudents})`}
                    </button>
                  </div>
                </div>

                <div className="flex flex-column gap-5">
                  <div className="dashboard-panel">
                    <h3 className="panel-title">Date Selection</h3>
                    <input type="date" className="form-input" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} />
                  </div>

                  <div className="premium-chart-card">
                    <h3 className="panel-title" style={{ fontSize: '0.9rem', marginBottom: '1.25rem' }}>Roster Summary</h3>
                    <div className="svg-donut-container">
                      <svg width="130" height="130" viewBox="0 0 130 130">
                        <circle className="svg-donut-circle-bg" cx="65" cy="65" r="55" />
                        <circle
                          className="svg-donut-circle-fill"
                          cx="65"
                          cy="65"
                          r="55"
                          strokeDasharray="345.57"
                          strokeDashoffset={345.57 - (attendanceRate / 100) * 345.57}
                        />
                      </svg>
                      <div className="donut-inner-text">
                        <span className="donut-percentage-val">{attendanceRate}%</span>
                        <span className="donut-percentage-lbl">Att. Rate</span>
                      </div>
                    </div>
                  </div>

                  <div className="dashboard-panel flex flex-column gap-3">
                    <h3 className="panel-title">Roster Actions</h3>
                    <button type="button" className="btn btn-outline flex align-center justify-between" onClick={handleExportCSV}>
                      <span>Export to CSV Report</span>
                      <Download size={14} />
                    </button>
                  </div>

                  <div className="dashboard-panel flex flex-column gap-3">
                    <h3 className="panel-title">Import Attendance</h3>
                    <p style={{ fontSize: '0.75rem', color: 'var(--portal-text-secondary)', margin: 0 }}>
                      Upload Excel/CSV file containing student roll/admission numbers and status (P/A/L).
                    </p>
                    <label className="btn btn-outline flex align-center justify-between" style={{ cursor: 'pointer' }}>
                      <span>Select Excel / CSV File</span>
                      <input 
                        type="file" 
                        accept=".csv,.xlsx,.xls" 
                        style={{ display: 'none' }} 
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const activeTCS = teacherClassSections.find(t => t.id === selectedClass);
                            if (!activeTCS) {
                              showFeedback('Please select a class section first.');
                              return;
                            }
                            
                            const parsed = await parseSpreadsheet(file, 'attendance');
                            if (parsed.length === 0) {
                              showFeedback('No valid records found in spreadsheet.');
                              return;
                            }

                            const csvText = parsed.map(row => `${row.rollOrAdm},${row.value}`).join('\n');

                            const res = await api.post('/api/teacher/attendance/excel-upload', {
                              sectionId: activeTCS.sectionId,
                              date: selectedDate,
                              csvText: csvText
                            });
                            showFeedback(res.data.message || `Attendance parsed successfully. Marked ${parsed.length} students.`);
                            
                            // Reload student roster
                            api.get('/api/teacher/students', {
                              params: {
                                classId: activeTCS.classId,
                                sectionId: activeTCS.sectionId,
                                date: selectedDate
                              }
                            }).then(res2 => setStudents(res2.data.data || []));
                          } catch (err: any) {
                            console.error(err);
                            showFeedback(err.response?.data?.message || 'Failed to parse or upload attendance file.');
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ──────────────────────────────────────────────────────── */}
          {/* TAB 3: MARKS                                             */}
          {/* ──────────────────────────────────────────────────────── */}
          {activeTab === 'Marks' && (() => {
            const selExam = exams.find((e: any) => `${e.id}` === selectedExamId);
            const maxM = selExam?.maxMarks || 100;
            const scored = students.filter(s => examMarksMap[s.id] !== undefined);
            const scores = scored.map(s => examMarksMap[s.id]);
            const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
            const hi = scores.length ? Math.max(...scores) : 0;
            const lo = scores.length ? Math.min(...scores) : 0;
            const passes = scores.filter(s => (s / maxM) * 100 >= 33).length;
            const topSt = scored.find(s => examMarksMap[s.id] === hi);

            const filtered = students.filter(s =>
              s.name?.toLowerCase().includes(marksSearchQuery.toLowerCase()) ||
              `${s.roll}`.includes(marksSearchQuery)
            );

            return (
              <div className="animate-fade-in flex flex-column gap-4">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid var(--portal-border-light)', paddingBottom: '1.25rem' }}>
                  <div>
                    <h1 className="page-title">Exam Gradebook Manager</h1>
                    <p className="page-subtitle">Publish student marks and grades for scheduled examinations.</p>
                  </div>
                  <button type="button" className="btn btn-primary" onClick={handlePublishExamResults} disabled={isPublishingExamResults}>
                    {isPublishingExamResults ? 'Publishing...' : 'Publish Exam Results'}
                  </button>
                </div>

                <div style={{ background: 'var(--portal-primary-light)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--portal-border-color)', display: 'flex', gap: '1rem', alignItems: 'center' }}>
                  <strong style={{ fontSize: '0.9rem' }}>Select Examination:</strong>
                  <select 
                    className="form-input" 
                    value={selectedExamId} 
                    onChange={e => { 
                      const exId = e.target.value;
                      setSelectedExamId(exId); 
                      const ex = exams.find((x: any) => `${x.id}` === exId);
                      const initialMarks: Record<string, number> = {};
                      const initialGrades: Record<string, string> = {};
                      if (ex && ex.results) {
                        ex.results.forEach((r: any) => {
                          initialMarks[r.studentId] = r.marks;
                          initialGrades[r.studentId] = r.grade || '';
                        });
                      }
                      setExamMarksMap(initialMarks);
                      setExamGradesMap(initialGrades);
                    }} 
                    style={{ maxWidth: 300 }}
                  >
                    <option value="">— Select Examination —</option>
                    {exams.map((e: any) => (
                      <option key={e.id} value={`${e.id}`}>{e.name} ({e.subject?.name} · {e.class?.name} - {e.section?.name})</option>
                    ))}
                  </select>
                </div>

                {selectedExamId ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '1.5rem', alignItems: 'start' }}>
                    <div className="dashboard-panel flex flex-column gap-3">
                      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                        <input 
                          type="text" 
                          className="form-input" 
                          placeholder="Search student roster..." 
                          value={marksSearchQuery} 
                          onChange={e => setMarksSearchQuery(e.target.value)} 
                          style={{ flex: 1 }}
                        />
                        <label className="btn btn-outline" style={{ cursor: 'pointer', margin: 0, whiteSpace: 'nowrap' }}>
                          <span>Upload Excel Marks</span>
                          <input 
                            type="file" 
                            accept=".csv,.xlsx,.xls" 
                            style={{ display: 'none' }} 
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const parsed = await parseSpreadsheet(file, 'marks');
                                if (parsed.length === 0) {
                                  showFeedback('No valid records found in spreadsheet.');
                                  return;
                                }
                                
                                const csvText = parsed.map(row => `${row.rollOrAdm},${row.value}`).join('\n');
                                const res = await api.post(`/api/teacher/exams/${selectedExamId}/results/excel-upload`, {
                                  csvText: csvText
                                });
                                showFeedback(res.data.message || `Marks parsed and uploaded successfully! Loaded ${parsed.length} students.`);
                                
                                // Reload exams list so that we can grab the updated exam.results
                                const examsRes = await api.get('/api/teacher/exams');
                                const updatedExams = examsRes.data.data || [];
                                setExams(updatedExams);
                                const updatedExam = updatedExams.find((x: any) => x.id === selectedExamId);
                                if (updatedExam) {
                                  const initialMarks: Record<string, number> = {};
                                  const initialGrades: Record<string, string> = {};
                                  updatedExam.results?.forEach((r: any) => {
                                    initialMarks[r.studentId] = r.marks;
                                    initialGrades[r.studentId] = r.grade || '';
                                  });
                                  setExamMarksMap(initialMarks);
                                  setExamGradesMap(initialGrades);
                                }
                              } catch (err: any) {
                                console.error(err);
                                showFeedback(err.response?.data?.message || 'Failed to parse or upload marks file.');
                              }
                            }}
                          />
                        </label>
                      </div>
                      
                      <div className="premium-roster-list">
                        {filtered.map(st => (
                          <div key={st.id} style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.75rem', borderBottom: '1px solid var(--portal-border-light)' }}>
                            <div style={{ flex: 1 }}>
                              <strong style={{ display: 'block', fontSize: '0.85rem' }}>{st.name}</strong>
                              <span style={{ fontSize: '0.72rem', color: 'var(--portal-text-light)' }}>Roll No: {st.rollNumber}</span>
                            </div>

                            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                              <div className="form-group" style={{ margin: 0 }}>
                                <input
                                  type="number"
                                  className="form-input"
                                  placeholder="Marks"
                                  min={0}
                                  max={maxM}
                                  value={examMarksMap[st.id] ?? ''}
                                  onChange={e => handleExamGradeChange(st.id, e.target.value, undefined)}
                                  style={{ width: 80, textAlign: 'center', padding: '0.45rem' }}
                                />
                              </div>
                              <div className="form-group" style={{ margin: 0 }}>
                                <input
                                  type="text"
                                  className="form-input"
                                  placeholder="Grade"
                                  value={examGradesMap[st.id] ?? ''}
                                  onChange={e => handleExamGradeChange(st.id, undefined, e.target.value)}
                                  style={{ width: 70, textAlign: 'center', padding: '0.45rem' }}
                                />
                              </div>
                              <span style={{ fontSize: '0.75rem', color: 'var(--portal-text-light)', alignSelf: 'center' }}>/{maxM}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-column gap-4">
                      {topSt && (
                        <div style={{ background: 'linear-gradient(135deg, #1e293b, #0f172a)', padding: '1.25rem', borderRadius: '12px', color: 'white' }}>
                          <span style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Top Performer</span>
                          <h4 style={{ color: 'white', margin: '0.25rem 0' }}>{topSt.name}</h4>
                          <span style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--portal-accent)' }}>{hi} / {maxM}</span>
                        </div>
                      )}

                      <div className="dashboard-panel">
                        <h4 style={{ margin: '0 0 0.5rem 0' }}>Metrics overview</h4>
                        <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          <div className="flex justify-between"><span>Class Avg:</span> <strong>{avg}</strong></div>
                          <div className="flex justify-between"><span>Highest Score:</span> <strong>{hi}</strong></div>
                          <div className="flex justify-between"><span>Lowest Score:</span> <strong>{lo}</strong></div>
                          <div className="flex justify-between"><span>Pass Rate:</span> <strong>{scored.length ? Math.round((passes / scored.length) * 100) : 0}%</strong></div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--portal-text-secondary)' }}>Select an examination to view and edit student marks.</div>
                )}
              </div>
            );
          })()}

          {/* ──────────────────────────────────────────────────────── */}
          {/* TAB 4: ASSIGNMENTS                                       */}
          {/* ──────────────────────────────────────────────────────── */}
          {activeTab === 'Assignments' && (
            <div className="animate-fade-in dashboard-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--portal-border-color)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
                <h3 className="panel-title" style={{ margin: 0 }}>Assignments Control</h3>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="button" className={`btn ${assignmentTab === 'list' ? 'btn-primary' : 'btn-outline'}`} onClick={() => { setAssignmentTab('list'); setEditingAssignmentId(null); }}>Assignments List</button>
                  <button type="button" className={`btn ${assignmentTab === 'create' ? 'btn-primary' : 'btn-outline'}`} onClick={() => {
                    setEditingAssignmentId(null); setAssignmentTitle(''); setAssignmentDesc(''); setAssignmentDueDate(''); setAssignmentFileUrl(''); setAssignmentType('HOMEWORK'); setAssignmentTab('create');
                  }}>Create Assignment</button>
                  <button type="button" className={`btn ${assignmentTab === 'grades' ? 'btn-primary' : 'btn-outline'}`} onClick={() => { setAssignmentTab('grades'); setEditingAssignmentId(null); }}>Publish Marks</button>
                </div>
              </div>

              {assignmentTab === 'list' && (
                <div style={{ overflowX: 'auto' }}>
                  <table className="custom-table">
                    <thead>
                      <tr>
                        <th>Title</th>
                        <th>Class</th>
                        <th>Type</th>
                        <th>Max Marks</th>
                        <th>Due Date</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {assignments.map(a => (
                        <tr key={a.id}>
                          <td><strong>{a.title}</strong></td>
                          <td>{a.class.name} - {a.section.name}</td>
                          <td><span className="badge badge-info">{a.type}</span></td>
                          <td>{a.maxMarks}</td>
                          <td>{a.dueDate ? new Date(a.dueDate).toLocaleDateString() : '—'}</td>
                          <td>
                            <div className="flex gap-2">
                              <button type="button" className="btn btn-outline" style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem' }} onClick={() => handleEditAssignmentTrigger(a)}><Edit2 size={12} /></button>
                              <button type="button" className="btn btn-outline" style={{ padding: '0.25rem 0.5rem', fontSize: '0.75rem', borderColor: 'var(--portal-danger)', color: 'var(--portal-danger)' }} onClick={() => handleDeleteAssignment(a.id)}><Trash2 size={12} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {assignments.length === 0 && (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--portal-text-light)' }}>No assignments created yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}

              {assignmentTab === 'create' && (
                <form className="flex flex-column gap-4" onSubmit={handleCreateAssignment}>
                  <div className="form-group">
                    <label>Title</label>
                    <input type="text" className="form-input" placeholder="e.g. Worksheet 1" value={assignmentTitle} onChange={e => setAssignmentTitle(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Description</label>
                    <textarea className="form-input" rows={3} placeholder="Instructions..." value={assignmentDesc} onChange={e => setAssignmentDesc(e.target.value)} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                      <label>Class Assignment Mapping</label>
                      <select className="form-input" value={selectedClass} onChange={e => setSelectedClass(e.target.value)} required>
                        <option value="">— Select Class mapping —</option>
                        {teacherClassSections.map(tcs => (
                          <option key={tcs.id} value={tcs.id}>{tcs.class?.name || 'Class'} - {tcs.section?.name || 'Section'}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Subject</label>
                      <select className="form-input" disabled style={{ backgroundColor: 'var(--portal-bg-app)' }}>
                        <option>{teacherClassSections.find(t => t.id === selectedClass)?.subject?.name || 'Subject mapped auto'}</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                      <label>Due Date</label>
                      <input type="date" className="form-input" value={assignmentDueDate} onChange={e => setAssignmentDueDate(e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label>Assignment Type</label>
                      <select className="form-input" value={assignmentType} onChange={e => setAssignmentType(e.target.value)}>
                        <option value="HOMEWORK">Homework</option>
                        <option value="QUIZ">Quiz</option>
                        <option value="PROJECT">Project</option>
                        <option value="MIDTERM">Midterm</option>
                        <option value="FINAL">Final</option>
                      </select>
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                      <label>Maximum Marks</label>
                      <input type="number" className="form-input" value={assignmentMaxMarks} onChange={e => setAssignmentMaxMarks(e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label>Attachment (PDF/Link)</label>
                      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                        <button type="button" className={`btn ${assignmentUploadMode === 'LINK' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setAssignmentUploadMode('LINK')} style={{ flex: 1, padding: '0.4rem', fontSize: '0.8rem' }}>Paste Link</button>
                        <button type="button" className={`btn ${assignmentUploadMode === 'FILE' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setAssignmentUploadMode('FILE')} style={{ flex: 1, padding: '0.4rem', fontSize: '0.8rem' }}>Upload PDF</button>
                      </div>
                      {assignmentUploadMode === 'LINK' ? (
                        <input type="text" className="form-input" placeholder="e.g. https://school-portal.com/work.pdf" value={assignmentFileUrl} onChange={e => setAssignmentFileUrl(e.target.value)} />
                      ) : (
                        <div>
                          <input type="file" accept="application/pdf" className="form-input" onChange={handleAssignmentUpload} disabled={isUploadingAssignment} />
                          {isUploadingAssignment && <small style={{ color: 'var(--portal-primary)', display: 'block', marginTop: '0.5rem' }}>Uploading...</small>}
                          {assignmentFileUrl && assignmentUploadMode === 'FILE' && !isUploadingAssignment && <small style={{ color: 'var(--portal-success)', display: 'block', marginTop: '0.5rem' }}>File ready!</small>}
                        </div>
                      )}
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>{editingAssignmentId ? 'Save Assignment Changes' : 'Publish Assignment'}</button>
                </form>
              )}

              {assignmentTab === 'grades' && (() => {
                const selAssignment = dashboardData?.assignments?.find((a: any) => `${a.id}` === selectedAssignmentId);
                const maxM = selAssignment?.maxMarks || 100;
                const scored = students.filter(s => marksMap[s.id] !== undefined);
                const scores = scored.map(s => marksMap[s.id]);
                const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
                const hi = scores.length ? Math.max(...scores) : 0;
                const lo = scores.length ? Math.min(...scores) : 0;
                const passes = scores.filter(s => (s / maxM) * 100 >= 33).length;
                const topSt = scored.find(s => marksMap[s.id] === hi);

                const filtered = students.filter(s =>
                  s.name?.toLowerCase().includes(marksSearchQuery.toLowerCase()) ||
                  `${s.roll}`.includes(marksSearchQuery)
                );

                return (
                  <div className="flex flex-column gap-4 animate-fade-in">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '0.5rem' }}>
                      <h4 style={{ margin: 0 }}>Assignment Gradebook</h4>
                      <button type="button" className="btn btn-primary" onClick={handleSyncGrades} disabled={isSyncingGrades}>
                        {isSyncingGrades ? 'Syncing...' : 'Sync Gradebook'}
                      </button>
                    </div>

                    <div style={{ background: 'var(--portal-primary-light)', padding: '1rem', borderRadius: '12px', border: '1px solid var(--portal-border-color)', display: 'flex', gap: '1rem', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.9rem' }}>Assignment Selection:</strong>
                      <select 
                        className="form-input" 
                        value={selectedAssignmentId} 
                        onChange={e => { 
                          const assId = e.target.value;
                          setSelectedAssignmentId(assId); 
                          const ass = dashboardData?.assignments?.find((a: any) => `${a.id}` === assId);
                          const initialMap: Record<string, number> = {};
                          if (ass && ass.marks) {
                            ass.marks.forEach((m: any) => {
                              initialMap[m.studentId] = m.score;
                            });
                          }
                          setMarksMap(initialMap);
                        }} 
                        style={{ maxWidth: 300 }}
                      >
                        <option value="">— Select Assignment —</option>
                        {dashboardData?.assignments?.map((a: any) => (
                          <option key={a.id} value={`${a.id}`}>{a.title} ({a.maxMarks || 100} Marks)</option>
                        ))}
                      </select>
                    </div>

                    {selectedAssignmentId ? (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: '1.5rem', alignItems: 'start' }}>
                        <div className="dashboard-panel flex flex-column gap-3">
                          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                            <input 
                              type="text" 
                              className="form-input" 
                              placeholder="Search student roster..." 
                              value={marksSearchQuery} 
                              onChange={e => setMarksSearchQuery(e.target.value)} 
                              style={{ flex: 1 }}
                            />
                            <label className="btn btn-outline" style={{ cursor: 'pointer', margin: 0, whiteSpace: 'nowrap' }}>
                              <span>Upload Excel Marks</span>
                              <input 
                                type="file" 
                                accept=".csv,.xlsx,.xls" 
                                style={{ display: 'none' }} 
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const parsed = await parseSpreadsheet(file, 'marks');
                                    if (parsed.length === 0) {
                                      showFeedback('No valid records found in spreadsheet.');
                                      return;
                                    }
                                    
                                    let matchedCount = 0;
                                    const newMarksMap = { ...marksMap };
                                    parsed.forEach(row => {
                                      const student = students.find(s => 
                                        s.roll?.toLowerCase().trim() === row.rollOrAdm.toLowerCase().trim() ||
                                        s.admissionNumber?.toLowerCase().trim() === row.rollOrAdm.toLowerCase().trim() ||
                                        s.name?.toLowerCase().trim() === row.name.toLowerCase().trim()
                                      );
                                      if (student) {
                                        const val = parseFloat(row.value);
                                        if (!isNaN(val)) {
                                          newMarksMap[student.id] = val;
                                          matchedCount++;
                                        }
                                      }
                                    });
                                    
                                    setMarksMap(newMarksMap);
                                    showFeedback(`Loaded spreadsheet: matched ${matchedCount} of ${parsed.length} student grades.`);
                                  } catch (err: any) {
                                    console.error(err);
                                    showFeedback('Failed to parse spreadsheet file.');
                                  }
                                }}
                              />
                            </label>
                          </div>
                          
                          <div className="premium-roster-list">
                            {filtered.map(st => {
                              const hasScore = marksMap[st.id] !== undefined;
                              const score = marksMap[st.id] || 0;
                              const info = getGradeInfo(score, maxM);

                              return (
                                <div key={st.id} style={{ display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.75rem', borderBottom: '1px solid var(--portal-border-light)' }}>
                                  <div style={{ flex: 1 }}>
                                    <strong style={{ display: 'block', fontSize: '0.85rem' }}>{st.name}</strong>
                                    <span style={{ fontSize: '0.72rem', color: 'var(--portal-text-light)' }}>Roll No: {st.rollNumber}</span>
                                  </div>

                                  {hasScore && (
                                    <span className="badge" style={{ backgroundColor: info.bg, color: info.color }}>{info.grade}</span>
                                  )}

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                    <input
                                      type="number"
                                      className="form-input"
                                      min={0}
                                      max={maxM}
                                      value={marksMap[st.id] ?? ''}
                                      onChange={e => handleGradeChange(st.id, e.target.value)}
                                      style={{ width: 75, textAlign: 'center', padding: '0.45rem' }}
                                    />
                                    <span style={{ fontSize: '0.75rem', color: 'var(--portal-text-light)' }}>/{maxM}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex flex-column gap-4">
                          {topSt && (
                            <div style={{ background: 'linear-gradient(135deg, #1e293b, #0f172a)', padding: '1.25rem', borderRadius: '12px', color: 'white' }}>
                              <span style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Top Performer</span>
                              <h4 style={{ color: 'white', margin: '0.25rem 0' }}>{topSt.name}</h4>
                              <span style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--portal-accent)' }}>{hi} / {maxM}</span>
                            </div>
                          )}

                          <div className="dashboard-panel">
                            <h4 style={{ margin: '0 0 0.5rem 0' }}>Metrics overview</h4>
                            <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                              <div className="flex justify-between"><span>Class Avg:</span> <strong>{avg}</strong></div>
                              <div className="flex justify-between"><span>Highest Score:</span> <strong>{hi}</strong></div>
                              <div className="flex justify-between"><span>Lowest Score:</span> <strong>{lo}</strong></div>
                              <div className="flex justify-between"><span>Pass Rate:</span> <strong>{scored.length ? Math.round((passes / scored.length) * 100) : 0}%</strong></div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--portal-text-secondary)' }}>Select an assignment to view and edit student marks.</div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}


          {/* ──────────────────────────────────────────────────────── */}
          {/* TAB 5: EXAMINATION                                       */}
          {/* ──────────────────────────────────────────────────────── */}
          {activeTab === 'Examination' && (
            <div className="animate-fade-in dashboard-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--portal-border-color)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
                <h3 className="panel-title" style={{ margin: 0 }}>Examinations Control Panel</h3>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="button" className={`btn ${examTab === 'list' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setExamTab('list')}>Exam Schedules</button>
                  <button type="button" className={`btn ${examTab === 'create' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setExamTab('create')}>Schedule Exam</button>
                </div>
              </div>

              {examTab === 'list' && (
                <div className="flex flex-column gap-4">
                  <div style={{ display: 'flex', justifyContent: 'flex-start', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontSize: '0.85rem', color: 'var(--portal-text-secondary)', fontWeight: 500 }}>Filter by Name:</span>
                      <select
                        className="form-control"
                        style={{ width: 'auto', padding: '0.4rem 2rem 0.4rem 0.8rem', background: 'var(--portal-bg-app)' }}
                        value={selectedListExamName}
                        onChange={(e) => setSelectedListExamName(e.target.value)}
                      >
                        <option value="All">All Exams</option>
                        {Array.from(new Set(exams.map((e: any) => e.name).filter(Boolean))).map((name: any) => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table className="custom-table">
                      <thead>
                        <tr>
                          <th>Exam Name</th>
                          <th>Subject</th>
                          <th>Class Section</th>
                          <th>Exam Date</th>
                          <th>Max Marks</th>
                          <th>Syllabus</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {exams.filter(e => selectedListExamName === 'All' || e.name === selectedListExamName).map(e => (
                          <tr key={e.id}>
                          <td><strong>{e.name}</strong></td>
                          <td>{e.subject.name}</td>
                          <td>{e.class.name} - {e.section.name}</td>
                          <td>{e.examDate ? new Date(e.examDate).toLocaleDateString() : '—'}</td>
                          <td>{e.maxMarks}</td>
                          <td>
                            {e.syllabusText ? (
                              <span style={{ color: 'var(--portal-text-secondary)', fontSize: '0.8rem' }}>[Text Added]</span>
                            ) : e.syllabusUrl ? (
                              <a href={e.syllabusUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--portal-accent)', textDecoration: 'underline' }}>View PDF</a>
                            ) : (
                              <span style={{ color: 'var(--portal-text-light)' }}>None</span>
                            )}
                          </td>
                          <td>
                            <div className="flex gap-2">
                              <button 
                                type="button" 
                                className="btn btn-outline" 
                                style={{ fontSize: '0.72rem', padding: '0.3rem 0.6rem', cursor: 'pointer', margin: 0 }}
                                onClick={async () => {
                                  const text = prompt('Enter syllabus text for this exam:');
                                  if (text) {
                                    try {
                                      await api.put(`/api/teacher/exams/${e.id}/syllabus`, { syllabusText: text });
                                      showFeedback('Syllabus text uploaded successfully!');
                                      const res = await api.get('/api/teacher/exams');
                                      setExams(res.data.data || []);
                                    } catch (err) {
                                      console.error(err);
                                      showFeedback('Failed to upload syllabus.');
                                    }
                                  }
                                }}
                              >
                                Text
                              </button>
                              <label className="btn btn-outline" style={{ fontSize: '0.72rem', padding: '0.3rem 0.6rem', cursor: 'pointer', margin: 0 }}>
                                PDF
                                <input type="file" accept="application/pdf" style={{ display: 'none' }} onChange={async (ev) => {
                                  const file = ev.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const reader = new FileReader();
                                    reader.onload = async (readEvt) => {
                                      const base64 = (readEvt.target?.result as string)?.split(',')[1];
                                      if (!base64) return;
                                      const uploadRes = await api.post('/api/teacher/upload', {
                                        fileName: file.name,
                                        fileType: file.type,
                                        fileData: base64
                                      });
                                      const syllUrl = uploadRes.data.data?.fileUrl;
                                      if (syllUrl) {
                                        await api.put(`/api/teacher/exams/${e.id}/syllabus`, { syllabusUrl: syllUrl });
                                        showFeedback('Syllabus PDF uploaded successfully!');
                                        const res = await api.get('/api/teacher/exams');
                                        setExams(res.data.data || []);
                                      }
                                    };
                                    reader.readAsDataURL(file);
                                  } catch (err) {
                                    console.error(err);
                                    showFeedback('Failed to upload syllabus PDF.');
                                  }
                                }} />
                              </label>
                              <button type="button" className="btn btn-outline" style={{ fontSize: '0.72rem', padding: '0.3rem 0.6rem', borderColor: 'var(--portal-danger)', color: 'var(--portal-danger)' }} onClick={() => handleDeleteExam(e.id)}><Trash2 size={12} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {exams.length === 0 && (
                        <tr>
                          <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--portal-text-light)' }}>No examinations scheduled yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                </div>
              )}

              {examTab === 'create' && (
                <form className="flex flex-column gap-4" onSubmit={handleCreateExam}>
                  <div className="form-group">
                    <label>Exam Name / Term</label>
                    <input type="text" className="form-input" placeholder="e.g. Midterm Assessment" value={newExamName} onChange={e => setNewExamName(e.target.value)} required />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                      <label>Class Section Assignment</label>
                      <select className="form-input" value={selectedClass} onChange={e => setSelectedClass(e.target.value)} required>
                        <option value="">— Select Class mapping —</option>
                        {teacherClassSections.map(tcs => (
                          <option key={tcs.id} value={tcs.id}>{tcs.class?.name || 'Class'} - {tcs.section?.name || 'Section'}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Date Scheduled</label>
                      <input type="date" className="form-input" value={newExamDate} onChange={e => setNewExamDate(e.target.value)} required />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                      <label>Max Marks</label>
                      <input type="number" className="form-input" value={newExamMaxMarks} onChange={e => setNewExamMaxMarks(e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label>Syllabus PDF Upload</label>
                      <div className="flex gap-2 align-center">
                        <input type="file" accept="application/pdf" className="form-input" onChange={handleSyllabusUpload} />
                        {uploadingSyllabus && <span style={{ fontSize: '0.8rem', color: 'var(--portal-accent)' }}>Uploading...</span>}
                      </div>
                      {newExamSyllabusUrl && <span style={{ fontSize: '0.75rem', color: 'var(--portal-success)' }}>PDF saved: {newExamSyllabusUrl}</span>}
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>Schedule Examination</button>
                </form>
              )}



            </div>
          )}

          {/* ──────────────────────────────────────────────────────── */}
          {/* TAB 6: REMARKS                                           */}
          {/* ──────────────────────────────────────────────────────── */}
          {activeTab === 'Remarks' && (
            <div className="animate-fade-in flex flex-column gap-5">
              <div className="dashboard-panel">
                <h3 className="panel-title">Add Teacher Remark</h3>
                <form className="flex flex-column gap-4" onSubmit={handleLogRemark}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                      <label>Class Assignment</label>
                      <select className="form-input" value={selectedClass} onChange={e => setSelectedClass(e.target.value)} required>
                        <option value="">— Select Class Section —</option>
                        {teacherClassSections.map(tcs => (
                          <option key={tcs.id} value={tcs.id}>{tcs.class?.name || 'Class'} - {tcs.section?.name || 'Section'}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Student Roster</label>
                      <select className="form-input" value={remarkStudentId} onChange={e => setRemarkStudentId(e.target.value)} required>
                        <option value="">— Choose Student —</option>
                        {students.map(st => (
                          <option key={st.id} value={st.id}>{st.name} (Roll: {st.rollNumber}) - {teacherClassSections.find(t => t.id === selectedClass)?.class?.name || 'Class'} {teacherClassSections.find(t => t.id === selectedClass)?.section?.name || 'Section'}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Priority level</label>
                      <select className="form-input" value={remarkPriority} onChange={e => setRemarkPriority(e.target.value)}>
                        <option value="NORMAL">Normal</option>
                        <option value="IMPORTANT">Important</option>
                        <option value="URGENT">Urgent</option>
                      </select>
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Remark note</label>
                    <textarea className="form-input" rows={3} placeholder="Behavioral details..." value={remarkContent} onChange={e => setRemarkContent(e.target.value)} required />
                  </div>
                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                    <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>Log Remark</button>
                    <button 
                      type="button" 
                      className="btn btn-secondary" 
                      onClick={handleGenerateAIRemark} 
                      disabled={isGeneratingRemark}
                      style={{ 
                        width: 'fit-content', 
                        background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                        color: 'white',
                        border: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      {isGeneratingRemark ? 'Drafting...' : '✨ AI Draft'}
                    </button>
                  </div>
                </form>
              </div>

              <div className="dashboard-panel">
                <h3 className="panel-title">Remarks History</h3>
                <div style={{ overflowX: 'auto' }}>
                  <table className="custom-table">
                    <thead>
                      <tr>
                        <th>Student</th>
                        <th>Remark</th>
                        <th>Priority</th>
                        <th>Status</th>
                        <th>Logged Date</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {remarks.map(r => (
                        <tr key={r.id}>
                          <td><strong>{r.student?.name}</strong></td>
                          <td>
                            {editingRemarkId === r.id ? (
                              <textarea 
                                className="form-input" 
                                rows={2} 
                                value={editRemarkContent} 
                                onChange={(e) => setEditRemarkContent(e.target.value)} 
                              />
                            ) : (
                              r.remark
                            )}
                          </td>
                          <td>
                            <span className={`badge ${r.priority === 'URGENT' ? 'badge-danger' : r.priority === 'IMPORTANT' ? 'badge-warning' : 'badge-info'}`}>{r.priority}</span>
                          </td>
                          <td>
                            {r.status === 'DRAFT' ? (
                              <span className="badge badge-warning">Draft</span>
                            ) : (
                              <span className="badge badge-success">Approved</span>
                            )}
                          </td>
                          <td>{r.createdAt ? new Date(r.createdAt).toLocaleDateString() : '—'}</td>
                          <td style={{ display: 'flex', gap: '0.5rem' }}>
                            {r.status === 'DRAFT' && editingRemarkId !== r.id && (
                              <>
                                <button type="button" className="btn btn-outline" style={{ padding: '0.25rem 0.5rem', borderColor: 'var(--portal-primary)', color: 'var(--portal-primary)' }} onClick={() => handleApproveRemark(r.id)}><CheckCircle2 size={12} /></button>
                                <button type="button" className="btn btn-outline" style={{ padding: '0.25rem 0.5rem' }} onClick={() => { setEditingRemarkId(r.id); setEditRemarkContent(r.remark); }}><Edit2 size={12} /></button>
                              </>
                            )}
                            {editingRemarkId === r.id && (
                              <>
                                <button type="button" className="btn btn-primary" style={{ padding: '0.25rem 0.5rem' }} onClick={() => handleSaveRemarkEdit(r.id)}>Save</button>
                                <button type="button" className="btn btn-secondary" style={{ padding: '0.25rem 0.5rem' }} onClick={() => setEditingRemarkId(null)}>Cancel</button>
                              </>
                            )}
                            <button type="button" className="btn btn-outline" style={{ padding: '0.25rem 0.5rem', borderColor: 'var(--portal-danger)', color: 'var(--portal-danger)' }} onClick={() => handleDeleteRemark(r.id)}><Trash2 size={12} /></button>
                          </td>
                        </tr>
                      ))}
                      {remarks.length === 0 && (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: 'var(--portal-text-light)' }}>No behavioral remarks logged yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ──────────────────────────────────────────────────────── */}
          {/* TAB 7: PTM                                               */}
          {/* ──────────────────────────────────────────────────────── */}
          {activeTab === 'PTM' && (
            <div className="animate-fade-in flex flex-column gap-5">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', alignItems: 'start' }}>
                {/* Book meeting */}
                <div className="dashboard-panel">
                  <h3 className="panel-title">Schedule PTM meeting</h3>
                  <form className="flex flex-column gap-4" onSubmit={handleSchedulePtm}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div className="form-group">
                        <label>Class Assignment</label>
                        <select className="form-input" value={selectedClass} onChange={e => setSelectedClass(e.target.value)} required>
                          <option value="">— Select Class Section —</option>
                          {teacherClassSections.map(tcs => (
                            <option key={tcs.id} value={tcs.id}>{tcs.class?.name || 'Class'} - {tcs.section?.name || 'Section'}</option>
                          ))}
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Select Student / Parent</label>
                        <select className="form-input" value={ptmStudentId} onChange={e => setPtmStudentId(e.target.value)} required>
                          <option value="">— Choose parent target —</option>
                          {students.map(st => (
                            <option key={st.id} value={st.id}>Parent of {st.name} - {teacherClassSections.find(t => t.id === selectedClass)?.class?.name || 'Class'} {teacherClassSections.find(t => t.id === selectedClass)?.section?.name || 'Section'}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                      <div className="form-group">
                        <label>Meeting date & time</label>
                        <input type="datetime-local" className="form-input" value={ptmDate} onChange={e => setPtmDate(e.target.value)} required />
                      </div>
                      <div className="form-group">
                        <label>Duration (Minutes)</label>
                        <input type="number" className="form-input" value={ptmDuration} onChange={e => setPtmDuration(Number(e.target.value))} required />
                      </div>
                    </div>
                    <div className="form-group">
                      <label>Meeting agenda notes</label>
                      <textarea className="form-input" rows={2} placeholder="Optional notes..." value={ptmNotes} onChange={e => setPtmNotes(e.target.value)} />
                    </div>
                    <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>Send PTM Invitation</button>
                  </form>
                </div>

                {/* Meetings list */}
                <div className="dashboard-panel">
                  <h3 className="panel-title">Meetings Bookings</h3>
                  <div className="flex flex-column gap-3" style={{ maxHeight: '420px', overflowY: 'auto' }}>
                    {ptmBookings.map(b => (
                      <div key={b.id} style={{ padding: '0.8rem 1rem', border: '1px solid var(--portal-border-light)', borderRadius: '10px', backgroundColor: 'var(--portal-bg-card)' }}>
                        <div className="flex justify-between align-center">
                          <strong>{b.parents?.user?.name || 'Parent'}</strong>
                          <span className={`badge ${
                            b.status === 'CONFIRMED' || b.status === 'Accepted' || b.status === 'ACCEPTED'
                              ? 'badge-success'
                              : b.status === 'CANCELLED' || b.status === 'DECLINED' || b.status === 'Declined'
                              ? 'badge-danger'
                              : b.status === 'COMPLETED' || b.status === 'Completed'
                              ? 'badge-info'
                              : 'badge-warning'
                          }`}>
                            {b.status === 'CONFIRMED' ? 'Confirmed' : b.status === 'CANCELLED' ? 'Cancelled' : b.status === 'COMPLETED' ? 'Completed' : b.status}
                          </span>
                        </div>
                        <p style={{ margin: '0.25rem 0', fontSize: '0.78rem', color: 'var(--portal-text-secondary)' }}>
                          Student: {b.students?.name} · Time: {new Date(b.bookingTime).toLocaleString()}
                        </p>
                        {b.notes && <p style={{ margin: '0.2rem 0', fontSize: '0.72rem', fontStyle: 'italic' }}>"{b.notes}"</p>}
                        
                        {b.status === 'PENDING' && (
                          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                            <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.25rem', fontSize: '0.75rem', borderColor: 'var(--portal-success)', color: 'var(--portal-success)' }} onClick={() => handleUpdatePtmStatus(b.id, 'CONFIRMED')}>Accept</button>
                            <button type="button" className="btn btn-outline" style={{ flex: 1, padding: '0.25rem', fontSize: '0.75rem', borderColor: 'var(--portal-danger)', color: 'var(--portal-danger)' }} onClick={() => handleUpdatePtmStatus(b.id, 'CANCELLED')}>Decline</button>
                          </div>
                        )}
                        {(b.status === 'CONFIRMED' || b.status === 'Accepted') && (
                          <button type="button" className="btn btn-primary w-full" style={{ padding: '0.3rem', fontSize: '0.75rem', marginTop: '0.5rem' }} onClick={() => handleUpdatePtmStatus(b.id, 'COMPLETED')}>Mark Completed</button>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem', borderTop: '1px dashed var(--portal-border-light)', paddingTop: '0.5rem' }}>
                          <button 
                            type="button" 
                            style={{ fontSize: '0.72rem', color: 'var(--portal-danger)', display: 'flex', alignItems: 'center', gap: '4px', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }} 
                            onClick={() => handleDeletePtm(b.id)}
                          >
                            <Trash2 size={12} />
                            <span>Cancel / Delete Meeting</span>
                          </button>
                        </div>
                      </div>
                    ))}
                    {ptmBookings.length === 0 && (
                      <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--portal-text-light)' }}>No parent-teacher meetings booked.</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ──────────────────────────────────────────────────────── */}
          {/* TAB 8: NOTIFICATIONS                                     */}
          {/* ──────────────────────────────────────────────────────── */}
          {activeTab === 'Notifications' && (() => {
            const unread = notifications.filter(n => !n.isRead);
            const allNotifications = notifications;
            return (
              <div className="animate-fade-in dashboard-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                  <h3 className="panel-title" style={{ margin: 0 }}>Notifications Inbox</h3>
                  {unread.length > 0 && (
                    <button 
                      type="button" 
                      className="btn btn-outline" 
                      style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
                      onClick={async () => {
                        try {
                          setNotifications(prev => prev.map(item => ({ ...item, isRead: true })));
                          setUnreadCount(0);
                          await api.put('/api/teacher/notifications/read-all');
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
                  {allNotifications.map(n => (
                    <div key={n.id} style={{ display: 'flex', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', padding: '1rem', border: '1px solid var(--portal-border-light)', borderRadius: '12px', background: n.isRead ? 'var(--portal-bg-card)' : 'rgba(180,83,9,0.04)' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: '0.25rem' }}>{n.title}</div>
                        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--portal-text-secondary)' }}>{n.message}</p>
                        <span style={{ fontSize: '0.68rem', color: 'var(--portal-text-light)', display: 'block', marginTop: '0.4rem' }}>{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                      {!n.isRead && (
                        <button 
                          type="button" 
                          className="btn btn-outline" 
                          style={{ padding: '0.35rem 0.65rem', fontSize: '0.72rem', flexShrink: 0 }}
                          onClick={async () => {
                            try {
                              setNotifications(prev => prev.map(item => item.id === n.id ? { ...item, isRead: true } : item));
                              setUnreadCount(prev => Math.max(0, prev - 1));
                              await api.put(`/api/teacher/notifications/${n.id}/read`);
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
                    <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--portal-text-light)' }}>No notifications found.</div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ──────────────────────────────────────────────────────── */}
          {/* TAB 9: COMPLAINTS                                        */}
          {/* ──────────────────────────────────────────────────────── */}
          {activeTab === 'Complaints' && (() => {
            const selectedComplaint = complaints.find(c => c.id === selectedComplaintId);
            return (
              <div className="animate-fade-in">
                <div className="page-header">
                  <h1 className="page-title">Grievance & Complaints</h1>
                  <p className="page-subtitle">Respond to parent grievances and update ticket status.</p>
                </div>

<div className="dashboard-grid" style={{ gridTemplateColumns: '1fr', gap: '1.5rem', marginTop: '1rem' }}>
                  {/* Complaints list */}
                  <div className="dashboard-panel">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                      <h3 className="panel-title" style={{ margin: 0 }}>Active Complaint Tickets</h3>
                    </div>
                    <button 
                      type="button" 
                      className="btn btn-outline flex align-center justify-center gap-2" 
                      style={{ width: '100%', marginBottom: '1rem', borderStyle: 'dashed', fontSize: '0.8rem' }}
                      onClick={() => { setSelectedComplaintId('new_admin_complaint'); }}
                    >
                      <span>+ Raise Complaint to Admin</span>
                    </button>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {complaints.map(c => (
                        <div
                          key={c.id}
                          style={{
                            padding: '1rem',
                            border: '1px solid var(--portal-border-color)',
                            borderRadius: '12px',
                            background: selectedComplaintId === c.id ? 'var(--portal-primary-light)' : 'var(--portal-bg-card)',
                            cursor: 'pointer',
                            position: 'relative'
                          }}
                          onClick={() => setSelectedComplaintId(c.id)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                            <span style={{ fontSize: '0.7rem', color: 'var(--portal-text-light)', fontWeight: 600 }}>
                              TICKET #{c.id.substring(0, 8).toUpperCase()}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span className={`badge badge-${c.status === 'OPEN' ? 'warning' : c.status === 'RESOLVED' ? 'success' : 'info'}`}>
                                {c.status}
                              </span>
                              <button 
                                className="btn btn-outline" 
                                style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', zIndex: 10 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedComplaintId(c.id);
                                }}
                              >
                                Conversation
                              </button>
                            </div>
                          </div>
                          <strong style={{ fontSize: '0.85rem', display: 'block', color: 'var(--portal-text-primary)' }}>
                            {c.subject}
                          </strong>
                          <span style={{ fontSize: '0.75rem', color: 'var(--portal-text-secondary)', display: 'block', marginTop: '0.25rem' }}>
                            {c.parentId ? `Parent: ${c.parent?.user?.name || 'Grievant'}` : `Admin Complaint (Raised by You)`}
                          </span>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem', fontSize: '0.7rem' }}>
                            <span style={{ color: 'var(--portal-text-light)' }}>
                              Priority: <strong style={{ color: c.priority === 'HIGH' ? 'var(--portal-danger)' : c.priority === 'MEDIUM' ? 'var(--portal-warning)' : 'inherit' }}>{c.priority}</strong>
                            </span>
                            <span style={{ color: 'var(--portal-text-light)' }}>
                              {new Date(c.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Raise Complaint Modal */}
                {selectedComplaintId === 'new_admin_complaint' && (
                  <div className="portal-modal-backdrop" style={{ zIndex: 100 }} onClick={() => setSelectedComplaintId(null)}>
                    <div className="portal-modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '600px', width: '90%', padding: '2rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--portal-border-color)', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                        <h3 className="panel-title" style={{ margin: 0 }}>Raise Complaint to Administration</h3>
                        <button className="btn btn-outline" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }} onClick={() => setSelectedComplaintId(null)}>✕</button>
                      </div>
                      <form onSubmit={handleRaiseAdminComplaint} className="flex flex-column gap-4">
                        <div className="form-group">
                          <label>Subject</label>
                          <input 
                            type="text" 
                            className="form-input" 
                            placeholder="E.g., Missing classroom supplies..." 
                            value={newComplaintSubject}
                            onChange={e => setNewComplaintSubject(e.target.value)}
                            required 
                          />
                        </div>
                        <div className="form-group">
                          <label>Priority</label>
                          <select 
                            className="form-input" 
                            value={newComplaintPriority}
                            onChange={e => setNewComplaintPriority(e.target.value)}
                          >
                            <option value="LOW">Low</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="HIGH">High</option>
                          </select>
                        </div>
                        <div className="form-group">
                          <label>Description</label>
                          <textarea 
                            className="form-input" 
                            rows={5} 
                            placeholder="Detail the issue for the administrator..." 
                            value={newComplaintDesc}
                            onChange={e => setNewComplaintDesc(e.target.value)}
                            required 
                          />
                        </div>
                        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
                          <button type="submit" className="btn btn-primary">Submit Complaint</button>
                          <button type="button" className="btn btn-outline" onClick={() => setSelectedComplaintId(null)}>Cancel</button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                {/* Complaint detail thread Modal */}
                {selectedComplaint && (
                  <div className="portal-modal-backdrop" style={{ zIndex: 100 }} onClick={() => setSelectedComplaintId(null)}>
                    <div className="portal-modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '700px', width: '90%', padding: '2rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--portal-border-color)', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                        <div>
                          <h3 className="panel-title" style={{ margin: 0 }}>Grievance Conversation: {selectedComplaint.subject}</h3>
                          <span style={{ fontSize: '0.75rem', color: 'var(--portal-text-secondary)' }}>
                            {selectedComplaint.parentId ? `Raised by Parent: ${selectedComplaint.parent?.user?.name || 'Grievant'}` : `Raised by You to Administration`} on {new Date(selectedComplaint.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          {selectedComplaint.status !== 'RESOLVED' && (
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ fontSize: '0.75rem', borderColor: '#10b981', color: '#0f766e', padding: '0.25rem 0.5rem' }}
                              onClick={() => handleUpdateComplaintStatus(selectedComplaint.id, 'RESOLVED')}
                            >
                              Resolve
                            </button>
                          )}
                          {selectedComplaint.status !== 'CLOSED' && (
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ fontSize: '0.75rem', borderColor: '#6b7280', color: '#4b5563', padding: '0.25rem 0.5rem' }}
                              onClick={() => handleUpdateComplaintStatus(selectedComplaint.id, 'CLOSED')}
                            >
                              Close
                            </button>
                          )}
                          {selectedComplaint.status === 'CLOSED' && (
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ fontSize: '0.75rem', borderColor: 'var(--portal-accent)', color: 'var(--portal-accent)', padding: '0.25rem 0.5rem' }}
                              onClick={() => handleUpdateComplaintStatus(selectedComplaint.id, 'OPEN')}
                            >
                              Reopen
                            </button>
                          )}
                          <button className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }} onClick={() => setSelectedComplaintId(null)}>
                            ✕
                          </button>
                        </div>
                      </div>

                      {/* Description */}
                      <div style={{ padding: '1rem', background: 'var(--portal-bg-app)', border: '1px solid var(--portal-border-color)', borderRadius: '12px', marginBottom: '1rem' }}>
                        <span style={{ fontSize: '0.7rem', color: 'var(--portal-text-light)', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                          INITIAL COMPLAINT DETAILS:
                        </span>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--portal-text-secondary)', lineHeight: 1.5 }}>
                          {selectedComplaint.description}
                        </p>
                      </div>

                      {/* Thread */}
                      <div className="flex flex-column gap-3">
                        <h4 style={{ margin: 0, fontSize: '0.9rem' }}>Response Conversation Thread</h4>
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.75rem',
                            maxHeight: '200px',
                            overflowY: 'auto',
                            border: '1px solid var(--portal-border-color)',
                            padding: '1rem',
                            borderRadius: '12px',
                            background: 'var(--portal-bg-app)'
                          }}
                        >
                          {selectedComplaint.replies?.map((rep: any) => (
                            <div
                              key={rep.id}
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignSelf: rep.user?.role === 'TEACHER' ? 'flex-end' : 'flex-start',
                                maxWidth: '80%',
                                padding: '0.75rem',
                                borderRadius: '12px',
                                background: rep.user?.role === 'TEACHER' ? 'var(--portal-primary-light)' : 'var(--portal-bg-card)',
                                border: '1px solid var(--portal-border-color)'
                              }}
                            >
                              <span style={{ fontSize: '0.65rem', color: 'var(--portal-text-light)', fontWeight: 600, marginBottom: '0.25rem' }}>
                                {rep.user?.name} ({rep.user?.role})
                              </span>
                              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--portal-text-secondary)' }}>
                                {rep.message}
                              </p>
                              <span style={{ fontSize: '0.6rem', color: 'var(--portal-text-light)', alignSelf: 'flex-end', marginTop: '0.25rem' }}>
                                {new Date(rep.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                          ))}
                          {(!selectedComplaint.replies || selectedComplaint.replies.length === 0) && (
                            <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--portal-text-light)', fontSize: '0.8rem' }}>
                              No responses posted in this ticket yet.
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Reply Form */}
                      {selectedComplaint.status !== 'CLOSED' ? (
                        <form onSubmit={handleSendComplaintReply} className="flex gap-2" style={{ marginTop: '1.25rem' }}>
                          <input
                            type="text"
                            className="form-input"
                            style={{ flexGrow: 1 }}
                            placeholder="Write a response reply..."
                            value={complaintReplyText}
                            onChange={e => setComplaintReplyText(e.target.value)}
                            required
                          />
                          <button type="submit" className="btn btn-primary" style={{ padding: '0.5rem 1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span>Send</span>
                            <Send size={14} />
                          </button>
                        </form>
                      ) : (
                        <div style={{ textAlign: 'center', padding: '0.5rem', color: 'var(--portal-text-light)', fontSize: '0.8rem', fontStyle: 'italic', marginTop: '1rem' }}>
                          This complaint is closed. Reopen the ticket to send replies.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* ──────────────────────────────────────────────────────── */}
          {/* TAB 10: SETTINGS                                         */}
          {/* ──────────────────────────────────────────────────────── */}
          {activeTab === 'Settings' && (
            <div className="animate-fade-in flex flex-column gap-5">
              <div className="page-header">
                <h1 className="page-title">Portal Settings</h1>
                <p className="page-subtitle">Manage profile details, theme settings and password configurations.</p>
              </div>

              {/* Sub tabs navigation */}
              <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--portal-border-color)', paddingBottom: '0.75rem' }}>
                <button
                  type="button"
                  className={`btn ${settingsSubTab === 'profile' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setSettingsSubTab('profile')}
                  style={{ fontSize: '0.85rem' }}
                >
                  Profile Details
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

              {/* Settings content conditional rendering */}
              {settingsSubTab === 'profile' && (
                <form onSubmit={handleSaveSettings} style={{ maxWidth: '600px', width: '100%' }}>
                  <div className="dashboard-panel">
                    <h3 className="panel-title">Profile Configuration</h3>
                    <div className="flex flex-column gap-3">
                      <div className="form-group">
                        <label>Full Name</label>
                        <input type="text" className="form-input" value={profileName} onChange={e => setProfileName(e.target.value)} required />
                      </div>
                      <div className="form-group">
                        <label>Designation</label>
                        <input type="text" className="form-input" value={profileDesignation} onChange={e => setProfileDesignation(e.target.value)} />
                      </div>
                      <div className="form-group">
                        <label>Email Address</label>
                        <input type="email" className="form-input" value={profileEmail} onChange={e => setProfileEmail(e.target.value)} required />
                      </div>
                      <div className="form-group">
                        <label>Mobile Number (Exactly 10 digits)</label>
                        <input type="text" className="form-input" value={profilePhone} onChange={e => setProfilePhone(e.target.value)} required />
                      </div>
                      <button type="submit" className="btn btn-primary" style={{ width: 'fit-content', marginTop: '0.5rem' }}>Save Settings</button>
                    </div>
                  </div>
                </form>
              )}

              {settingsSubTab === 'security' && (
                <div className="dashboard-panel" style={{ maxWidth: '600px' }}>
                  <h3 className="panel-title">Change Password</h3>
                  <form onSubmit={handlePasswordChange} className="flex flex-column gap-3">
                    <div className="form-group">
                      <label>New Password</label>
                      <input type="password" className="form-input" placeholder="New Password" value={settingsNewPassword} onChange={e => setSettingsNewPassword(e.target.value)} required />
                    </div>
                    <div className="form-group">
                      <label>Confirm Password</label>
                      <input type="password" className="form-input" placeholder="Confirm Password" value={settingsConfirmPassword} onChange={e => setSettingsConfirmPassword(e.target.value)} required />
                    </div>
                    {settingsPassError && <span style={{ color: 'var(--portal-danger)', fontSize: '0.78rem' }}>{settingsPassError}</span>}
                    <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>Update Password</button>
                  </form>
                </div>
              )}


            </div>
          )}


      <FloatingChat userRole="TEACHER" addLog={addLog} />
    </DashboardShell>
  );
}
