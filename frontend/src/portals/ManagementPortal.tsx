import React, { useState } from 'react';
import { useDebounce } from 'use-debounce';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/services/api';
import * as XLSX from 'xlsx';
import DashboardShell from '../components/layout/DashboardShell';
import {
  LayoutDashboard,
  Users,
  UserSquare2,
  TrendingUp,
  Bell,
  Plus,
  Megaphone,
  FileText,
  ActivitySquare,
  Sparkles,
  Activity as Heartbeat,
  Search,
  CheckCircle,
  GraduationCap,
  DollarSign,
  Receipt,
  FileUp,
  MessageSquare,
  Trash2
} from 'lucide-react';

interface ManagementPortalProps {
  user: any;
  onLogout: () => void;
  activityLog: any[];
  addLog: (text: string) => void;
  setStudentsList: React.Dispatch<React.SetStateAction<any[]>>;
}

export default function ManagementPortal({ user, onLogout, activityLog: _activityLog, addLog }: ManagementPortalProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const search = useSearch({ from: '/_authenticated/dashboard' }) as any;
  const activeTab = search.tab || 'Dashboard';
  const setActiveTab = (newTab: string) => {
    navigate({
      search: { ...search, tab: newTab },
    });
  };
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Skeletons / Toast notifications
  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(''), 3000);
  };

  // ────────────────────────────────────────────────────────
  // React Query Fetchers
  // ────────────────────────────────────────────────────────

  // 1. Dashboard Stats
  const { data: dashboardData, isLoading: isDashLoading } = useQuery({
    queryKey: ['adminDashboard'],
    queryFn: async () => {
      const res = await api.get('/api/admin/dashboard');
      return res.data.data;
    },
    refetchInterval: 15000 // Refetch every 15s for live dashboard look
  });

  // 1b. AI School Summary
  const [aiFilterClassId, setAiFilterClassId] = useState('');
  const [aiFilterSectionId, setAiFilterSectionId] = useState('');

  const { data: aiSummaryData, isLoading: isAiSummaryLoading } = useQuery({
    queryKey: ['adminAiSummary', aiFilterClassId, aiFilterSectionId],
    queryFn: async () => {
      const res = await api.get('/api/ai/management/summary', {
        params: {
          classId: aiFilterClassId || undefined,
          sectionId: aiFilterSectionId || undefined,
        }
      });
      return res.data.data;
    },
    staleTime: 60000 // Cache for 1 minute
  });

  // 2. Classes & Sections list (used in modals and filters)
  const { data: classesData } = useQuery({
    queryKey: ['adminClasses'],
    queryFn: async () => {
      const res = await api.get('/api/admin/classes');
      return res.data.data || [];
    }
  });

  // 3. Paginated Students
  const [studentPage, setStudentPage] = useState(1);
  const [studentSearchInput, setStudentSearchInput] = useState('');
  const [studentSearch] = useDebounce(studentSearchInput, 500);
  const [studentClassId, setStudentClassId] = useState('');
  const [studentSectionId, setStudentSectionId] = useState('');

  const { data: studentsData, isLoading: isStudentsLoading } = useQuery({
    queryKey: ['adminStudents', studentPage, studentSearch, studentClassId, studentSectionId],
    queryFn: async () => {
      const res = await api.get('/api/admin/students', {
        params: {
          page: studentPage,
          limit: 8,
          search: studentSearch || undefined,
          classId: studentClassId || undefined,
          sectionId: studentSectionId || undefined
        }
      });
      return res.data.data;
    }
  });

  // 4. Paginated Teachers
  const [teacherPage, setTeacherPage] = useState(1);
  const [teacherSearchInput, setTeacherSearchInput] = useState('');
  const [teacherSearch] = useDebounce(teacherSearchInput, 500);

  const { data: teachersData, isLoading: isTeachersLoading } = useQuery({
    queryKey: ['adminTeachers', teacherPage, teacherSearch],
    queryFn: async () => {
      const res = await api.get('/api/admin/teachers', {
        params: {
          page: teacherPage,
          limit: 8,
          search: teacherSearch || undefined
        }
      });
      return res.data.data;
    }
  });

  // 5. Paginated Parents
  const [parentPage, setParentPage] = useState(1);
  const [parentSearchInput, setParentSearchInput] = useState('');
  const [parentSearch] = useDebounce(parentSearchInput, 500);

  const { data: parentsData, isLoading: isParentsLoading } = useQuery({
    queryKey: ['adminParents', parentPage, parentSearch],
    queryFn: async () => {
      const res = await api.get('/api/admin/parents', {
        params: {
          page: parentPage,
          limit: 8,
          search: parentSearch || undefined
        }
      });
      return res.data.data;
    }
  });

  // 6. Paginated Fees
  const [feesPage, setFeesPage] = useState(1);
  const [feesSearchInput, setFeesSearchInput] = useState('');
  const [feesSearch] = useDebounce(feesSearchInput, 500);
  const [feesStatus, setFeesStatus] = useState('');
  const [feeTab, setFeeTab] = useState<'LEDGERS' | 'HISTORY' | 'DEADLINES'>('LEDGERS');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  
  const [showDeadlineModal, setShowDeadlineModal] = useState(false);
  const [editDeadlineId, setEditDeadlineId] = useState<string>('');
  const [deadlineComponent, setDeadlineComponent] = useState('');
  const [deadlineDate, setDeadlineDate] = useState('');

  const { data: deadlinesData, isLoading: isDeadlinesLoading } = useQuery({
    queryKey: ['adminFeeDeadlines'],
    queryFn: async () => {
      const res = await api.get('/api/admin/fees/deadlines');
      return res.data.data || [];
    }
  });

  const setDeadlineMutation = useMutation({
    mutationFn: async (data: { className: string; feeComponent: string; deadlineDate: string }) => {
      const res = await api.post('/api/admin/fees/deadlines', data);
      return res.data;
    },
    onSuccess: () => {
      setShowDeadlineModal(false);
      setDeadlineComponent('');
      setDeadlineDate('');
      queryClient.invalidateQueries({ queryKey: ['adminFeeDeadlines'] });
      alert('Fee deadline set successfully');
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to set fee deadline');
    }
  });

  const updateDeadlineMutation = useMutation({
    mutationFn: async (data: { id: string; className: string; feeComponent: string; deadlineDate: string }) => {
      const res = await api.put(`/api/admin/fees/deadlines/${data.id}`, {
        className: data.className,
        feeComponent: data.feeComponent,
        deadlineDate: data.deadlineDate
      });
      return res.data;
    },
    onSuccess: () => {
      setShowDeadlineModal(false);
      setEditDeadlineId('');
      setDeadlineComponent('');
      setDeadlineDate('');
      queryClient.invalidateQueries({ queryKey: ['adminFeeDeadlines'] });
      alert('Fee deadline updated successfully');
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to update fee deadline');
    }
  });

  const { data: feesData, isLoading: isFeesLoading } = useQuery({
    queryKey: ['adminFees', feesPage, feesSearch, feesStatus, selectedClassId],
    queryFn: async () => {
      const res = await api.get('/api/admin/fees', {
        params: {
          page: feesPage,
          limit: 8,
          search: feesSearch || undefined,
          status: feesStatus || undefined,
          classId: selectedClassId || undefined
        }
      });
      return res.data.data;
    }
  });


  // 7. Documents List
  const [docCategory, setDocCategory] = useState('ALL');
  const { data: documentsData, isLoading: isDocsLoading } = useQuery({
    queryKey: ['adminDocuments', docCategory],
    queryFn: async () => {
      const res = await api.get('/api/admin/documents', {
        params: { category: docCategory }
      });
      return res.data.data || [];
    }
  });

  // 8. Announcements History
  const { data: announcementsData, isLoading: isAnnouncementsLoading } = useQuery({
    queryKey: ['adminAnnouncements'],
    queryFn: async () => {
      const res = await api.get('/api/admin/announcements');
      return res.data.data || [];
    }
  });

  // 9. System Activity Logs
  const { data: auditLogsData } = useQuery({
    queryKey: ['adminAuditLogs'],
    queryFn: async () => {
      const res = await api.get('/api/management/audit-logs', {
        params: { limit: 10 }
      });
      return res.data.data?.logs || [];
    },
    refetchInterval: 10000 // Refetch every 10 seconds
  });

  // ────────────────────────────────────────────────────────
  // Modals & Details State
  // ────────────────────────────────────────────────────────
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [showTeacherModal, setShowTeacherModal] = useState(false);
  const [showAnnounceModal, setShowAnnounceModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showReceiptHistoryModal, setShowReceiptHistoryModal] = useState(false);
  const [showConfigureFeeModal, setShowConfigureFeeModal] = useState(false);
  const [configFeeRecord, setConfigFeeRecord] = useState<any>(null);
  const [configBreakdown, setConfigBreakdown] = useState<any[]>([]);
  const [selectedPayItems, setSelectedPayItems] = useState<string[]>([]);

  // Student creation fields
  const [studentFirstName, setStudentFirstName] = useState('');
  const [studentLastName, setStudentLastName] = useState('');
  const [studentRoll, setStudentRoll] = useState('');
  const [studentClassName, setStudentClassName] = useState('');
  const [studentSection, setStudentSection] = useState('');
  const [studentAdmissionNo, setStudentAdmissionNo] = useState('');
  const [studentDob, setStudentDob] = useState('');
  const [studentGender, setStudentGender] = useState('');
  const [studentBloodGroup, setStudentBloodGroup] = useState('');
  const [studentAddress, setStudentAddress] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [fatherEmail, setFatherEmail] = useState('');
  const [fatherPhone, setFatherPhone] = useState('');
  const [studentStatusMsg, setStudentStatusMsg] = useState('');

  // Teacher creation fields
  const [teacherFirstName, setTeacherFirstName] = useState('');
  const [teacherLastName, setTeacherLastName] = useState('');
  const [teacherSubject, setTeacherSubject] = useState('');
  const [teacherEducation, setTeacherEducation] = useState('');
  const [teacherEmail, setTeacherEmail] = useState('');
  const [teacherPhone, setTeacherPhone] = useState('');
  const [teacherEmployeeId, setTeacherEmployeeId] = useState('');
  const [teacherExperience, setTeacherExperience] = useState('');
  const [teacherDesignation, setTeacherDesignation] = useState('');
  const [teacherSections, setTeacherSections] = useState<{ cls: string; sec: string }[]>([{ cls: '', sec: '' }]);
  const [teacherStatusMsg, setTeacherStatusMsg] = useState('');

  // Announcement inputs
  const [announceTitle, setAnnounceTitle] = useState('');
  const [announceContent, setAnnounceContent] = useState('');
  const [announceTarget, setAnnounceTarget] = useState('ALL');
  
  // Settings State


  const isActiveTabLoading = 
    (activeTab === 'Dashboard' && isDashLoading && !dashboardData) ||
    (activeTab === 'Student Management' && isStudentsLoading && !studentsData) ||
    (activeTab === 'Teacher Management' && isTeachersLoading && !teachersData) ||
    (activeTab === 'Parent Management' && isParentsLoading && !parentsData) ||
    (activeTab === 'Fee Management' && isFeesLoading && !feesData) ||
    (activeTab === 'Communication Control Center' && isAnnouncementsLoading && !announcementsData) ||
    (activeTab === 'Documents' && isDocsLoading && !documentsData);
  
  const [announceClassId, setAnnounceClassId] = useState('');
  const [announceSectionId, setAnnounceSectionId] = useState('');

  // Payment inputs
  const [selectedFeeRecord, setSelectedFeeRecord] = useState<any>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('CASH');

  // Detail Modal views
  const [selectedStudentDetail, setSelectedStudentDetail] = useState<any>(null);
  const [studentDetailTab, setStudentDetailTab] = useState<'profile' | 'fees'>('profile');
  const [selectedTeacherDetail, setSelectedTeacherDetail] = useState<any>(null);

  // Document upload inputs
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCategory, setUploadCategory] = useState('CIRCULAR');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadFile, setUploadFile] = useState<{ name: string; type: string; data: string } | null>(null);



  // Timetable State hooks
  const [teacherDetailTab, setTeacherDetailTab] = useState<'profile' | 'timetable'>('profile');
  const [teacherTimetable, setTeacherTimetable] = useState<any[]>([]);
  const [newTimetableMappingId, setNewTimetableMappingId] = useState('');
  const [newTimetableDay, setNewTimetableDay] = useState('MONDAY');
  const [newTimetableStart, setNewTimetableStart] = useState('09:00');
  const [newTimetableEnd, setNewTimetableEnd] = useState('10:00');
  const [newTimetableRoom, setNewTimetableRoom] = useState('');

  // Complaints State hooks
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const [complaintReplyText, setComplaintReplyText] = useState('');

  React.useEffect(() => {
    if (selectedTeacherDetail) {
      // Set default class mapping selection if teacher has class sections
      if (selectedTeacherDetail.teacher_class_sections?.length > 0) {
        setNewTimetableMappingId(selectedTeacherDetail.teacher_class_sections[0].id);
      } else {
        setNewTimetableMappingId('');
      }
      
      if (teacherDetailTab === 'timetable') {
        api.get(`/api/admin/teachers/${selectedTeacherDetail.id}/timetable`)
          .then(res => setTeacherTimetable(res.data.data))
          .catch(err => console.error(err));
      }
    }
  }, [selectedTeacherDetail, teacherDetailTab]);

  // ────────────────────────────────────────────────────────
  // Mutations (TanStack Query)
  // ────────────────────────────────────────────────────────

  // Create Student
  const createStudentMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post('/api/admin/students', data);
      return res.data.data;
    },
    onSuccess: (student) => {
      queryClient.invalidateQueries({ queryKey: ['adminStudents'] });
      queryClient.invalidateQueries({ queryKey: ['adminDashboard'] });
      addLog(`Enrolled student ${student.name} in ${student.classes?.name || ''}`);
      showFeedback('Student enrolled successfully!');
      setShowStudentModal(false);
      setStudentStatusMsg('');
    },
    onError: (err: any) => {
      setStudentStatusMsg(`❌ ${err.response?.data?.message || err.message}`);
    }
  });

  // Create Teacher
  const createTeacherMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post('/api/admin/teachers', data);
      return res.data.data;
    },
    onSuccess: (teacher) => {
      queryClient.invalidateQueries({ queryKey: ['adminTeachers'] });
      queryClient.invalidateQueries({ queryKey: ['adminDashboard'] });
      addLog(`Added teacher ${teacher.user?.name}`);
      showFeedback('Teacher account created successfully!');
      setShowTeacherModal(false);
      setTeacherStatusMsg('');
    },
    onError: (err: any) => {
      setTeacherStatusMsg(`❌ ${err.response?.data?.message || err.message}`);
    }
  });

  // Delete Student
  const deleteStudentMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/api/admin/students/${id}`);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminStudents'] });
      queryClient.invalidateQueries({ queryKey: ['adminDashboard'] });
      addLog(`Deleted a student record.`);
      showFeedback('Student record deleted successfully!');
    },
    onError: (err: any) => {
      alert(`Error deleting student: ${err.response?.data?.message || err.message}`);
    }
  });

  // Delete Teacher
  const deleteTeacherMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/api/admin/teachers/${id}`);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminTeachers'] });
      queryClient.invalidateQueries({ queryKey: ['adminDashboard'] });
      addLog(`Deleted a teacher record.`);
      showFeedback('Teacher record deleted successfully!');
    },
    onError: (err: any) => {
      alert(`Error deleting teacher: ${err.response?.data?.message || err.message}`);
    }
  });

  // Create Announcement
  const createAnnouncementMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post('/api/admin/announcements', data);
      return res.data.data;
    },
    onSuccess: (announcement) => {
      queryClient.invalidateQueries({ queryKey: ['adminAnnouncements'] });
      queryClient.invalidateQueries({ queryKey: ['adminDashboard'] });
      addLog(`Dispatched announcement: "${announcement.title}"`);
      showFeedback('Announcement dispatched successfully!');
      setShowAnnounceModal(false);
      setAnnounceTitle('');
      setAnnounceContent('');
    },
    onError: (err: any) => {
      alert(`Error broadcasting announcement: ${err.response?.data?.message || err.message}`);
    }
  });

  // Record Payment
  const recordPaymentMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post('/api/admin/payments', data);
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminFees'] });
      queryClient.invalidateQueries({ queryKey: ['adminDashboard'] });
      queryClient.invalidateQueries({ queryKey: ['adminStudents'] });
      showFeedback('Fee payment recorded successfully!');
      setShowPaymentModal(false);
      setPayAmount('');
    },
    onError: (err: any) => {
      alert(`Error recording payment: ${err.response?.data?.message || err.message}`);
    }
  });

  // Upload Document
  const uploadDocMutation = useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post('/api/admin/documents', data);
      return res.data.data;
    },
    onSuccess: (doc) => {
      queryClient.invalidateQueries({ queryKey: ['adminDocuments'] });
      addLog(`Uploaded circular: ${doc.title}`);
      showFeedback('Document uploaded successfully!');
      setUploadTitle('');
      setUploadDescription('');
      setUploadFile(null);
    },
    onError: (err: any) => {
      alert(`Error uploading document: ${err.response?.data?.message || err.message}`);
    }
  });

  const deleteDocMutation = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/admin/documents/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminDocuments'] });
      showFeedback('Document deleted successfully!');
    },
    onError: (err: any) => {
      alert(`Error deleting document: ${err.response?.data?.message || err.message}`);
    }
  });

  const updateFeeStructureMutation = useMutation({
    mutationFn: async (data: { feeId: string; breakdown: any[] }) => {
      const res = await api.put(`/api/admin/fees/${data.feeId}`, { breakdown: data.breakdown });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminFees'] });
      queryClient.invalidateQueries({ queryKey: ['adminDashboard'] });
      showFeedback('Fee structure updated successfully!');
      setShowConfigureFeeModal(false);
    },
    onError: (err: any) => {
      alert(`Error updating fee structure: ${err.response?.data?.message || err.message}`);
    }
  });

  // Complaints query & mutations
  const { data: complaintsData } = useQuery({
    queryKey: ['adminComplaints'],
    queryFn: async () => {
      const res = await api.get('/api/admin/complaints');
      return res.data.data || [];
    }
  });

  const adminReplyMutation = useMutation({
    mutationFn: async (data: { complaintId: string; message: string }) => {
      const res = await api.post(`/api/admin/complaints/${data.complaintId}/replies`, {
        message: data.message
      });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminComplaints'] });
      setComplaintReplyText('');
      showFeedback('Reply posted successfully!');
    },
    onError: (err: any) => {
      alert(`Failed to send reply: ${err.response?.data?.message || err.message}`);
    }
  });

  const adminUpdateStatusMutation = useMutation({
    mutationFn: async (data: { complaintId: string; status: string }) => {
      const res = await api.put(`/api/admin/complaints/${data.complaintId}/status`, {
        status: data.status
      });
      return res.data.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminComplaints'] });
      showFeedback('Complaint ticket status updated!');
    },
    onError: (err: any) => {
      alert(`Failed to update status: ${err.response?.data?.message || err.message}`);
    }
  });

  // ────────────────────────────────────────────────────────
  // Handlers & Helpers
  // ────────────────────────────────────────────────────────

  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = `${studentFirstName.trim()} ${studentLastName.trim()}`.trim();
    if (!fullName || !studentClassName.trim() || !studentSection.trim() || !studentRoll.trim() || !studentAdmissionNo.trim() || !fatherName.trim() || !fatherEmail.trim() || !fatherPhone.trim()) {
      setStudentStatusMsg('❌ Please fill in all required fields (*).');
      return;
    }

    if (!/^ADM\d{4,8}$/.test(studentAdmissionNo.trim())) {
      setStudentStatusMsg('❌ Admission number must start with ADM followed by 4 to 8 digits (e.g. ADM1234).');
      return;
    }

    if (!/^[A-Z]?\d{1,4}$/.test(studentRoll.trim())) {
      setStudentStatusMsg('❌ Roll number must be optionally one uppercase letter followed by 1 to 4 digits (e.g. 12 or R101).');
      return;
    }

    if (!/^\d{10}$/.test(fatherPhone.trim())) {
      setStudentStatusMsg('❌ Mobile phone number must be exactly 10 digits.');
      return;
    }

    createStudentMutation.mutate({
      name: fullName,
      rollNumber: studentRoll.trim(),
      admissionNumber: studentAdmissionNo.trim(),
      dob: studentDob || undefined,
      gender: studentGender || undefined,
      bloodGroup: studentBloodGroup || undefined,
      address: studentAddress || undefined,
      className: studentClassName.trim(),
      sectionName: studentSection.trim(),
      parentName: fatherName.trim(),
      parentEmail: fatherEmail.trim(),
      parentPhone: fatherPhone.trim()
    });
  };

  const handleTeacherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = `${teacherFirstName.trim()} ${teacherLastName.trim()}`.trim();
    const cleanClasses = teacherSections
      .map(s => ({
        className: s.cls.trim(),
        sectionName: s.sec.trim()
      }))
      .filter(s => s.className && s.sectionName);

    if (!fullName || !teacherEmail.trim() || !teacherEmployeeId.trim() || !teacherSubject.trim() || !teacherPhone.trim() || cleanClasses.length === 0) {
      setTeacherStatusMsg('❌ Please fill in all required fields (*) and add at least one class assignment.');
      return;
    }

    if (!/^\d{10}$/.test(teacherPhone.trim())) {
      setTeacherStatusMsg('❌ Teacher Phone number must be exactly 10 digits.');
      return;
    }

    createTeacherMutation.mutate({
      name: fullName,
      email: teacherEmail.trim(),
      phone: teacherPhone.trim(),
      employeeId: teacherEmployeeId.trim(),
      qualification: teacherEducation || undefined,
      experience: teacherExperience || undefined,
      designation: teacherDesignation || undefined,
      subjectName: teacherSubject.trim(),
      classes: cleanClasses
    });
  };

  const handleAnnounceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!announceTitle.trim() || !announceContent.trim()) return;

    createAnnouncementMutation.mutate({
      title: announceTitle.trim(),
      content: announceContent.trim(),
      targetType: announceTarget,
      classId: announceClassId || undefined,
      sectionId: announceSectionId || undefined
    });
  };

  const handleConfigureFeeClick = (fee: any) => {
    setConfigFeeRecord(fee);
    let breakdown: any[] = [];
    if (fee.breakdown) {
      try {
        breakdown = JSON.parse(fee.breakdown);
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
    
    // Ensure Transportation Fee is always present even in parsed data if missing
    if (!breakdown.some((b: any) => /transport/i.test(b.name))) {
      breakdown.push({ name: "Transportation Fee", amount: 0, paid: 0 });
    }
    
    setConfigBreakdown(breakdown);
    setShowConfigureFeeModal(true);
  };

  const handleConfigureFeeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!configFeeRecord) return;
    
    // For safety, cap paid amounts at their new configured limits
    const cleanedBreakdown = configBreakdown.map((item) => ({
      name: item.name,
      amount: Number(item.amount),
      paid: Math.min(item.paid || 0, Number(item.amount))
    }));

    updateFeeStructureMutation.mutate({
      feeId: configFeeRecord.id,
      breakdown: cleanedBreakdown
    });
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPayItems.length === 0 || !selectedFeeRecord) {
      alert("Please select at least one component to pay.");
      return;
    }

    recordPaymentMutation.mutate({
      feeId: selectedFeeRecord.id,
      amount: Number(payAmount),
      paymentMode: payMode,
      paidItems: selectedPayItems
    });
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const processFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64Data = (reader.result as string).split(',')[1];
      setUploadFile({
        name: file.name,
        type: file.type,
        data: base64Data
      });
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadTitle.trim() || !uploadFile) return;

    uploadDocMutation.mutate({
      title: uploadTitle.trim(),
      category: uploadCategory,
      description: uploadDescription || undefined,
      fileName: uploadFile.name,
      fileType: uploadFile.type,
      fileData: uploadFile.data
    });
  };



  // ────────────────────────────────────────────────────────
  // JSX Render Helpers
  // ────────────────────────────────────────────────────────

  const renderDashboard = () => {
    const stats = dashboardData?.stats || {
      totalStudents: 0,
      totalTeachers: 0,
      totalParents: 0,
      totalCollectedFees: 0,
      totalPendingFees: 0,
      notificationsCount: 0
    };

    const recentStudents = dashboardData?.recentStudents || [];
    const recentAnnouncements = dashboardData?.recentAnnouncements || [];

    return (
      <div className="animate-fade-in">
        <div className="quick-actions" style={{ display: 'flex', gap: '1rem', marginBottom: '2rem' }}>
          <button className="btn btn-primary flex align-center gap-2" onClick={() => {
            setStudentFirstName(''); setStudentLastName(''); setStudentRoll(''); setStudentClassName(''); setStudentSection(''); setStudentAdmissionNo(''); setStudentDob(''); setStudentGender(''); setStudentBloodGroup(''); setStudentAddress(''); setFatherName(''); setFatherEmail(''); setFatherPhone(''); setStudentStatusMsg('');
            setShowStudentModal(true);
          }}>
            <Plus size={16} /> Enroll Student
          </button>
          <button className="btn btn-secondary flex align-center gap-2" onClick={() => {
            setTeacherFirstName(''); setTeacherLastName(''); setTeacherSubject(''); setTeacherEducation(''); setTeacherEmail(''); setTeacherPhone(''); setTeacherEmployeeId(''); setTeacherExperience(''); setTeacherDesignation(''); setTeacherSections([{ cls: '', sec: '' }]); setTeacherStatusMsg('');
            setShowTeacherModal(true);
          }}>
            <Plus size={16} /> Add Teacher
          </button>
          <button className="btn btn-outline flex align-center gap-2" onClick={() => setShowAnnounceModal(true)} style={{ borderColor: 'var(--portal-accent)', color: 'var(--portal-accent)' }}>
            <Megaphone size={16} /> Broadcast Notice
          </button>
        </div>

        {/* AI Overview Panel */}
        <div className="dashboard-panel" style={{ marginBottom: '2rem', borderLeft: '4px solid var(--portal-accent)' }}>
          <h3 className="panel-title flex align-center gap-2">
            <Sparkles size={16} style={{ color: 'var(--portal-accent)' }} />
            AI School Overview
          </h3>
          <div style={{ marginTop: '1rem', fontSize: '0.95rem', lineHeight: '1.6', color: 'var(--portal-text-secondary)' }}>
            {isAiSummaryLoading ? (
              <div className="skeleton-line w-3/4"></div>
            ) : (
              <p>{aiSummaryData?.summary || 'No summary available.'}</p>
            )}
          </div>
        </div>

        <div className="page-header">
          <h1 className="page-title">Management Dashboard</h1>
          <p className="page-subtitle">Welcome back, Administrator. Daily operations overview.</p>
        </div>

        {isDashLoading ? (
          <div style={{ padding: '4rem', textRendering: 'optimizeLegibility', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>
            <Heartbeat size={40} className="animate-pulse" style={{ margin: '0 auto 1rem', color: 'var(--portal-accent)' }} />
            Loading operational dashboard stats...
          </div>
        ) : (
          <>
            <div className="metrics-grid">
              <div className="metric-card">
                <div className="metric-header">
                  <span>Total Students</span>
                  <div className="metric-icon-wrapper">
                    <GraduationCap size={16} />
                  </div>
                </div>
                <div className="metric-value">{stats.totalStudents.toLocaleString()}</div>
                <div className="metric-subtext"><span className="trend-up">↑ 2.4%</span> enrolled</div>
              </div>

              <div className="metric-card">
                <div className="metric-header">
                  <span>Total Teachers</span>
                  <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-success-bg)', color: 'var(--portal-success-text)' }}>
                    <UserSquare2 size={16} />
                  </div>
                </div>
                <div className="metric-value">{stats.totalTeachers.toLocaleString()}</div>
                <div className="metric-subtext"><span style={{ color: 'var(--portal-success-text)', fontWeight: 600 }}>Active</span> staff</div>
              </div>

              <div className="metric-card">
                <div className="metric-header">
                  <span>Total Parents</span>
                  <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-primary-light)', color: 'var(--portal-primary)' }}>
                    <Users size={16} />
                  </div>
                </div>
                <div className="metric-value">{stats.totalParents.toLocaleString()}</div>
                <div className="metric-subtext"><span className="trend-up">↑ 1.1%</span> families</div>
              </div>

              <div className="metric-card">
                <div className="metric-header">
                  <span>Fees Collection</span>
                  <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-warning-bg)', color: 'var(--portal-warning-text)' }}>
                    <DollarSign size={16} />
                  </div>
                </div>
                <div className="metric-value">₹{stats.totalCollectedFees.toLocaleString()}</div>
                <div className="metric-subtext">Collected this term</div>
              </div>

              <div className="metric-card">
                <div className="metric-header">
                  <span>Pending Fees</span>
                  <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-danger-bg)', color: 'var(--portal-danger-text)' }}>
                    <Receipt size={16} />
                  </div>
                </div>
                <div className="metric-value">₹{stats.totalPendingFees.toLocaleString()}</div>
                <div className="metric-subtext" style={{ color: 'var(--portal-danger-text)' }}>Outstanding balance</div>
              </div>

              <div className="metric-card">
                <div className="metric-header">
                  <span>Notices Sent</span>
                  <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--portal-accent-purple-bg)', color: 'var(--portal-accent-purple-text)' }}>
                    <Bell size={16} />
                  </div>
                </div>
                <div className="metric-value">{stats.notificationsCount}</div>
                <div className="metric-subtext">Broadcast history</div>
              </div>
            </div>

            <div className="dashboard-grid">
              <div className="flex flex-column gap-6">
                {/* Roster students */}
                <div className="dashboard-panel">
                  <div className="panel-header">
                    <h3 className="panel-title">Recently Enrolled Students</h3>
                    <button className="panel-link" onClick={() => setActiveTab('Student Management')}>View All</button>
                  </div>
                  <div className="table-container">
                    <table className="custom-table">
                      <thead>
                        <tr>
                          <th>Roll #</th>
                          <th>Student Name</th>
                          <th>Class/Section</th>
                          <th>Parent Info</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recentStudents.map((s: any) => (
                          <tr key={s.id} onClick={() => { setSelectedStudentDetail(s); setStudentDetailTab('profile'); }} style={{ cursor: 'pointer' }}>
                            <td style={{ fontWeight: 700, color: 'var(--portal-accent)' }}>{s.rollNumber || 'N/A'}</td>
                            <td style={{ fontWeight: 600 }}>{s.name}</td>
                            <td>{s.classes?.name || ''} - {s.sections?.name || ''}</td>
                            <td>{s.parent?.user?.name || 'Unassigned'}</td>
                          </tr>
                        ))}
                        {recentStudents.length === 0 && (
                          <tr>
                            <td colSpan={4} style={{ textAlign: 'center', padding: '2rem', color: 'var(--portal-text-light)' }}>
                              No students enrolled yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Grid 2 column */}
                <div className="grid grid-2 gap-4" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <div className="dashboard-panel">
                    <div className="panel-header">
                      <h3 className="panel-title">
                        <Megaphone size={16} style={{ color: 'var(--portal-accent)' }} />
                        <span>Recent Announcements</span>
                      </h3>
                      <button className="panel-link" onClick={() => setActiveTab('Communication Control Center')}>History</button>
                    </div>
                    <div className="flex flex-column gap-2" style={{ maxHeight: '180px', overflowY: 'auto' }}>
                      {recentAnnouncements.slice(0, 3).map((ann: any) => (
                        <div key={ann.id} style={{ padding: '0.65rem 0.85rem', backgroundColor: '#fafafa', borderRadius: '8px', border: '1px solid #f0f0f0', fontSize: '0.78rem' }}>
                          <strong style={{ display: 'block', color: 'var(--portal-text-primary)' }}>{ann.title}</strong>
                          <p style={{ margin: '0.2rem 0', color: 'var(--portal-text-secondary)' }}>{ann.content.substring(0, 100)}...</p>
                          <span style={{ fontSize: '0.65rem', color: 'var(--portal-text-light)' }}>
                            To: {ann.targetType} • {new Date(ann.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      ))}
                      {recentAnnouncements.length === 0 && (
                        <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--portal-text-light)' }}>No announcements sent yet.</div>
                      )}
                    </div>
                  </div>

                  <div className="dashboard-panel">
                    <div className="panel-header">
                      <h3 className="panel-title">
                        <TrendingUp size={16} style={{ color: 'var(--portal-success-text)' }} />
                        <span>System Activity Logs</span>
                      </h3>
                    </div>
                    <div className="activity-feed flex flex-column gap-2" style={{ maxHeight: '180px', overflowY: 'auto' }}>
                      {auditLogsData && auditLogsData.length > 0 ? (
                        auditLogsData.map((log: any) => (
                          <div key={log.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.78rem', borderBottom: '1px solid #f9f9f9', paddingBottom: '0.4rem' }}>
                            <div style={{ color: 'var(--portal-accent)' }}><TrendingUp size={14} /></div>
                            <div style={{ flex: 1 }}>
                              <p style={{ margin: 0, fontWeight: 500 }}>{log.user?.name} {log.action} {log.entity}</p>
                              <span style={{ fontSize: '0.65rem', color: 'var(--portal-text-light)' }}>{new Date(log.timestamp).toLocaleString()}</span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--portal-text-light)' }}>No activity logs yet.</div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-column gap-4">
                <div className="dashboard-panel" style={{
                  backgroundColor: 'var(--portal-primary)',
                  color: '#ffffff',
                  backgroundImage: 'linear-gradient(135deg, var(--portal-primary) 0%, #000 100%)',
                  boxShadow: 'var(--portal-shadow-premium)'
                }}>
                  <div className="panel-header" style={{ borderBottom: '1px solid rgba(255,255,255,0.15)', paddingBottom: '0.75rem' }}>
                    <h3 className="panel-title" style={{ color: '#ffffff', fontSize: '0.95rem' }}>
                      <Sparkles size={16} />
                      <span>Administrative AI Console</span>
                    </h3>
                  </div>
                  <div>
                    <h4 style={{ color: '#ffffff', fontSize: '1.25rem', marginBottom: '0.75rem', fontWeight: 600 }}>
                      Avg Student Attendance is at <span style={{ color: '#fbbf24', fontWeight: 'bold' }}>{aiSummaryData?.monitoring?.attendanceOverview?.averageRate || 0}%</span>
                    </h4>
                    <p style={{ fontSize: '0.8rem', opacity: 0.7, marginBottom: '1.25rem' }}>
                      AI Agent has compiled term progress analysis models for {aiSummaryData?.monitoring?.attendanceOverview?.totalStudents || 0} enrolled students automatically.
                    </p>
                    <button className="btn btn-block" style={{ backgroundColor: '#ffffff', color: 'var(--portal-primary)', padding: '0.65rem', fontWeight: 'bold' }} onClick={() => showFeedback('Running deep sentiment analytics...')}>
                      Refresh Analytics
                    </button>
                  </div>
                </div>

              </div>
            </div>
          </>
        )}
      </div>
    );
  };

  // CSV Export for Students
  const handleExportStudentsCSV = async () => {
    try {
      showFeedback('Fetching all students for export...');
      // Fetch all students without pagination
      const res = await api.get('/api/admin/students', {
        params: {
          limit: 10000,
          search: studentSearch || undefined,
          classId: studentClassId || undefined,
          sectionId: studentSectionId || undefined
        }
      });
      const allStudents = res.data.data.data || [];
      if (allStudents.length === 0) {
        showFeedback('No students found to export.');
        return;
      }

      const headers = ['Roll Number', 'Admission No', 'Student Name', 'Class', 'Section', 'Gender', 'Status', 'Guardian Name', 'Guardian Phone', 'Guardian Email'];
      const rows = allStudents.map((s: any) => [
        s.rollNumber || '',
        s.admissionNumber || '',
        s.name,
        s.classes?.name || '',
        s.sections?.name || '',
        s.gender || '',
        s.status || '',
        s.parent?.user?.name || '',
        s.parent?.user?.phoneNumber || s.parent?.phone || '',
        s.parent?.user?.email || ''
      ]);

      const csvContent = [
        headers.join(','),
        ...rows.map((r: any) => r.map((val: any) => `"${String(val).replace(/"/g, '""')}"`).join(','))
      ].join('\n');

      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Students_Export_${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showFeedback('Export successful!');
    } catch (err) {
      console.error(err);
      showFeedback('Failed to export students.');
    }
  };

  const handleImportStudentsExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showFeedback('Importing students spreadsheet...');
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<any>(worksheet);
        
        if (rows.length === 0) {
          showFeedback('No data found in spreadsheet.');
          return;
        }

        const mappedStudents = rows.map((row: any) => {
          const findVal = (keys: string[]) => {
            const foundKey = Object.keys(row).find(k => keys.includes(k.toLowerCase().trim()));
            return foundKey ? row[foundKey] : undefined;
          };

          return {
            name: findVal(['student name', 'name', 'studentname']),
            rollNumber: findVal(['roll number', 'roll', 'rollno', 'rollnumber']),
            admissionNumber: findVal(['admission number', 'admissionno', 'admno', 'admissionnumber']),
            dob: findVal(['date of birth', 'dob', 'birthdate']),
            gender: findVal(['gender', 'sex']),
            bloodGroup: findVal(['blood group', 'bloodgroup', 'blood']),
            address: findVal(['address', 'location']),
            className: findVal(['class name', 'class', 'classname']),
            sectionName: findVal(['section name', 'section', 'sectionname']),
            parentName: findVal(['parent name', 'guardian name', 'parentname']),
            parentEmail: findVal(['parent email', 'guardian email', 'parentemail']),
            parentPhone: findVal(['parent phone', 'guardian phone', 'parentphone']),
          };
        });

        const res = await api.post('/api/admin/students/bulk-enroll', { students: mappedStudents });
        const { successes, failures } = res.data.data || { successes: [], failures: [] };
        
        if (failures.length > 0) {
          console.warn('Bulk import errors:', failures);
          showFeedback(`Import done: ${successes.length} success, ${failures.length} failed. Check console.`);
        } else {
          showFeedback(`Successfully enrolled all ${successes.length} students!`);
        }
        
        queryClient.invalidateQueries({ queryKey: ['adminStudents'] });
      } catch (err: any) {
        console.error(err);
        showFeedback(err.response?.data?.message || 'Failed to import student spreadsheet.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleImportTeachersExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showFeedback('Importing teachers spreadsheet...');
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rows = XLSX.utils.sheet_to_json<any>(worksheet);

        if (rows.length === 0) {
          showFeedback('No data found in spreadsheet.');
          return;
        }

        const mappedTeachers = rows.map((row: any) => {
          const findVal = (keys: string[]) => {
            const foundKey = Object.keys(row).find(k => keys.includes(k.toLowerCase().trim()));
            return foundKey ? row[foundKey] : undefined;
          };

          return {
            name: findVal(['teacher name', 'name', 'teachername']),
            email: findVal(['email', 'teacher email', 'teacheremail']),
            phone: findVal(['phone', 'phone number', 'phonenumber']),
            employeeId: findVal(['employee id', 'empid', 'employeeid']),
            qualification: findVal(['qualification', 'degree']),
            experience: findVal(['experience', 'years of experience']),
            designation: findVal(['designation', 'role']),
            subjectName: findVal(['subject name', 'subject', 'subjectname']),
            classes: findVal(['classes', 'teaching classes', 'assignments']),
          };
        });

        const res = await api.post('/api/admin/teachers/bulk-enroll', { teachers: mappedTeachers });
        const { successes, failures } = res.data.data || { successes: [], failures: [] };

        if (failures.length > 0) {
          console.warn('Bulk import errors:', failures);
          showFeedback(`Import done: ${successes.length} success, ${failures.length} failed. Check console.`);
        } else {
          showFeedback(`Successfully enrolled all ${successes.length} teachers!`);
        }

        queryClient.invalidateQueries({ queryKey: ['adminTeachers'] });
      } catch (err: any) {
        console.error(err);
        showFeedback(err.response?.data?.message || 'Failed to import teacher spreadsheet.');
      }
    };
    reader.readAsArrayBuffer(file);
  };


  const renderStudentManagement = () => {
    const students = studentsData?.data || [];
    const pagination = studentsData?.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 };

    return (
      <div className="animate-fade-in">
        <div className="page-header" style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <div>
              <h1 className="page-title">Student Management</h1>
              <p className="page-subtitle">Roster of enrolled students and linked parent profiles.</p>
            </div>
            <div className="flex align-center gap-3">
              <button type="button" className="btn btn-outline flex align-center gap-2" onClick={handleExportStudentsCSV}>
                Export CSV
              </button>
              <label className="btn btn-outline flex align-center gap-2" style={{ cursor: 'pointer', margin: 0 }}>
                <FileUp size={16} /> Import Excel
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  style={{ display: 'none' }}
                  onChange={handleImportStudentsExcel}
                />
              </label>
              <button className="btn btn-primary flex align-center gap-2" onClick={() => {
                setStudentFirstName(''); setStudentLastName(''); setStudentRoll(''); setStudentClassName(''); setStudentSection(''); setStudentAdmissionNo(''); setStudentDob(''); setStudentGender(''); setStudentBloodGroup(''); setStudentAddress(''); setFatherName(''); setFatherEmail(''); setFatherPhone(''); setStudentStatusMsg('');
                setShowStudentModal(true);
              }}>
                <Plus size={16} /> Enroll Student
              </button>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: '280px' }}>
            <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--portal-text-light)' }} />
            <input
              type="text"
              className="form-input"
              placeholder="Search by name, roll #, adm #..."
              value={studentSearchInput}
              onChange={(e) => { setStudentSearchInput(e.target.value); setStudentPage(1); }}
              style={{ paddingLeft: '2.25rem' }}
            />
          </div>

          <select className="form-input" style={{ width: '180px' }} value={studentClassId} onChange={(e) => { setStudentClassId(e.target.value); setStudentSectionId(''); setStudentPage(1); }}>
            <option value="">All Classes</option>
            {classesData?.map((c: any) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>

          {studentClassId && (
            <select className="form-input" style={{ width: '150px' }} value={studentSectionId} onChange={(e) => { setStudentSectionId(e.target.value); setStudentPage(1); }}>
              <option value="">All Sections</option>
              {classesData?.find((c: any) => c.id === studentClassId)?.sections?.map((s: any) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          )}
        </div>

        {/* Table */}
        <div className="dashboard-panel" style={{ padding: 0, overflow: 'hidden' }}>
          {isStudentsLoading ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>Loading roster...</div>
          ) : (
            <div className="table-container">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Roll #</th>
                    <th>Student Name</th>
                    <th>Class</th>
                    <th>Section</th>
                    <th>Parent / Guardian</th>
                    <th>Mobile</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student: any) => (
                    <tr key={student.id}>
                      <td style={{ fontWeight: 700, color: 'var(--portal-accent)' }}>{student.rollNumber || '—'}</td>
                      <td style={{ fontWeight: 600 }}>{student.name}</td>
                      <td>{student.classes?.name || '—'}</td>
                      <td>{student.sections?.name || '—'}</td>
                      <td>{student.parent?.user?.name || '—'}</td>
                      <td>{student.parent?.user?.phoneNumber || student.parent?.phone || '—'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          <button className="panel-link" onClick={() => { setSelectedStudentDetail(student); setStudentDetailTab('profile'); }} style={{ fontWeight: 'bold' }}>
                            View Details
                          </button>
                          <button 
                            className="btn btn-outline" 
                            style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', borderColor: 'var(--portal-error)', color: 'var(--portal-error)' }}
                            onClick={() => {
                              if (window.confirm(`Are you sure you want to delete student ${student.name}?`)) {
                                deleteStudentMutation.mutate(student.id);
                              }
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {students.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '3rem', color: 'var(--portal-text-light)' }}>
                        No students match search filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination footer */}
        {pagination.totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--portal-text-light)' }}>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} students total)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="btn btn-outline" disabled={studentPage === 1} onClick={() => setStudentPage(p => p - 1)} style={{ padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}>Prev</button>
              <button className="btn btn-outline" disabled={studentPage === pagination.totalPages} onClick={() => setStudentPage(p => p + 1)} style={{ padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}>Next</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderTeacherManagement = () => {
    const teachers = teachersData?.data || [];
    const pagination = teachersData?.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 };

    return (
      <div className="animate-fade-in">
        <div className="page-header" style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <div>
              <h1 className="page-title">Teacher Roster</h1>
              <p className="page-subtitle">Profiles, designations, qualifications, and class mappings.</p>
            </div>
            <div className="flex align-center gap-3">
              <label className="btn btn-outline flex align-center gap-2" style={{ cursor: 'pointer', margin: 0 }}>
                <FileUp size={16} /> Import Excel
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  style={{ display: 'none' }}
                  onChange={handleImportTeachersExcel}
                />
              </label>
              <button className="btn btn-primary flex align-center gap-2" onClick={() => {
                setTeacherFirstName(''); setTeacherLastName(''); setTeacherSubject(''); setTeacherEducation(''); setTeacherEmail(''); setTeacherPhone(''); setTeacherEmployeeId(''); setTeacherExperience(''); setTeacherDesignation(''); setTeacherSections([{ cls: '', sec: '' }]); setTeacherStatusMsg('');
                setShowTeacherModal(true);
              }}>
                <Plus size={16} /> Add Teacher
              </button>
            </div>
          </div>
        </div>

        {/* Search */}
        <div style={{ marginBottom: '1.25rem', position: 'relative', maxWidth: '380px' }}>
          <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--portal-text-light)' }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search by name, employee ID, designation..."
            value={teacherSearchInput}
            onChange={(e) => { setTeacherSearchInput(e.target.value); setTeacherPage(1); }}
            style={{ paddingLeft: '2.25rem' }}
          />
        </div>

        {/* Table */}
        <div className="dashboard-panel" style={{ padding: 0, overflow: 'hidden' }}>
          {isTeachersLoading ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>Loading roster...</div>
          ) : (
            <div className="table-container">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Emp ID</th>
                    <th>Teacher Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Designation</th>
                    <th>Subject Taught</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {teachers.map((t: any) => {
                    const uniqueSubjects = Array.from(new Set(t.teacher_class_sections?.map((tcs: any) => tcs.subject?.name).filter(Boolean))).join(', ') || '—';
                    return (
                      <tr key={t.id}>
                        <td style={{ fontWeight: 700, color: 'var(--portal-accent)' }}>{t.employeeId}</td>
                        <td style={{ fontWeight: 600 }}>{t.user?.name}</td>
                        <td style={{ fontSize: '0.8rem' }}>{t.user?.email}</td>
                        <td>{t.user?.phoneNumber || t.phone || '—'}</td>
                        <td>{t.designation || '—'}</td>
                        <td style={{ color: 'var(--portal-text-secondary)', fontWeight: 500 }}>{uniqueSubjects}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <button className="panel-link" onClick={() => { setSelectedTeacherDetail(t); setTeacherDetailTab('profile'); }} style={{ fontWeight: 'bold' }}>
                              View details
                            </button>
                            <button 
                              className="btn btn-outline" 
                              style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', borderColor: 'var(--portal-error)', color: 'var(--portal-error)' }}
                              onClick={() => {
                                if (window.confirm(`Are you sure you want to delete teacher ${t.user?.name}?`)) {
                                  deleteTeacherMutation.mutate(t.id);
                                }
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {teachers.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '3rem', color: 'var(--portal-text-light)' }}>
                        No teachers found matching search query.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination footer */}
        {pagination.totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--portal-text-light)' }}>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} staff members total)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="btn btn-outline" disabled={teacherPage === 1} onClick={() => setTeacherPage(p => p - 1)} style={{ padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}>Prev</button>
              <button className="btn btn-outline" disabled={teacherPage === pagination.totalPages} onClick={() => setTeacherPage(p => p + 1)} style={{ padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}>Next</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderParentManagement = () => {
    const parents = parentsData?.data || [];
    const pagination = parentsData?.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 };

    return (
      <div className="animate-fade-in">
        <div className="page-header" style={{ marginBottom: '1.5rem' }}>
          <h1 className="page-title">Parent Directory</h1>
          <p className="page-subtitle">Guardian profiles, contact directories, and links to enrolled children.</p>
        </div>

        {/* Search */}
        <div style={{ marginBottom: '1.25rem', position: 'relative', maxWidth: '380px' }}>
          <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--portal-text-light)' }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search by name, email, phone..."
            value={parentSearchInput}
            onChange={(e) => { setParentSearchInput(e.target.value); setParentPage(1); }}
            style={{ paddingLeft: '2.25rem' }}
          />
        </div>

        {/* Table */}
        <div className="dashboard-panel" style={{ padding: 0, overflow: 'hidden' }}>
          {isParentsLoading ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>Loading directory...</div>
          ) : (
            <div className="table-container">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Guardian Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Linked Children</th>
                    <th>Enrolled Classes</th>
                  </tr>
                </thead>
                <tbody>
                  {parents.map((p: any) => {
                    const childrenNames = p.students?.map((s: any) => s.name).join(', ') || '—';
                    const childrenClasses = p.students?.map((s: any) => `${s.classes?.name || ''}-${s.sections?.name || ''}`).filter((c: string) => c !== '-').join(', ') || '—';
                    return (
                      <tr key={p.id}>
                        <td style={{ fontWeight: 600 }}>{p.user?.name}</td>
                        <td style={{ fontSize: '0.8rem' }}>{p.user?.email}</td>
                        <td>{p.user?.phoneNumber || p.phone || '—'}</td>
                        <td style={{ color: 'var(--portal-accent)', fontWeight: 500 }}>{childrenNames}</td>
                        <td style={{ color: 'var(--portal-text-secondary)' }}>{childrenClasses}</td>
                      </tr>
                    );
                  })}
                  {parents.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: '3rem', color: 'var(--portal-text-light)' }}>
                        No parent listings found matching filter criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination footer */}
        {pagination.totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--portal-text-light)' }}>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} parent accounts total)
            </span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="btn btn-outline" disabled={parentPage === 1} onClick={() => setParentPage(p => p - 1)} style={{ padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}>Prev</button>
              <button className="btn btn-outline" disabled={parentPage === pagination.totalPages} onClick={() => setParentPage(p => p + 1)} style={{ padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}>Next</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const DeadlineHistoryList = () => {
    if (isDeadlinesLoading) return <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>Loading deadlines...</div>;
    const sorted = [...(deadlinesData || [])].sort((a: any, b: any) => new Date(b.deadlineDate).getTime() - new Date(a.deadlineDate).getTime());
    
    return (
      <div className="table-container">
        <table className="custom-table">
          <thead>
            <tr>
              <th>Fee Component</th>
              <th>Deadline Date</th>
              <th>Last Updated</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((deadline: any) => (
              <tr key={deadline.id}>
                <td style={{ fontWeight: 600 }}>{deadline.feeComponent}</td>
                <td style={{ color: 'var(--portal-danger-text)', fontWeight: 600 }}>
                  {new Date(deadline.deadlineDate).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                </td>
                <td style={{ fontSize: '0.8rem', color: 'var(--portal-text-light)' }}>
                  {new Date(deadline.updatedAt).toLocaleDateString()}
                </td>
                <td>
                  <button 
                    className="btn btn-outline" 
                    style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem' }} 
                    onClick={() => {
                      setEditDeadlineId(deadline.id);
                      setDeadlineComponent(deadline.feeComponent);
                      setDeadlineDate(new Date(deadline.deadlineDate).toISOString().split('T')[0]);
                      setShowDeadlineModal(true);
                    }}
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={4} style={{ textAlign: 'center', padding: '3rem', color: 'var(--portal-text-light)' }}>
                  No fee deadlines configured yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  };

  const renderFeeManagement = () => {
    const fees = feesData?.data || [];
    const stats = feesData?.stats || { totalCollected: 0, totalPending: 0 };
    const pagination = feesData?.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 };
    

    return (
      <div className="animate-fade-in">
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' }}>
          <div>
            <h1 className="page-title">Fee Configuration & Collection</h1>
            <p className="page-subtitle">Track academic payments, record incoming fees, issue receipts, and manage deadlines.</p>
          </div>
          <button className="btn btn-outline" onClick={() => setActiveTab('Documents')} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={16} /> Upload Fee Structure
          </button>
        </div>

        {/* Aggregate stats cards */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
          <div style={{ backgroundColor: 'var(--portal-success-bg)', border: '1px solid var(--portal-border-color)', borderRadius: 'var(--radius-md)', padding: '1.25rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--portal-success-text)', textTransform: 'uppercase' }}>Total Collected</span>
            <h2 style={{ fontSize: '2rem', color: 'var(--portal-success-text)', margin: '0.25rem 0 0', fontWeight: 900 }}>₹{stats.totalCollected.toLocaleString()}</h2>
          </div>
          <div style={{ backgroundColor: 'var(--portal-danger-bg)', border: '1px solid var(--portal-border-color)', borderRadius: 'var(--radius-md)', padding: '1.25rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--portal-danger-text)', textTransform: 'uppercase' }}>Total Pending</span>
            <h2 style={{ fontSize: '2rem', color: 'var(--portal-danger-text)', margin: '0.25rem 0 0', fontWeight: 900 }}>₹{stats.totalPending.toLocaleString()}</h2>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--portal-border-color)', marginBottom: '1.5rem', paddingBottom: '0.5rem' }}>
          <button 
            className={`btn ${feeTab === 'LEDGERS' ? 'btn-primary' : 'btn-ghost'}`} 
            onClick={() => setFeeTab('LEDGERS')}
            style={{ padding: '0.5rem 1rem', borderRadius: 'var(--radius-full)' }}
          >
            Payment History
          </button>
          <button 
            className={`btn ${feeTab === 'DEADLINES' ? 'btn-primary' : 'btn-ghost'}`} 
            onClick={() => setFeeTab('DEADLINES')}
            style={{ padding: '0.5rem 1rem', borderRadius: 'var(--radius-full)' }}
          >
            Manage Deadlines
          </button>
        </div>

        {feeTab === 'LEDGERS' && (
          <div className="animate-fade-in">
            {/* Filters */}
            <div style={{ display: 'flex', gap: '1.25rem', marginBottom: '1.25rem' }}>
              <div style={{ position: 'relative', width: '280px' }}>
                <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--portal-text-light)' }} />
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search by student name..."
                  value={feesSearchInput}
                  onChange={(e) => { setFeesSearchInput(e.target.value); setFeesPage(1); }}
                  style={{ paddingLeft: '2.25rem' }}
                />
              </div>

              <select 
                className="form-input" 
                style={{ width: '180px' }} 
                value={selectedClassId} 
                onChange={(e) => { setSelectedClassId(e.target.value); setFeesPage(1); }}
              >
                <option value="">All Classes</option>
                {classesData?.map((cls: any) => (
                  <option key={cls.id} value={cls.id}>{cls.name}</option>
                ))}
              </select>

              <select className="form-input" style={{ width: '180px' }} value={feesStatus} onChange={(e) => { setFeesStatus(e.target.value); setFeesPage(1); }}>
                <option value="">All Statuses</option>
                <option value="PAID">Paid</option>
                <option value="PENDING">Pending</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
              </select>
            </div>

            {/* Table */}
            <div className="dashboard-panel" style={{ padding: 0, overflow: 'hidden' }}>
              {isFeesLoading ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>Loading ledger...</div>
              ) : (
                <div className="table-container">
                  <table className="custom-table">
                    <thead>
                      <tr>
                        <th>Student Name</th>
                        <th>Class/Section</th>
                        <th>Total Fee</th>
                        <th>Paid Amount</th>
                        <th>Outstanding</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fees.map((fee: any) => (
                        <tr key={fee.id}>
                          <td style={{ fontWeight: 600 }}>{fee.student?.name}</td>
                          <td>{fee.student?.classes?.name || ''} - {fee.student?.sections?.name || ''}</td>
                          <td>₹{fee.totalFee.toLocaleString()}</td>
                          <td style={{ color: 'var(--portal-success-text)', fontWeight: 600 }}>₹{fee.paidAmount.toLocaleString()}</td>
                          <td style={{ color: 'var(--portal-danger-text)', fontWeight: 600 }}>₹{fee.pendingAmount.toLocaleString()}</td>
                          <td>
                            <span className={`badge ${
                              fee.status === 'PAID' ? 'badge-success' :
                              fee.status === 'PARTIALLY_PAID' ? 'badge-warning' : 'badge-danger'
                            }`}>
                              {fee.status}
                            </span>
                          </td>
                          <td className="flex gap-2">
                            {fee.pendingAmount > 0 && (
                              <button className="btn btn-outline" style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem' }} onClick={() => { setSelectedFeeRecord(fee); setSelectedPayItems([]); setPayAmount('0'); setPayMode('CASH'); setShowPaymentModal(true); }}>
                                Record Payment
                              </button>
                            )}
                            <button className="btn btn-outline" style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem', borderColor: 'var(--portal-success)', color: 'var(--portal-success)' }} onClick={() => handleConfigureFeeClick(fee)}>
                              Configure Fee
                            </button>
                          </td>
                        </tr>
                      ))}
                      {fees.length === 0 && (
                        <tr>
                          <td colSpan={7} style={{ textAlign: 'center', padding: '3rem', color: 'var(--portal-text-light)' }}>
                            No fee structures found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Pagination footer */}
            {pagination.totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--portal-text-light)' }}>
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} records total)
                </span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button className="btn btn-outline" disabled={feesPage === 1} onClick={() => setFeesPage(p => p - 1)} style={{ padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}>Prev</button>
                  <button className="btn btn-outline" disabled={feesPage === pagination.totalPages} onClick={() => setFeesPage(p => p + 1)} style={{ padding: '0.25rem 0.75rem', fontSize: '0.78rem' }}>Next</button>
                </div>
              </div>
            )}
          </div>
        )}


        {feeTab === 'DEADLINES' && (
          <div className="animate-fade-in">
            <div className="page-header" style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 className="page-title" style={{ fontSize: '1.25rem' }}>Fee Deadlines</h2>
                <p className="page-subtitle" style={{ fontSize: '0.85rem' }}>Configure deadlines and track automated alerts.</p>
              </div>
              <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                <button className="btn btn-primary" onClick={() => {
                  setEditDeadlineId('');
                  setDeadlineComponent('');
                  setDeadlineDate('');
                  setShowDeadlineModal(true);
                }}>
                  <Bell size={16} style={{ marginRight: '0.5rem' }} /> Set Deadline
                </button>
              </div>
            </div>
            
            <div className="dashboard-panel" style={{ padding: 0, overflow: 'hidden' }}>
               <DeadlineHistoryList />
            </div>
          </div>
        )}

      </div>
    );
  };

  const renderCommunicationControlCenter = () => {
    const announcements = announcementsData || [];

    return (
      <div className="animate-fade-in">
        <div className="page-header" style={{ marginBottom: '2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <div>
              <h1 className="page-title">Broadcast Notice Board</h1>
              <p className="page-subtitle">Send official circulars and notices to Parents, Teachers, or Everyone.</p>
            </div>
            <button className="btn btn-primary flex align-center gap-2" onClick={() => { setAnnounceTitle(''); setAnnounceContent(''); setAnnounceTarget('ALL'); setAnnounceClassId(''); setAnnounceSectionId(''); setShowAnnounceModal(true); }}>
              <Megaphone size={16} /> Compose Broadcast
            </button>
          </div>
        </div>

        <div className="grid grid-2 gap-6" style={{ gridTemplateColumns: '1fr 340px' }}>
          {/* History */}
          <div className="dashboard-panel">
            <h3 className="panel-title">Dispatch Log History</h3>
            {isAnnouncementsLoading ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>Loading history...</div>
            ) : (
              <div className="flex flex-column gap-3" style={{ maxHeight: '550px', overflowY: 'auto' }}>
                {announcements.map((ann: any) => (
                  <div key={ann.id} style={{ display: 'flex', gap: '1rem', padding: '1rem', border: '1px solid var(--portal-border-color)', borderRadius: '8px', backgroundColor: '#fafafa', alignItems: 'flex-start' }}>
                    <div style={{ width: 38, height: 38, borderRadius: '8px', backgroundColor: 'var(--portal-primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Megaphone size={16} style={{ color: 'var(--portal-accent)' }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>{ann.title}</span>
                        <span className="badge badge-purple">{ann.targetType}</span>
                        {ann.class && <span className="badge badge-info">{ann.class.name}</span>}
                      </div>
                      <p style={{ fontSize: '0.8rem', color: 'var(--portal-text-secondary)', margin: 0 }}>{ann.content}</p>
                      <span style={{ display: 'block', fontSize: '0.65rem', color: 'var(--portal-text-light)', marginTop: '0.5rem' }}>
                        By {ann.creator?.name || 'Admin'} • {new Date(ann.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
                {announcements.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--portal-text-light)' }}>
                    No announcements dispatched yet.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderDocuments = () => {
    const documents = documentsData || [];

    return (
      <div className="animate-fade-in">
        <div className="page-header" style={{ marginBottom: '1.5rem' }}>
          <h1 className="page-title">Resource & Circular Vault</h1>
          <p className="page-subtitle">Upload official policy documentation, holiday calendars, and academic guides.</p>
        </div>

        <div className="grid grid-2 gap-6" style={{ gridTemplateColumns: '1fr 360px' }}>
          {/* List panel */}
          <div className="dashboard-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 className="panel-title">Uploaded Vault Assets</h3>
              <select className="form-input" style={{ width: '160px', padding: '0.4rem 0.75rem' }} value={docCategory} onChange={(e) => setDocCategory(e.target.value)}>
                <option value="ALL">All Categories</option>
                <option value="POLICY">Policy Documents</option>
                <option value="CALENDAR">Calendars</option>
                <option value="HOLIDAY">Holiday Notices</option>
                <option value="CIRCULAR">General Circulars</option>
                <option value="PTM">PTM Instructions</option>
                <option value="GENERAL">General Assets</option>
              </select>
            </div>

            {isDocsLoading ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>Loading vault...</div>
            ) : (
              <div className="table-container">
                <table className="custom-table">
                  <thead>
                    <tr>
                      <th>Title</th>
                      <th>Category</th>
                      <th>Uploaded By</th>
                      <th>Upload Date</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.map((doc: any) => (
                      <tr key={doc.id}>
                        <td style={{ fontWeight: 600 }}>{doc.title}</td>
                        <td><span className="badge badge-purple">{doc.category}</span></td>
                        <td>{doc.uploader?.name || 'Admin'}</td>
                        <td>{new Date(doc.createdAt).toLocaleDateString()}</td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <a href={doc.fileUrl?.startsWith('http') ? doc.fileUrl : `${api.defaults.baseURL || ''}${doc.fileUrl}`} target="_blank" rel="noreferrer" className="btn btn-outline" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.7rem', padding: '0.2rem 0.5rem', textDecoration: 'none' }}>
                              <FileText size={12} /> Download
                            </a>
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.7rem', padding: '0.2rem 0.5rem', color: 'var(--portal-danger)', borderColor: 'var(--portal-danger-light)' }}
                              onClick={() => {
                                if (window.confirm(`Are you sure you want to completely delete "${doc.title}"? This will also remove it from the AI's search context.`)) {
                                  deleteDocMutation.mutate(doc.id);
                                }
                              }}
                              disabled={deleteDocMutation.isPending}
                            >
                              <Trash2 size={12} /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {documents.length === 0 && (
                      <tr>
                        <td colSpan={5} style={{ textAlign: 'center', padding: '3rem', color: 'var(--portal-text-light)' }}>
                          No documents uploaded in this category.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Upload panel */}
          <div className="dashboard-panel">
            <h3 className="panel-title"><FileUp size={16} /> Upload New Vault Asset</h3>
            <form onSubmit={handleUploadSubmit} className="flex flex-column gap-3" style={{ marginTop: '1rem' }}>
              <div className="form-group">
                <label>Document Title <span style={{ color: 'var(--danger)' }}>*</span></label>
                <input type="text" className="form-input" placeholder="e.g. Academic Calendar 2026-27" value={uploadTitle} onChange={(e) => setUploadTitle(e.target.value)} required />
              </div>

              <div className="form-group">
                <label>Category <span style={{ color: 'var(--danger)' }}>*</span></label>
                <select className="form-input" value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)}>
                  <option value="POLICY">Policy Document</option>
                  <option value="CALENDAR">Calendar</option>
                  <option value="HOLIDAY">Holiday Notice</option>
                  <option value="CIRCULAR">Circular</option>
                  <option value="PTM">PTM Guideline</option>
                  <option value="GENERAL">General</option>
                </select>
              </div>

              <div className="form-group">
                <label>Asset Description</label>
                <textarea className="form-input" placeholder="Summarize file purpose (used for AI retrieval)" value={uploadDescription} onChange={(e) => setUploadDescription(e.target.value)} rows={2} style={{ resize: 'none', fontFamily: 'inherit' }} />
              </div>

              {/* Drag zone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleFileDrop}
                style={{
                  border: '2px dashed var(--portal-border-color)',
                  borderRadius: '12px',
                  padding: '1.5rem',
                  textAlign: 'center',
                  backgroundColor: '#fdfdfd',
                  cursor: 'pointer',
                  transition: 'background-color 0.2s'
                }}
                onClick={() => document.getElementById('file-upload-input')?.click()}
              >
                <FileUp size={24} style={{ color: 'var(--portal-text-light)', marginBottom: '0.5rem' }} />
                {uploadFile ? (
                  <div style={{ color: 'var(--portal-success-text)', fontSize: '0.82rem', fontWeight: 600 }}>
                    Selected: {uploadFile.name}
                  </div>
                ) : (
                  <>
                    <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 600, color: 'var(--portal-text-secondary)' }}>Drag & drop file here or click to browse</p>
                    <span style={{ fontSize: '0.68rem', color: 'var(--portal-text-light)' }}>PDF, DOCX, PNG (Max 50MB)</span>
                  </>
                )}
                <input id="file-upload-input" type="file" style={{ display: 'none' }} onChange={handleFileSelect} />
              </div>

              <button type="submit" className="btn btn-primary btn-block" disabled={!uploadTitle || !uploadFile || uploadDocMutation.isPending} style={{ marginTop: '0.5rem' }}>
                {uploadDocMutation.isPending ? 'Uploading...' : 'Vault Document'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  };

  const renderAiMonitoring = () => {
    if (isAiSummaryLoading) {
      return (
        <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--portal-text-secondary)' }}>
          Loading AI Monitoring metrics...
        </div>
      );
    }

    const monitor = aiSummaryData?.monitoring || {
      schoolSummary: "No summary available.",
      attendanceOverview: { averageRate: 100, totalStudents: 0 },
      academicOverview: { averageGPA: 4.0 },
      riskStudents: [],
      ptmRecommendations: [],
      teacherActivity: { recentRemarksCount: 0 },
      feeStatus: { totalExpected: 0, totalCollected: 0, pending: 0 },
      activeAlerts: []
    };

    return (
      <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div className="page-header" style={{ marginBottom: '0.5rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between' }}>
          <div>
            <h1 className="page-title">AI Monitoring & Audits</h1>
            <p className="page-subtitle">Real-time school performance summary, risk predictions, active alerts, and database statistics.</p>
          </div>
          <div className="flex align-center gap-2">
            <select
              className="form-input"
              value={aiFilterClassId}
              onChange={(e) => {
                setAiFilterClassId(e.target.value);
                setAiFilterSectionId('');
              }}
              style={{ paddingRight: '2rem', cursor: 'pointer' }}
            >
              <option value="">— All Classes —</option>
              {classesData?.map((cls: any) => (
                <option key={cls.id} value={cls.id}>{cls.name}</option>
              ))}
            </select>
            {aiFilterClassId && (
              <select
                className="form-input"
                value={aiFilterSectionId}
                onChange={(e) => setAiFilterSectionId(e.target.value)}
                style={{ paddingRight: '2rem', cursor: 'pointer' }}
              >
                <option value="">— All Sections —</option>
                {classesData?.find((c: any) => c.id === aiFilterClassId)?.sections?.map((sec: any) => (
                  <option key={sec.id} value={sec.id}>{sec.name}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* School Summary Section */}
        <div className="dashboard-panel" style={{ borderLeft: '4px solid var(--portal-accent)' }}>
          <h3 className="panel-title flex align-center gap-2">
            <Sparkles size={16} style={{ color: 'var(--portal-accent)' }} />
            School Summary
          </h3>
          <p style={{ marginTop: '0.5rem', fontSize: '0.9rem', color: 'var(--portal-text-secondary)', lineHeight: '1.5' }}>
            {monitor.schoolSummary}
          </p>
        </div>

        <div className="grid grid-2 gap-6">
          {/* Attendance Overview Card */}
          <div className="dashboard-panel">
            <h3 className="panel-title">Attendance Overview</h3>
            <div style={{ marginTop: '0.75rem' }}>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: 'var(--portal-accent)' }}>
                {monitor.attendanceOverview.averageRate}%
              </div>
              <span style={{ fontSize: '0.8rem', color: 'var(--portal-text-light)' }}>
                Average Attendance Rate across {monitor.attendanceOverview.totalStudents} active students.
              </span>
            </div>
          </div>

          {/* Academic Overview Card */}
          <div className="dashboard-panel">
            <h3 className="panel-title">Academic Overview</h3>
            <div style={{ marginTop: '0.75rem' }}>
              <div style={{ fontSize: '2rem', fontWeight: 'bold', color: '#10b981' }}>
                {monitor.academicOverview.averageGPA} / 4.0
              </div>
              <span style={{ fontSize: '0.8rem', color: 'var(--portal-text-light)' }}>
                Average GPA computed from AI student reports.
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-2 gap-6">
          {/* Risk Students List */}
          <div className="dashboard-panel">
            <h3 className="panel-title" style={{ color: '#ef4444' }}>Risk Students</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '1rem' }}>
              {monitor.riskStudents.length === 0 ? (
                <div style={{ fontSize: '0.85rem', color: 'var(--portal-text-light)' }}>No students currently flagged as high risk.</div>
              ) : (
                monitor.riskStudents.map((s: any) => (
                  <div key={s.id} style={{ padding: '0.65rem', backgroundColor: '#fef2f2', border: '1px solid #fee2e2', borderRadius: '6px', fontSize: '0.82rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <strong style={{ color: '#991b1b' }}>{s.name}</strong>
                      <span style={{ color: '#b91c1c', fontWeight: 'bold', fontSize: '0.7rem' }}>{s.level} RISK</span>
                    </div>
                    <div style={{ color: '#7f1d1d', marginTop: '0.2rem' }}>{s.reason}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* PTM Recommendations */}
          <div className="dashboard-panel">
            <h3 className="panel-title" style={{ color: '#f59e0b' }}>PTM Recommendations</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '1rem' }}>
              {monitor.ptmRecommendations.length === 0 ? (
                <div style={{ fontSize: '0.85rem', color: 'var(--portal-text-light)' }}>No PTMs suggested at this time.</div>
              ) : (
                monitor.ptmRecommendations.map((s: any) => (
                  <div key={s.id} style={{ padding: '0.65rem', backgroundColor: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '6px', fontSize: '0.82rem' }}>
                    <strong style={{ color: '#92400e' }}>{s.name}</strong>
                    <div style={{ color: '#78350f', marginTop: '0.2rem' }}>{s.reason}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-3 gap-6">
          {/* Teacher Activity Card */}
          <div className="dashboard-panel">
            <h3 className="panel-title">Teacher Activity</h3>
            <div style={{ marginTop: '0.75rem' }}>
              <div style={{ fontSize: '1.75rem', fontWeight: 'bold' }}>
                {monitor.teacherActivity.recentRemarksCount} Remarks
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--portal-text-light)' }}>
                Behavioral remarks submitted by teachers in the last 7 days.
              </span>
            </div>
          </div>

          {/* Fee Status Card */}
          <div className="dashboard-panel" style={{ gridColumn: 'span 2' }}>
            <h3 className="panel-title">Fee Status</h3>
            <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: '0.75rem', textRendering: 'optimizeLegibility' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--portal-text-light)' }}>Total Expected</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#1e293b' }}>₹{monitor.feeStatus.totalExpected}</div>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--portal-text-light)' }}>Collected</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#16a34a' }}>₹{monitor.feeStatus.totalCollected}</div>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--portal-text-light)' }}>Pending Balance</span>
                <div style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#dc2626' }}>₹{monitor.feeStatus.pending}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Active Alerts List */}
        <div className="dashboard-panel">
          <h3 className="panel-title">Active System Alerts</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.50rem', marginTop: '1rem' }}>
            {monitor.activeAlerts.length === 0 ? (
              <div style={{ fontSize: '0.85rem', color: 'var(--portal-text-light)', padding: '1rem', textAlign: 'center' }}>
                No active notifications/alerts in the system.
              </div>
            ) : (
              monitor.activeAlerts.map((a: any) => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '0.8rem' }}>
                  <div>
                    <strong style={{ color: '#1e293b' }}>{a.title}</strong>
                    <p style={{ margin: '0.2rem 0 0', color: 'var(--portal-text-secondary)' }}>{a.message}</p>
                  </div>
                  <span style={{ fontSize: '0.7rem', color: 'var(--portal-text-light)', alignSelf: 'flex-start' }}>
                    {new Date(a.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  };



  const renderComplaints = () => {
    const complaints = complaintsData || [];
    const selectedComplaint = complaints.find((c: any) => c.id === selectedComplaintId);

    const handleSendComplaintReply = (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedComplaintId || !complaintReplyText.trim()) return;
      adminReplyMutation.mutate({
        complaintId: selectedComplaintId,
        message: complaintReplyText
      });
    };

    const handleUpdateComplaintStatus = (complaintId: string, status: string) => {
      adminUpdateStatusMutation.mutate({ complaintId, status });
    };

    return (
      <div className="animate-fade-in">
        <div className="page-header" style={{ marginBottom: '1.5rem' }}>
          <h1 className="page-title">Grievance & Complaints Redressal</h1>
          <p className="page-subtitle">Oversee all school grievances, coordinate replies, and manage ticket status.</p>
        </div>

        <div className="dashboard-grid" style={{ gridTemplateColumns: '1fr', gap: '1.5rem' }}>
          {/* Complaints list */}
          <div className="dashboard-panel">
            <h3 className="panel-title">Active Complaint Tickets</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1rem' }}>
              {complaints.map((c: any) => (
                <div
                  key={c.id}
                  style={{
                    padding: '1rem',
                    border: '1px solid var(--portal-border-color)',
                    borderRadius: '12px',
                    background: selectedComplaintId === c.id ? 'var(--portal-primary-light)' : '#ffffff',
                    cursor: 'pointer',
                    position: 'relative',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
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
                  <strong style={{ fontSize: '0.85rem', display: 'block', color: 'var(--portal-text-primary)', marginBottom: '0.25rem' }}>
                    {c.subject}
                  </strong>
                  <span style={{ fontSize: '0.75rem', color: 'var(--portal-text-secondary)', display: 'block' }}>
                    Parent: {c.parent?.user?.name || 'Grievant'} | Student: {c.student?.name || 'N/A'}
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
              {complaints.length === 0 && (
                <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--portal-text-light)', fontSize: '0.85rem' }}>
                  No parent complaints filed in the system.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Complaint detail thread Modal */}
        {selectedComplaint && (
          <div className="portal-modal-backdrop" style={{ zIndex: 100 }} onClick={() => setSelectedComplaintId(null)}>
            <div className="portal-modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '700px', width: '90%', padding: '2rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--portal-border-color)', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                <div>
                  <h3 className="panel-title" style={{ margin: 0 }}>Grievance Conversation: {selectedComplaint.subject}</h3>
                  <span style={{ fontSize: '0.75rem', color: 'var(--portal-text-secondary)' }}>
                    Raised by Parent: {selectedComplaint.parent?.user?.name || 'Grievant'} on {new Date(selectedComplaint.createdAt).toLocaleString()}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  {selectedComplaint.status !== 'RESOLVED' && (
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ fontSize: '0.75rem', borderColor: '#10b981', color: '#0f766e', padding: '0.25rem 0.5rem' }}
                      onClick={() => handleUpdateComplaintStatus(selectedComplaint.id, 'RESOLVED')}
                      disabled={adminUpdateStatusMutation.isPending}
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
                      disabled={adminUpdateStatusMutation.isPending}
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
                      disabled={adminUpdateStatusMutation.isPending}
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
              <div style={{ padding: '1rem', background: '#f8fafc', border: '1px solid var(--portal-border-color)', borderRadius: '12px', marginBottom: '1rem' }}>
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
                    background: '#f8fafc'
                  }}
                >
                  {selectedComplaint.replies?.map((rep: any) => (
                    <div
                      key={rep.id}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignSelf: rep.user?.role === 'ADMIN' ? 'flex-end' : 'flex-start',
                        maxWidth: '80%',
                        padding: '0.75rem',
                        borderRadius: '12px',
                        background: rep.user?.role === 'ADMIN' ? 'var(--portal-primary-light)' : '#ffffff',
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
                  <button type="submit" className="btn btn-primary" style={{ padding: '0.5rem 1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }} disabled={adminReplyMutation.isPending}>
                    <span>{adminReplyMutation.isPending ? 'Sending...' : 'Send'}</span>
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
  };

	if (isDashLoading) {
		return (
			<div style={{
				position: 'fixed',
				top: 0,
				left: 0,
				right: 0,
				bottom: 0,
				display: 'flex',
				flexDirection: 'column',
				alignItems: 'center',
				justifyContent: 'center',
				backgroundColor: 'var(--portal-bg-app)',
				color: 'var(--portal-text-primary)',
				gap: '1.5rem',
				zIndex: 9999
			}}>
				<div style={{
					width: '56px',
					height: '56px',
					border: '4px solid var(--portal-border-light)',
					borderTopColor: 'var(--portal-accent)',
					borderRadius: '50%',
					animation: 'spin 1s linear infinite'
				}} />
				<style>{`
					@keyframes spin {
						to { transform: rotate(360deg); }
					}
				`}</style>
				<p style={{ fontWeight: 600, fontSize: '1rem', letterSpacing: '0.05em', color: 'var(--portal-text-secondary)' }}>
					LOADING SECURE PORTAL...
				</p>
			</div>
		);
	}

	return (
		<DashboardShell
      user={{
        name: user.name || 'Admin',
        role: 'Administrator',
        email: user.email || 'admin@educonnect.com',
        avatarUrl: undefined
      }}
      navigationItems={[
        { name: 'Dashboard', icon: LayoutDashboard },
        { name: 'Student Management', icon: Users },
        { name: 'Teacher Management', icon: UserSquare2 },
        { name: 'Parent Management', icon: Users },
        { name: 'Fee Management', icon: TrendingUp },
        { name: 'Communication Control Center', icon: Megaphone },
        { name: 'Documents', icon: FileText },
        { name: 'AI Monitoring', icon: ActivitySquare },
        { name: 'Complaints', icon: MessageSquare, badgeCount: (complaintsData || []).filter((c: any) => c.status === 'OPEN').length }
      ]}
      activeTab={activeTab}
      onTabChange={(tab) => setActiveTab(tab)}
      onLogout={onLogout}
      onSaveProfile={async (data) => {
        try {
          await api.put('/api/admin/profile', {
            name: data.name,
            email: data.email
          });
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
      {feedbackMsg && (
        <div className="alert-banner" style={{
          backgroundColor: 'var(--portal-success-bg)',
          color: 'var(--portal-success-text)',
          padding: '1rem',
          borderRadius: 'var(--portal-radius-md)',
          marginBottom: '1.5rem',
          border: '1px solid var(--portal-success)',
          fontWeight: 500,
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          animation: 'pulse-glow 2s infinite'
        }}>
          <CheckCircle size={18} />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* ==================== GLOBAL LOADING STATE ==================== */}
      {isActiveTabLoading && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: '1.5rem', color: 'var(--portal-text-secondary)' }}>
          <div style={{ width: 48, height: 48, border: '4px solid var(--portal-border-color)', borderTopColor: 'var(--primary)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
          <p style={{ fontWeight: 500 }}>Loading your portal data...</p>
        </div>
      )}

          {!isActiveTabLoading && activeTab === 'Dashboard' && renderDashboard()}
          {!isActiveTabLoading && activeTab === 'Student Management' && renderStudentManagement()}
          {!isActiveTabLoading && activeTab === 'Teacher Management' && renderTeacherManagement()}
          {!isActiveTabLoading && activeTab === 'Parent Management' && renderParentManagement()}
          {!isActiveTabLoading && activeTab === 'Fee Management' && renderFeeManagement()}
          {!isActiveTabLoading && activeTab === 'Communication Control Center' && renderCommunicationControlCenter()}
          {!isActiveTabLoading && activeTab === 'Documents' && renderDocuments()}
          {!isActiveTabLoading && activeTab === 'AI Monitoring' && renderAiMonitoring()}
          {!isActiveTabLoading && activeTab === 'Complaints' && renderComplaints()}


      {/* Enroll Student Modal */}
      {showStudentModal && (
        <div className="modal-backdrop" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(6px)',
          zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="modal-content" style={{
            backgroundColor: '#ffffff', borderRadius: 'var(--radius-lg)',
            padding: '2rem', width: '100%', maxWidth: '560px',
            boxShadow: 'var(--shadow-premium)', position: 'relative',
            maxHeight: '90vh', overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                <Users size={20} style={{ color: 'var(--portal-accent)' }} />
                <span>Enroll New Student</span>
              </h3>
              <button type="button" onClick={() => setShowStudentModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--portal-text-light)', fontSize: '1.25rem' }}>✕</button>
            </div>

            <form onSubmit={handleStudentSubmit} className="flex flex-column gap-4">
              <div style={{ padding: '1.25rem', backgroundColor: '#fdfdfd', borderRadius: '12px', border: '1px solid var(--portal-border-color)' }}>
                <h4 style={{ marginBottom: '1rem', fontSize: '0.78rem', fontWeight: 700, color: 'var(--portal-accent)', textTransform: 'uppercase' }}>Student Details</h4>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group">
                    <label>First Name <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="text" className="form-input" placeholder="e.g. Arjun" value={studentFirstName} onChange={(e) => setStudentFirstName(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Last Name <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="text" className="form-input" placeholder="e.g. Sharma" value={studentLastName} onChange={(e) => setStudentLastName(e.target.value)} required />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group">
                    <label>Class <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="text" className="form-input" placeholder="e.g. Grade 10" value={studentClassName} onChange={(e) => setStudentClassName(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Section <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="text" className="form-input" placeholder="e.g. A" value={studentSection} onChange={(e) => setStudentSection(e.target.value)} required />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group">
                    <label>Roll Number <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="text" className="form-input" placeholder="e.g. 42" value={studentRoll} onChange={(e) => setStudentRoll(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Admission Number <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="text" className="form-input" placeholder="e.g. ADM-2026-42" value={studentAdmissionNo} onChange={(e) => setStudentAdmissionNo(e.target.value)} required />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group">
                    <label>Date of Birth</label>
                    <input type="date" className="form-input" value={studentDob} onChange={(e) => setStudentDob(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label>Gender</label>
                    <select className="form-input" value={studentGender} onChange={(e) => setStudentGender(e.target.value)}>
                      <option value="">Select Gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="form-group">
                    <label>Blood Group</label>
                    <input type="text" className="form-input" placeholder="e.g. O+" value={studentBloodGroup} onChange={(e) => setStudentBloodGroup(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label>Address</label>
                    <input type="text" className="form-input" placeholder="e.g. 123 Street" value={studentAddress} onChange={(e) => setStudentAddress(e.target.value)} />
                  </div>
                </div>
              </div>

              <div style={{ padding: '1.25rem', backgroundColor: '#fdfdfd', borderRadius: '12px', border: '1px solid var(--portal-border-color)' }}>
                <h4 style={{ marginBottom: '1rem', fontSize: '0.78rem', fontWeight: 700, color: 'var(--portal-text-primary)', textTransform: 'uppercase' }}>Parent / Guardian Details</h4>
                <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                  <label>Guardian Name <span style={{ color: 'var(--danger)' }}>*</span></label>
                  <input type="text" className="form-input" placeholder="e.g. Rajesh Sharma" value={fatherName} onChange={(e) => setFatherName(e.target.value)} required />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div className="form-group">
                    <label>Mobile Number <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="tel" className="form-input" placeholder="e.g. 9876543210" value={fatherPhone} onChange={(e) => setFatherPhone(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Email Address <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="email" className="form-input" placeholder="guardian@email.com" value={fatherEmail} onChange={(e) => setFatherEmail(e.target.value)} required />
                  </div>
                </div>
              </div>

              {studentStatusMsg && (
                <div style={{
                  padding: '0.75rem 1rem', borderRadius: '6px', fontSize: '0.88rem',
                  backgroundColor: studentStatusMsg.startsWith('✅') ? '#d1fae5' : '#fee2e2',
                  color: studentStatusMsg.startsWith('✅') ? '#065f46' : '#7f1d1d',
                  border: `1px solid ${studentStatusMsg.startsWith('✅') ? '#a7f3d0' : '#fca5a5'}`
                }}>
                  {studentStatusMsg}
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <button type="button" className="btn btn-outline" onClick={() => setShowStudentModal(false)} disabled={createStudentMutation.isPending}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createStudentMutation.isPending}>
                  {createStudentMutation.isPending ? 'Enrolling...' : 'Enroll Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Teacher Modal */}
      {showTeacherModal && (
        <div className="modal-backdrop" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(6px)',
          zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="modal-content" style={{
            backgroundColor: '#ffffff', borderRadius: 'var(--radius-lg)',
            padding: '2rem', width: '100%', maxWidth: '640px',
            boxShadow: 'var(--shadow-premium)', position: 'relative',
            maxHeight: '90vh', overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                <UserSquare2 size={20} style={{ color: 'var(--portal-accent)' }} />
                <span>Add New Teacher Account</span>
              </h3>
              <button type="button" onClick={() => setShowTeacherModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--portal-text-light)', fontSize: '1.25rem' }}>✕</button>
            </div>

            <form onSubmit={handleTeacherSubmit} className="flex flex-column gap-4">
              <div style={{ padding: '1.25rem', backgroundColor: '#fdfdfd', borderRadius: '12px', border: '1px solid var(--portal-border-color)' }}>
                <h4 style={{ marginBottom: '1rem', fontSize: '0.78rem', fontWeight: 700, color: 'var(--portal-accent)', textTransform: 'uppercase' }}>Teacher Information</h4>
                
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group">
                    <label>First Name <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="text" className="form-input" placeholder="e.g. Priya" value={teacherFirstName} onChange={(e) => setTeacherFirstName(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Last Name <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="text" className="form-input" placeholder="e.g. Sharma" value={teacherLastName} onChange={(e) => setTeacherLastName(e.target.value)} required />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group">
                    <label>Email Address <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="email" className="form-input" placeholder="teacher@school.edu" value={teacherEmail} onChange={(e) => setTeacherEmail(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Phone Number <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="tel" className="form-input" placeholder="e.g. 9876543210" value={teacherPhone} onChange={(e) => setTeacherPhone(e.target.value)} required />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group">
                    <label>Employee ID <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="text" className="form-input" placeholder="e.g. EMP-102" value={teacherEmployeeId} onChange={(e) => setTeacherEmployeeId(e.target.value)} required />
                  </div>
                  <div className="form-group">
                    <label>Core Subject Taught <span style={{ color: 'var(--danger)' }}>*</span></label>
                    <input type="text" className="form-input" placeholder="e.g. Mathematics" value={teacherSubject} onChange={(e) => setTeacherSubject(e.target.value)} required />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div className="form-group">
                    <label>Designation</label>
                    <input type="text" className="form-input" placeholder="e.g. Senior Lecturer" value={teacherDesignation} onChange={(e) => setTeacherDesignation(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label>Experience (Years)</label>
                    <input type="text" className="form-input" placeholder="e.g. 5 Years" value={teacherExperience} onChange={(e) => setTeacherExperience(e.target.value)} />
                  </div>
                </div>

                <div className="form-group">
                  <label>Education Background / Qualification</label>
                  <input type="text" className="form-input" placeholder="e.g. M.Sc Mathematics, B.Ed" value={teacherEducation} onChange={(e) => setTeacherEducation(e.target.value)} />
                </div>
              </div>

              {/* Sections assignments */}
              <div style={{ padding: '1.25rem', backgroundColor: '#fdfdfd', borderRadius: '12px', border: '1px solid var(--portal-border-color)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h4 style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--portal-text-primary)', textTransform: 'uppercase', margin: 0 }}>Sections Assignments</h4>
                  <button type="button" className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }} onClick={() => setTeacherSections(prev => [...prev, { cls: '', sec: '' }])}>
                    + Add Class Assignment
                  </button>
                </div>
                <div className="flex flex-column gap-2">
                  {teacherSections.map((row, idx) => (
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '0.5rem', alignItems: 'end' }}>
                      <div className="form-group" style={{ margin: 0 }}>
                        {idx === 0 && <label style={{ fontSize: '0.75rem' }}>Class <span style={{ color: 'var(--danger)' }}>*</span></label>}
                        <input type="text" className="form-input" placeholder="e.g. Grade 10" value={row.cls} onChange={(e) => {
                          const updated = [...teacherSections];
                          updated[idx] = { ...updated[idx], cls: e.target.value };
                          setTeacherSections(updated);
                        }} required={idx === 0} />
                      </div>
                      <div className="form-group" style={{ margin: 0 }}>
                        {idx === 0 && <label style={{ fontSize: '0.75rem' }}>Section <span style={{ color: 'var(--danger)' }}>*</span></label>}
                        <input type="text" className="form-input" placeholder="e.g. A" value={row.sec} onChange={(e) => {
                          const updated = [...teacherSections];
                          updated[idx] = { ...updated[idx], sec: e.target.value };
                          setTeacherSections(updated);
                        }} required={idx === 0} />
                      </div>
                      {teacherSections.length > 1 && (
                        <button type="button" onClick={() => setTeacherSections(prev => prev.filter((_, i) => i !== idx))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--portal-danger)', paddingBottom: '0.4rem', fontSize: '1.1rem' }}>✕</button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {teacherStatusMsg && (
                <div style={{
                  padding: '0.75rem 1rem', borderRadius: '6px', fontSize: '0.88rem',
                  backgroundColor: teacherStatusMsg.startsWith('✅') ? '#d1fae5' : '#fee2e2',
                  color: teacherStatusMsg.startsWith('✅') ? '#065f46' : '#7f1d1d',
                  border: `1px solid ${teacherStatusMsg.startsWith('✅') ? '#a7f3d0' : '#fca5a5'}`
                }}>
                  {teacherStatusMsg}
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <button type="button" className="btn btn-outline" onClick={() => setShowTeacherModal(false)} disabled={createTeacherMutation.isPending}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createTeacherMutation.isPending}>
                  {createTeacherMutation.isPending ? 'Creating...' : 'Add Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Broadcast Announcement Modal */}
      {showAnnounceModal && (
        <div className="modal-backdrop" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)',
          zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="modal-content" style={{
            backgroundColor: '#ffffff', borderRadius: 'var(--radius-lg)',
            padding: '2rem', width: '100%', maxWidth: '480px',
            boxShadow: 'var(--shadow-premium)'
          }}>
            <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Megaphone size={20} style={{ color: 'var(--portal-accent)' }} />
              <span>Broadcast Announcement Notice</span>
            </h3>

            <form onSubmit={handleAnnounceSubmit} className="flex flex-column gap-3">
              <div className="form-group">
                <label>Notice Subject <span style={{ color: 'var(--danger)' }}>*</span></label>
                <input type="text" className="form-input" placeholder="e.g. School Assembly Schedule Update" value={announceTitle} onChange={(e) => setAnnounceTitle(e.target.value)} required />
              </div>

              <div className="form-group">
                <label>Recipients Audience Target</label>
                <select className="form-input" value={announceTarget} onChange={(e) => setAnnounceTarget(e.target.value)}>
                  <option value="ALL">Everyone (Parents + Teachers)</option>
                  <option value="PARENTS">Parents Only</option>
                  <option value="TEACHERS">Teachers Only</option>
                  <option value="CLASS">Specific Class (Parents)</option>
                </select>
              </div>

              {announceTarget === 'CLASS' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div className="form-group">
                    <label>Target Class</label>
                    <select className="form-input" value={announceClassId} onChange={(e) => { setAnnounceClassId(e.target.value); setAnnounceSectionId(''); }} required>
                      <option value="">Select Class</option>
                      {classesData?.map((c: any) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Target Section (Optional)</label>
                    <select className="form-input" value={announceSectionId} onChange={(e) => setAnnounceSectionId(e.target.value)}>
                      <option value="">All Sections</option>
                      {classesData?.find((c: any) => c.id === announceClassId)?.sections?.map((s: any) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="form-group">
                <label>Notice Content Body <span style={{ color: 'var(--danger)' }}>*</span></label>
                <textarea
                  className="form-input"
                  value={announceContent}
                  onChange={(e) => setAnnounceContent(e.target.value)}
                  placeholder="Type notice message..."
                  rows={4}
                  style={{ resize: 'vertical', fontFamily: 'inherit' }}
                  required
                />
              </div>

              <div className="flex gap-2 justify-end" style={{ marginTop: '1rem' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowAnnounceModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={createAnnouncementMutation.isPending}>
                  {createAnnouncementMutation.isPending ? 'Broadcasting...' : 'Dispatch Alert'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {showPaymentModal && (
        <div className="modal-backdrop" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)',
          zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="modal-content" style={{
            backgroundColor: '#ffffff', borderRadius: 'var(--radius-lg)',
            padding: '2rem', width: '100%', maxWidth: '420px',
            boxShadow: 'var(--shadow-premium)'
          }}>
            <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <DollarSign size={20} style={{ color: 'var(--portal-success-text)' }} />
              <span>Record Fee Payment</span>
            </h3>
            {selectedFeeRecord && (
              <p style={{ fontSize: '0.82rem', color: 'var(--portal-text-secondary)', marginBottom: '1rem' }}>
                Recording payment for student <strong>{selectedFeeRecord.student?.name}</strong>. Pending balance: <strong>₹{selectedFeeRecord.pendingAmount.toLocaleString()}</strong>.
              </p>
            )}

            <form onSubmit={handlePaymentSubmit} className="flex flex-column gap-3">
              {(() => {
                let breakdown: Array<{ name: string; amount: number; paid: number }> = [];
                if (selectedFeeRecord) {
                  if (selectedFeeRecord.breakdown) {
                    try {
                      breakdown = JSON.parse(selectedFeeRecord.breakdown);
                    } catch (e) {
                      console.error(e);
                    }
                  }
                  if (breakdown.length === 0) {
                    const tf = selectedFeeRecord.totalFee;
                    breakdown = [
                      { name: "Tuition Fee", amount: tf * 0.5, paid: selectedFeeRecord.paidAmount * 0.5 },
                      { name: "Transportation Fee", amount: tf * 0.2, paid: selectedFeeRecord.paidAmount * 0.2 },
                      { name: "Exam Fee", amount: tf * 0.1, paid: selectedFeeRecord.paidAmount * 0.1 },
                      { name: "Library & Lab Fee", amount: tf * 0.1, paid: selectedFeeRecord.paidAmount * 0.1 },
                      { name: "Admission Fee", amount: tf * 0.1, paid: selectedFeeRecord.paidAmount * 0.1 }
                    ];
                  }
                }

                return (
                  <div className="form-group">
                    <label style={{ fontWeight: 600, marginBottom: '0.5rem', display: 'block' }}>Select Components to Pay</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', border: '1px solid var(--portal-border-color)', borderRadius: 'var(--radius-md)', padding: '0.75rem', backgroundColor: 'var(--portal-bg-secondary)', maxHeight: '180px', overflowY: 'auto' }}>
                      {breakdown.map((component) => {
                        const pending = component.amount - component.paid;
                        if (pending <= 0) {
                          return (
                            <div key={component.name} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--portal-success-text)' }}>
                              <span>✓</span> <span>{component.name}: Paid</span>
                            </div>
                          );
                        }

                        return (
                          <label key={component.name} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.82rem' }}>
                            <input
                              type="checkbox"
                              checked={selectedPayItems.includes(component.name)}
                              onChange={(e) => {
                                let updated = [...selectedPayItems];
                                if (e.target.checked) {
                                  updated.push(component.name);
                                } else {
                                  updated = updated.filter(item => item !== component.name);
                                }
                                setSelectedPayItems(updated);
                                // Calculate sum
                                const sum = breakdown.reduce((acc, curr) => {
                                  if (updated.includes(curr.name)) {
                                    return acc + (curr.amount - curr.paid);
                                  }
                                  return acc;
                                }, 0);
                                setPayAmount(String(sum));
                              }}
                            />
                            <span>{component.name}: <strong>₹{pending.toLocaleString()}</strong></span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              <div className="form-group">
                <label>Total Payment Amount (₹)</label>
                <input type="text" className="form-input" value={Number(payAmount).toLocaleString()} disabled style={{ backgroundColor: 'var(--portal-bg-secondary)', fontWeight: 600 }} />
              </div>

              <div className="form-group">
                <label>Payment Mode</label>
                <select className="form-input" value={payMode} onChange={(e) => setPayMode(e.target.value)}>
                  <option value="CASH">Cash</option>
                  <option value="CARD">Debit / Credit Card</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="UPI">UPI (GPay / PhonePe)</option>
                </select>
              </div>

              <div className="flex gap-2 justify-end" style={{ marginTop: '1rem' }}>
                <button type="button" className="btn btn-outline" onClick={() => setShowPaymentModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" style={{ backgroundColor: 'var(--portal-success-text)' }} disabled={recordPaymentMutation.isPending}>
                  {recordPaymentMutation.isPending ? 'Saving...' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receipts History Modal */}
      {showReceiptHistoryModal && (
        <div className="modal-backdrop" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.4)', backdropFilter: 'blur(4px)',
          zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="modal-content" style={{
            backgroundColor: '#ffffff', borderRadius: 'var(--radius-lg)',
            padding: '2rem', width: '100%', maxWidth: '500px',
            boxShadow: 'var(--shadow-premium)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                <Receipt size={20} style={{ color: 'var(--portal-accent)' }} />
                <span>Payment Receipts Vault</span>
              </h3>
              <button type="button" onClick={() => setShowReceiptHistoryModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--portal-text-light)', fontSize: '1.25rem' }}>✕</button>
            </div>
            {selectedFeeRecord && (
              <>
                <p style={{ fontSize: '0.85rem', color: 'var(--portal-text-secondary)', marginBottom: '1rem' }}>
                  Student: <strong>{selectedFeeRecord.student?.name}</strong> • Class: <strong>{selectedFeeRecord.student?.classes?.name}</strong>
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '300px', overflowY: 'auto' }}>
                  {selectedFeeRecord.fee_payments?.map((pmt: any) => (
                    <div key={pmt.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem', border: '1px solid #f0f0f0', borderRadius: '8px', backgroundColor: '#fafafa' }}>
                      <div>
                        <strong style={{ fontSize: '0.85rem', display: 'block' }}>₹{pmt.amount.toLocaleString()}</strong>
                        <span style={{ fontSize: '0.7rem', color: 'var(--portal-text-light)' }}>
                          Mode: {pmt.paymentMode} • {new Date(pmt.paymentDate).toLocaleDateString()}
                        </span>
                      </div>
                      <a href={`/api/admin/receipts/${pmt.id}`} target="_blank" rel="noreferrer" className="btn btn-outline" style={{ fontSize: '0.7rem', padding: '0.2rem 0.5rem', height: 'fit-content', textDecoration: 'none' }}>
                        View Receipt
                      </a>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Configure Fee Structure Modal */}
      {showConfigureFeeModal && (
        <div className="portal-modal-backdrop" style={{ zIndex: 100 }} onClick={() => setShowConfigureFeeModal(false)}>
          <div className="portal-modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '480px', padding: '2rem' }}>
            <h3 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Receipt size={20} style={{ color: 'var(--portal-accent)' }} />
              <span>Configure Student Fee Structure</span>
            </h3>
            {configFeeRecord && (
              <p style={{ fontSize: '0.82rem', color: 'var(--portal-text-secondary)', marginBottom: '1rem' }}>
                Setting individual fee components for student <strong>{configFeeRecord.student?.name}</strong>.
              </p>
            )}

            {(() => {
              const originalBreakdown = configFeeRecord?.breakdown ? JSON.parse(configFeeRecord.breakdown) : [];
              const getPaidText = (name: string) => {
                const paid = originalBreakdown.find((b: any) => b.name === name)?.paid || 0;
                return paid > 0 ? ` (Already Paid: ₹${paid.toLocaleString()})` : '';
              };
              return (
                <form onSubmit={handleConfigureFeeSubmit} style={{ display: 'flex', flexDirection: 'column' }}>
                  <div style={{ maxHeight: '350px', overflowY: 'auto', paddingRight: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {configBreakdown.map((component, idx) => (
                      <div className="form-group" key={component.name} style={{ marginBottom: 0 }}>
                        <label style={{ fontSize: '0.85rem' }}>
                          {component.name} (₹)
                          <span style={{ fontSize: '0.75rem', color: 'var(--portal-success-text)', marginLeft: '0.25rem' }}>
                            {getPaidText(component.name)}
                          </span>
                        </label>
                        <input
                          type="number"
                          className="form-input"
                          value={component.amount}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            const updated = [...configBreakdown];
                            updated[idx] = { ...updated[idx], amount: val };
                            setConfigBreakdown(updated);
                          }}
                          required
                        />
                      </div>
                    ))}
                  </div>

                  <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--portal-border-color)' }}>
                    <div style={{ padding: '1rem', backgroundColor: 'var(--portal-bg-secondary)', borderRadius: 'var(--radius-md)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px dashed var(--portal-border-color)' }}>
                      <span style={{ fontWeight: 600, color: 'var(--portal-text-secondary)' }}>Total Calculated Fee:</span>
                      <span style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--portal-primary)' }}>₹{configBreakdown.reduce((acc, curr) => acc + Number(curr.amount || 0), 0).toLocaleString()}</span>
                    </div>

                    <div className="flex gap-3 justify-end" style={{ marginTop: '1.25rem' }}>
                      <button type="button" className="btn btn-outline" onClick={() => setShowConfigureFeeModal(false)}>Cancel</button>
                      <button type="submit" className="btn btn-primary" disabled={updateFeeStructureMutation.isPending}>
                        {updateFeeStructureMutation.isPending ? 'Updating...' : 'Save Configuration'}
                      </button>
                    </div>
                  </div>
                </form>
              );
            })()}
          </div>
        </div>
      )}

      {/* Student Detail Modal */}
      {selectedStudentDetail && (
        <div className="modal-backdrop" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(6px)',
          zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="modal-content" style={{
            backgroundColor: '#ffffff', borderRadius: 'var(--radius-lg)',
            padding: '2rem', width: '100%', maxWidth: '520px',
            boxShadow: 'var(--shadow-premium)', position: 'relative'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                <GraduationCap size={20} style={{ color: 'var(--portal-accent)' }} />
                <span>Student Details Profile</span>
              </h3>
              <button type="button" onClick={() => setSelectedStudentDetail(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--portal-text-light)', fontSize: '1.25rem' }}>✕</button>
            </div>

            {/* Tab switcher */}
            <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--portal-border-color)', marginBottom: '1rem' }}>
              <button onClick={() => setStudentDetailTab('profile')} style={{ background: 'none', border: 'none', borderBottom: `2px solid ${studentDetailTab === 'profile' ? 'var(--portal-accent)' : 'transparent'}`, color: studentDetailTab === 'profile' ? 'var(--portal-accent)' : 'var(--portal-text-light)', padding: '0.5rem 1rem', cursor: 'pointer', fontWeight: 'bold' }}>
                Profile
              </button>
              <button onClick={() => setStudentDetailTab('fees')} style={{ background: 'none', border: 'none', borderBottom: `2px solid ${studentDetailTab === 'fees' ? 'var(--portal-accent)' : 'transparent'}`, color: studentDetailTab === 'fees' ? 'var(--portal-accent)' : 'var(--portal-text-light)', padding: '0.5rem 1rem', cursor: 'pointer', fontWeight: 'bold' }}>
                Academic Fees status
              </button>
            </div>

            {studentDetailTab === 'profile' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.88rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div><strong>Full Name:</strong> {selectedStudentDetail.name}</div>
                  <div><strong>Roll Number:</strong> {selectedStudentDetail.rollNumber || '—'}</div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div><strong>Class Room:</strong> {selectedStudentDetail.classes?.name || '—'}</div>
                  <div><strong>Section:</strong> {selectedStudentDetail.sections?.name || '—'}</div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div><strong>Admission No:</strong> {selectedStudentDetail.admissionNumber || '—'}</div>
                  <div><strong>Gender:</strong> {selectedStudentDetail.gender || '—'}</div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div><strong>DOB:</strong> {selectedStudentDetail.dob ? new Date(selectedStudentDetail.dob).toLocaleDateString() : '—'}</div>
                  <div><strong>Blood Group:</strong> {selectedStudentDetail.bloodGroup || '—'}</div>
                </div>
                <div><strong>Home Address:</strong> {selectedStudentDetail.address || '—'}</div>
                <hr style={{ border: '0', borderTop: '1px solid #f0f0f0', margin: '0.5rem 0' }} />
                <h4 style={{ margin: '0 0 0.5rem', color: 'var(--portal-accent)' }}>Parent Contact Information</h4>
                <div><strong>Guardian Name:</strong> {selectedStudentDetail.parent?.user?.name || '—'}</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div><strong>Mobile:</strong> {selectedStudentDetail.parent?.user?.phoneNumber || selectedStudentDetail.parent?.phone || '—'}</div>
                  <div><strong>Email:</strong> {selectedStudentDetail.parent?.user?.email || '—'}</div>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.88rem' }}>
                {selectedStudentDetail.student_fees?.length > 0 ? (
                  (() => {
                    const fee = selectedStudentDetail.student_fees[0];
                    return (
                      <>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                          <div><strong>Total Fees:</strong> ₹{fee.totalFee.toLocaleString()}</div>
                          <div><strong>Outstanding:</strong> <span style={{ color: fee.pendingAmount > 0 ? 'var(--portal-danger-text)' : 'inherit', fontWeight: 'bold' }}>₹{fee.pendingAmount.toLocaleString()}</span></div>
                        </div>
                        <div><strong>Status:</strong> <span className={`badge ${fee.status === 'PAID' ? 'badge-success' : 'badge-danger'}`}>{fee.status}</span></div>
                        {fee.pendingAmount > 0 && (
                          <button className="btn btn-primary" style={{ width: 'fit-content', marginTop: '0.5rem' }} onClick={() => { setSelectedFeeRecord({ ...fee, student: selectedStudentDetail }); setPayAmount(String(fee.pendingAmount)); setPayMode('CASH'); setShowPaymentModal(true); setSelectedStudentDetail(null); }}>
                            Record incoming fee payment
                          </button>
                        )}
                      </>
                    );
                  })()
                ) : (
                  <div>No fee structure allocated to student.</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Teacher Detail Modal */}
      {selectedTeacherDetail && (
        <div className="modal-backdrop" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.55)', backdropFilter: 'blur(6px)',
          zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div className="modal-content" style={{
            backgroundColor: '#ffffff', borderRadius: 'var(--radius-lg)',
            padding: '2rem', width: '100%', maxWidth: '600px',
            boxShadow: 'var(--shadow-premium)', position: 'relative',
            maxHeight: '90vh', overflowY: 'auto'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                <UserSquare2 size={20} style={{ color: 'var(--portal-accent)' }} />
                <span>Teacher Profile & Timetable</span>
              </h3>
              <button type="button" onClick={() => setSelectedTeacherDetail(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--portal-text-light)', fontSize: '1.25rem' }}>✕</button>
            </div>

            {/* Tab switcher */}
            <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid var(--portal-border-color)', marginBottom: '1.25rem' }}>
              <button onClick={() => setTeacherDetailTab('profile')} style={{ background: 'none', border: 'none', borderBottom: `2px solid ${teacherDetailTab === 'profile' ? 'var(--portal-accent)' : 'transparent'}`, color: teacherDetailTab === 'profile' ? 'var(--portal-accent)' : 'var(--portal-text-light)', padding: '0.5rem 1rem', cursor: 'pointer', fontWeight: 'bold' }}>
                Profile Mapping
              </button>
              <button onClick={() => setTeacherDetailTab('timetable')} style={{ background: 'none', border: 'none', borderBottom: `2px solid ${teacherDetailTab === 'timetable' ? 'var(--portal-accent)' : 'transparent'}`, color: teacherDetailTab === 'timetable' ? 'var(--portal-accent)' : 'var(--portal-text-light)', padding: '0.5rem 1rem', cursor: 'pointer', fontWeight: 'bold' }}>
                Weekly Timetable
              </button>
            </div>

            {teacherDetailTab === 'profile' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.88rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div><strong>Full Name:</strong> {selectedTeacherDetail.user?.name}</div>
                  <div><strong>Employee ID:</strong> {selectedTeacherDetail.employeeId}</div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div><strong>Email:</strong> {selectedTeacherDetail.user?.email}</div>
                  <div><strong>Phone:</strong> {selectedTeacherDetail.user?.phoneNumber || selectedTeacherDetail.phone || '—'}</div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div><strong>Designation:</strong> {selectedTeacherDetail.designation || '—'}</div>
                  <div><strong>Experience:</strong> {selectedTeacherDetail.experience || '—'}</div>
                </div>
                <div><strong>Qualifications:</strong> {selectedTeacherDetail.qualification || '—'}</div>
                
                <hr style={{ border: '0', borderTop: '1px solid #f0f0f0', margin: '0.5rem 0' }} />
                <h4 style={{ margin: '0 0 0.5rem', color: 'var(--portal-accent)' }}>Class Assignments Mapping</h4>
                <div className="flex gap-2 flex-wrap">
                  {selectedTeacherDetail.teacher_class_sections?.map((tcs: any) => (
                    <span key={tcs.id} className="badge badge-info" style={{ fontSize: '0.78rem' }}>
                      {tcs.class?.name || ''}-{tcs.section?.name || ''} ({tcs.subject?.name || ''})
                    </span>
                  ))}
                  {(!selectedTeacherDetail.teacher_class_sections || selectedTeacherDetail.teacher_class_sections.length === 0) && (
                    <div>No classes assigned.</div>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* Timetable Slots List */}
                <div>
                  <h4 style={{ margin: '0 0 0.5rem', color: 'var(--portal-accent)', fontSize: '0.9rem' }}>Current Timetable Slots</h4>
                  <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                    <table className="custom-table" style={{ margin: 0, fontSize: '0.8rem' }}>
                      <thead>
                        <tr>
                          <th>Day</th>
                          <th>Time</th>
                          <th>Class</th>
                          <th>Room</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {teacherTimetable.map((slot: any) => (
                          <tr key={slot.id}>
                            <td><strong>{slot.dayOfWeek}</strong></td>
                            <td>{slot.startTime} - {slot.endTime}</td>
                            <td>{slot.teacherClassSection?.class?.name || 'Class'}-{slot.teacherClassSection?.section?.name || 'Section'} ({slot.teacherClassSection?.subject?.name || 'Subject'})</td>
                            <td>{slot.room || '—'}</td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-outline"
                                style={{ fontSize: '0.65rem', padding: '2px 6px', color: '#ef4444', borderColor: '#fca5a5' }}
                                onClick={async () => {
                                  if (confirm("Delete this timetable entry?")) {
                                    try {
                                      await api.delete(`/api/admin/timetable/${slot.id}`);
                                      setTeacherTimetable(prev => prev.filter(s => s.id !== slot.id));
                                      showFeedback('Timetable slot deleted!');
                                    } catch (err) {
                                      console.error(err);
                                      alert('Failed to delete slot.');
                                    }
                                  }
                                }}
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                        {teacherTimetable.length === 0 && (
                          <tr>
                            <td colSpan={5} style={{ textAlign: 'center', color: '#94a3b8', padding: '1rem' }}>No timetable slots added yet.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Add Timetable Entry Form */}
                <div style={{ padding: '1rem', backgroundColor: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <h4 style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', fontWeight: 700 }}>Add New Timetable Slot</h4>
                  <form onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newTimetableMappingId) {
                      alert('Please select a class mapping.');
                      return;
                    }
                    try {
                      await api.post(`/api/admin/teachers/${selectedTeacherDetail.id}/timetable`, {
                        teacherClassSectionId: newTimetableMappingId,
                        dayOfWeek: newTimetableDay,
                        startTime: newTimetableStart,
                        endTime: newTimetableEnd,
                        room: newTimetableRoom
                      });
                      // reload timetable
                      const timetableRes = await api.get(`/api/admin/teachers/${selectedTeacherDetail.id}/timetable`);
                      setTeacherTimetable(timetableRes.data.data);
                      showFeedback('Timetable slot added successfully!');
                      setNewTimetableRoom('');
                    } catch (err) {
                      console.error(err);
                      alert('Failed to add timetable slot.');
                    }
                  }} className="flex flex-column gap-3">
                    
                    <div className="form-group">
                      <label style={{ fontSize: '0.75rem' }}>Class Section / Subject Mapping</label>
                      <select className="form-input" style={{ fontSize: '0.8rem', padding: '0.45rem' }} value={newTimetableMappingId} onChange={e => setNewTimetableMappingId(e.target.value)} required>
                        <option value="">— Select Mapping —</option>
                        {selectedTeacherDetail.teacher_class_sections?.map((tcs: any) => (
                          <option key={tcs.id} value={tcs.id}>
                            {tcs.class?.name}-{tcs.section?.name} ({tcs.subject?.name})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <div className="form-group">
                        <label style={{ fontSize: '0.75rem' }}>Day of Week</label>
                        <select className="form-input" style={{ fontSize: '0.8rem', padding: '0.45rem' }} value={newTimetableDay} onChange={e => setNewTimetableDay(e.target.value)}>
                          <option value="MONDAY">Monday</option>
                          <option value="TUESDAY">Tuesday</option>
                          <option value="WEDNESDAY">Wednesday</option>
                          <option value="THURSDAY">Thursday</option>
                          <option value="FRIDAY">Friday</option>
                          <option value="SATURDAY">Saturday</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label style={{ fontSize: '0.75rem' }}>Room No</label>
                        <input type="text" className="form-input" style={{ fontSize: '0.8rem', padding: '0.45rem' }} placeholder="e.g. 102" value={newTimetableRoom} onChange={e => setNewTimetableRoom(e.target.value)} />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <div className="form-group">
                        <label style={{ fontSize: '0.75rem' }}>Start Time</label>
                        <input type="time" className="form-input" style={{ fontSize: '0.8rem', padding: '0.45rem' }} value={newTimetableStart} onChange={e => setNewTimetableStart(e.target.value)} required />
                      </div>
                      <div className="form-group">
                        <label style={{ fontSize: '0.75rem' }}>End Time</label>
                        <input type="time" className="form-input" style={{ fontSize: '0.8rem', padding: '0.45rem' }} value={newTimetableEnd} onChange={e => setNewTimetableEnd(e.target.value)} required />
                      </div>
                    </div>

                    <button type="submit" className="btn btn-primary" style={{ fontSize: '0.8rem', padding: '0.5rem 1rem', alignSelf: 'flex-end' }}>
                      Add Slot
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Set Fee Deadline Modal - Premium UI */}
      {showDeadlineModal && (
        <div className="portal-modal-backdrop" style={{ zIndex: 100 }} onClick={() => setShowDeadlineModal(false)}>
          <div className="portal-modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '480px', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Bell size={20} style={{ color: 'var(--portal-accent)' }} />
                  <span>Set Fee Deadline</span>
                </h3>
                <p style={{ margin: '0.5rem 0 0 0', fontSize: '0.82rem', color: 'var(--portal-text-secondary)' }}>
                  Configure payment deadlines for specific fee components.
                </p>
              </div>
              <button onClick={() => setShowDeadlineModal(false)} style={{ background: 'none', border: 'none', color: 'var(--portal-text-light)', cursor: 'pointer', padding: '0.25rem' }}>
                ✕
              </button>
            </div>

            <div>
              <form onSubmit={e => {
                e.preventDefault();
                if (editDeadlineId) {
                  updateDeadlineMutation.mutate({ id: editDeadlineId, className: 'ALL', feeComponent: deadlineComponent, deadlineDate });
                } else {
                  setDeadlineMutation.mutate({ className: 'ALL', feeComponent: deadlineComponent, deadlineDate });
                }
              }}>
                <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--portal-text)', marginBottom: '0.5rem' }}>Fee Component</label>
                  <select className="form-input" style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--portal-border-color)', backgroundColor: 'var(--portal-bg)', transition: 'border-color 0.2s' }} value={deadlineComponent} onChange={e => setDeadlineComponent(e.target.value)} required>
                    <option value="">-- Select Fee Type --</option>
                    <option value="Registration Fee">Registration Fee</option>
                    <option value="Admission Fee">Admission Fee</option>
                    <option value="Security Deposit">Security Deposit</option>
                    <option value="Tuition Fee">Tuition Fee</option>
                    <option value="Annual Development Fee">Annual Development Fee</option>
                    <option value="Computer & Smart Class Fee">Computer & Smart Class Fee</option>
                    <option value="Library Fee">Library Fee</option>
                    <option value="Laboratory Fee">Laboratory Fee</option>
                    <option value="Sports & Physical Education">Sports & Physical Education</option>
                    <option value="Art & Cultural Activities">Art & Cultural Activities</option>
                    <option value="Examination Fee">Examination Fee</option>
                    <option value="Student Diary & ID Card">Student Diary & ID Card</option>
                    <option value="Medical & Health Check-up">Medical & Health Check-up</option>
                    <option value="Transportation Fee">Transportation Fee</option>
                  </select>
                </div>
                
                <div className="form-group" style={{ marginBottom: '2rem' }}>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: 'var(--portal-text)', marginBottom: '0.5rem' }}>Deadline Date</label>
                  <input type="date" className="form-input" style={{ width: '100%', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--portal-border-color)', backgroundColor: 'var(--portal-bg)' }} value={deadlineDate} onChange={e => setDeadlineDate(e.target.value)} required />
                </div>
                
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem', paddingTop: '1.5rem', borderTop: '1px solid var(--portal-border-light)' }}>
                  <button type="button" className="btn btn-outline" onClick={() => setShowDeadlineModal(false)}>Cancel</button>
                  <button type="submit" className="btn btn-primary" disabled={setDeadlineMutation.isPending || updateDeadlineMutation.isPending}>
                    {(setDeadlineMutation.isPending || updateDeadlineMutation.isPending) ? 'Saving...' : (editDeadlineId ? 'Update Deadline' : 'Confirm Deadline')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
