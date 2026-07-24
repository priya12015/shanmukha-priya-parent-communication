import { useState } from 'react';
import LoginPortal from './components/LoginPortal';
import ParentPortal from './portals/ParentPortal';
import TeacherPortal from './portals/TeacherPortal';
import ManagementPortal from './portals/ManagementPortal';
import { Sparkles, Users, Megaphone } from 'lucide-react';

// ── Shared PTM Notification Type ──────────────────────────────────────────────
export interface PtmNotification {
  id: string;
  type: 'PARENT_BOOKED' | 'TEACHER_BOOKED' | 'TEACHER_ACCEPTED' | 'TEACHER_DECLINED' | 'PARENT_CONFIRMED' | 'PARENT_DECLINED';
  fromRole: 'parent' | 'teacher';
  toRole: 'parent' | 'teacher';
  studentName: string;
  teacherName: string;
  parentName: string;
  dateTime: string;
  reason?: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CONFIRMED';
  createdAt: string;
  read: boolean;
}

function App() {
  const [user, setUser] = useState<any>(() => {
    try {
      const stored = localStorage.getItem('parent-portal-user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  // Shared state: students roster (for Teacher / Parent)
  const [students] = useState<any[]>([
    { roll: '01', name: 'Arjun Verma', initials: 'AV', color: '#3b82f6', status: 'P', history: ['P', 'P', 'P', 'P', 'P'] },
    { roll: '02', name: 'Aarav S.', initials: 'AS', color: '#ef4444', status: 'A', history: ['A', 'P', 'A', 'P', 'A'] },
    { roll: '03', name: 'Dev Patel', initials: 'DP', color: '#6366f1', status: 'L', history: ['P', 'L', 'P', 'P', 'P'] },
    { roll: '04', name: 'Ananya K.', initials: 'AK', color: '#10b981', status: 'P', history: ['P', 'P', 'P', 'P', 'P'] }
  ]);

  // Shared state: recently added students (for Management Dashboard)
  const [studentsList, setStudentsList] = useState<any[]>([
    { id: 1, name: 'Amit Sharma', grade: 'Grade 10', status: 'VERIFIED', added: '2h ago' },
    { id: 2, name: 'Priya Roy', grade: 'Grade 8', status: 'PENDING', added: '5h ago' },
    { id: 3, name: 'Rahul Verma', grade: 'Grade 12', status: 'VERIFIED', added: 'Yesterday' }
  ]);

  // Shared state: activity logs (for Management Dashboard)
  const [activityLog, setActivityLog] = useState<any[]>([
    { 
      id: 1, 
      text: 'System added 24 new student profiles from Registrar.', 
      time: 'Today at 10:45 AM',
      icon: <Users size={14} />,
      iconBg: 'var(--portal-primary-light)',
      iconColor: 'var(--portal-primary)'
    },
    { 
      id: 2, 
      text: 'Monthly Newsletter distributed via Agentic Outreach.', 
      time: 'Today at 09:15 AM',
      icon: <Megaphone size={14} />,
      iconBg: 'var(--portal-accent-purple-bg)',
      iconColor: 'var(--portal-accent-purple)'
    },
    { 
      id: 3, 
      text: 'AI flagged 3 unusual parent inquiry patterns.', 
      time: 'Yesterday at 04:30 PM',
      icon: <Sparkles size={14} />,
      iconBg: 'var(--portal-danger-bg)',
      iconColor: 'var(--portal-danger)'
    }
  ]);

  // ── Shared PTM Notification Bus ────────────────────────────────────────────
  const [ptmNotifications, setPtmNotifications] = useState<PtmNotification[]>([]);

  const addPtmNotification = (notif: Omit<PtmNotification, 'id' | 'createdAt' | 'read'>): string => {
    const newId = `ptm-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
    const newNotif: PtmNotification = {
      ...notif,
      id: newId,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: false,
    };
    setPtmNotifications(prev => [newNotif, ...prev]);
    return newId;
  };

  const updatePtmNotification = (id: string, changes: Partial<PtmNotification>) => {
    setPtmNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, ...changes } : n))
    );
  };

  const markPtmRead = (id: string) => {
    setPtmNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, read: true } : n))
    );
  };
  // ──────────────────────────────────────────────────────────────────────────

  // Add a new log to the activity feed
  const addLog = (text: string) => {
    const timeNow = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newLog = {
      id: Date.now(),
      text,
      time: `Today at ${timeNow}`,
      icon: <Sparkles size={14} />,
      iconBg: 'var(--portal-success-bg)',
      iconColor: 'var(--portal-success)'
    };
    setActivityLog(prev => [newLog, ...prev]);
  };

  const handleLogin = (userData: any) => {
    setUser(userData);
    try {
      localStorage.setItem('parent-portal-user', JSON.stringify(userData));
    } catch (err) {
      console.error('Failed to save user to localStorage', err);
    }
    addLog(`User ${userData.name} logged in as ${userData.role.toUpperCase()}.`);
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (err) {
      console.error('Server logout failed:', err);
    } finally {
      if (user) addLog(`User ${user.name} logged out.`);
      setUser(null);
      try {
        localStorage.removeItem('parent-portal-user');
        localStorage.clear();
        sessionStorage.clear();
      } catch {
        // Ignore storage errors on logout
      }
    }
  };

  if (!user) {
    return <LoginPortal onLogin={handleLogin} />;
  }

  switch (user.role) {
    case 'parent':
      return (
        <ParentPortal 
          user={user} 
          onLogout={handleLogout} 
          students={students} 
          addLog={addLog}
          ptmNotifications={ptmNotifications}
          addPtmNotification={addPtmNotification}
          updatePtmNotification={updatePtmNotification}
          markPtmRead={markPtmRead}
        />
      );
    case 'teacher':
      return (
        <TeacherPortal
          user={user}
          onLogout={handleLogout}
          students={studentsList}
          addLog={addLog}
          ptmNotifications={ptmNotifications}
          addPtmNotification={addPtmNotification}
          updatePtmNotification={updatePtmNotification}
          markPtmRead={markPtmRead}
        />
      );
    case 'management':
      return <ManagementPortal user={user} onLogout={handleLogout} activityLog={activityLog} addLog={addLog} setStudentsList={setStudentsList} />;
    default:
      return <LoginPortal onLogin={handleLogin} />;
  }
}

export default App;
