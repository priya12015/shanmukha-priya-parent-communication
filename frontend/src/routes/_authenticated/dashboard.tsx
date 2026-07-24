import { createFileRoute, redirect } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { useAuthStore } from '@/features/authentication/store/auth-store'
import { useAuth } from '@/features/authentication/hooks/use-auth'
import { authService } from '@/features/authentication/services/auth-service'
import ParentPortal from '@/portals/ParentPortal'
import TeacherPortal from '@/portals/TeacherPortal'
import ManagementPortal from '@/portals/ManagementPortal'
import { Sparkles, Users, Megaphone, CheckCircle } from 'lucide-react'
import type { User } from '@/features/authentication/types/auth-types'
import type { PtmNotification } from '@/App'

// Map the login-tab label to the DB role string
const tabToDbRole = (tab: string): string =>
  tab === 'management' ? 'admin' : tab.toLowerCase();

export const Route = createFileRoute('/_authenticated/dashboard')({
  validateSearch: z.object({
    tab: z.string().optional(),
    via: z.string().optional(),           // 'google' after OAuth redirect
    expectedRole: z.string().optional(),  // role tab the user selected before OAuth
  }),

  // Runs BEFORE the component mounts — no flash of wrong portal.
  beforeLoad: async ({ search }) => {
    if (search.via !== 'google' || !search.expectedRole) {
      return { oauthSuccess: false };
    }

    const user = useAuthStore.getState().user;
    if (!user) return { oauthSuccess: false };

    const actualRole = user.role.toLowerCase();
    const expectedRole = tabToDbRole(search.expectedRole);

    if (actualRole !== expectedRole) {
      // Mismatch — clear client session and fire server logout in the background.
      useAuthStore.getState().clearUser();
      authService.logout().catch(() => {});

      const roleLabel =
        actualRole === 'admin'
          ? 'Management'
          : actualRole.charAt(0).toUpperCase() + actualRole.slice(1);
      const selectedLabel =
        search.expectedRole.charAt(0).toUpperCase() + search.expectedRole.slice(1);

      throw redirect({
        to: '/login',
        search: {
          error: `This Google account is a ${roleLabel} account, not ${selectedLabel}. Please select the correct portal tab and try again.`,
        },
      });
    }

    // Role matches — signal the component to show a success banner.
    return { oauthSuccess: true };
  },

  component: DashboardPage,
})

function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const { logout } = useAuth();

  // oauthSuccess is set in beforeLoad — true only when via=google and role matched.
  const { oauthSuccess: initialOauthSuccess } = Route.useRouteContext();
  const [oauthSuccess, setOauthSuccess] = useState(initialOauthSuccess ?? false);

  // Auto-dismiss success banner after 4 s (only fires once on mount)
  useState(() => {
    if (!initialOauthSuccess) return;
    const t = setTimeout(() => setOauthSuccess(false), 4000);
    return () => clearTimeout(t);
  });

  const getPortalUser = (authUser: User) => {
    const role = authUser.role.toLowerCase();

    if (role === 'parent') {
      return {
        ...authUser,
        role,
        avatarUrl: authUser.image || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=100',
        title: 'Parent Portal',
      };
    }

    if (role === 'teacher') {
      return {
        ...authUser,
        role,
        avatarUrl: authUser.image || 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=100',
        title: 'Teacher Portal',
        school: 'Westview International',
      };
    }

    return {
      ...authUser,
      role: 'management',
      avatarUrl: authUser.image || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&q=80&w=100',
      title: 'Management Console',
      school: 'Academic Clarity Group',
    };
  };

  // Shared state: students roster (for Teacher / Parent)
  const [students] = useState<any[]>([
    { roll: '01', name: 'Arjun Verma', initials: 'AV', color: '#3b82f6', status: 'P', history: ['P', 'P', 'P', 'P', 'P'] },
    { roll: '02', name: 'Aarav S.', initials: 'AS', color: '#ef4444', status: 'A', history: ['A', 'P', 'A', 'P', 'A'] },
    { roll: '03', name: 'Dev Patel', initials: 'DP', color: '#6366f1', status: 'L', history: ['P', 'L', 'P', 'P', 'P'] },
    { roll: '04', name: 'Ananya K.', initials: 'AK', color: '#10b981', status: 'P', history: ['P', 'P', 'P', 'P', 'P'] }
  ]);

  // Shared state: recently added students (for Management Dashboard)
  const [, setStudentsList] = useState<any[]>([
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

  const handleLogout = () => {
    if (user) {
      addLog(`User ${user.name} logged out.`);
    }
    logout();
  };

  if (!user) return null;

  const portalUser = getPortalUser(user);

  const OAuthSuccessBanner = oauthSuccess ? (
    <div style={{
      position: 'fixed', top: 20, left: '50%', transform: 'translateX(-50%)',
      zIndex: 9999, display: 'flex', alignItems: 'center', gap: 10,
      background: 'linear-gradient(135deg, #10b981, #059669)',
      color: '#fff', padding: '12px 24px', borderRadius: 12,
      boxShadow: '0 8px 32px rgba(16,185,129,0.4)',
      fontFamily: 'Inter, sans-serif', fontWeight: 600, fontSize: 15,
      animation: 'fadeInDown 0.3s ease',
    }}>
      <CheckCircle size={20} />
      <span>Signed in with Google successfully!</span>
    </div>
  ) : null;

  switch (user.role.toLowerCase()) {
    case 'parent':
      return (
        <>
          {OAuthSuccessBanner}
          <ParentPortal
            user={portalUser}
            onLogout={handleLogout}
            students={students}
            addLog={addLog}
            ptmNotifications={ptmNotifications}
            addPtmNotification={addPtmNotification}
            updatePtmNotification={updatePtmNotification}
            markPtmRead={markPtmRead}
          />
        </>
      );
    case 'teacher':
      return (
        <>
          {OAuthSuccessBanner}
          <TeacherPortal
            user={portalUser}
            onLogout={handleLogout}
            students={students}
            addLog={addLog}
            ptmNotifications={ptmNotifications}
            addPtmNotification={addPtmNotification}
            updatePtmNotification={updatePtmNotification}
            markPtmRead={markPtmRead}
          />
        </>
      );
    case 'admin':
    case 'management':
      return (
        <>
          {OAuthSuccessBanner}
          <ManagementPortal
            user={portalUser}
            onLogout={handleLogout}
            activityLog={activityLog}
            addLog={addLog}
            setStudentsList={setStudentsList}
          />
        </>
      );
    default:
      return <div>Access Denied</div>;
  }
}
