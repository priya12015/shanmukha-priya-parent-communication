import React, { useState, useEffect } from 'react';
import { api } from '@/services/api';
import { 
  Menu,
  ChevronLeft, 
  ChevronRight, 
  Search, 
  Bell, 
  Settings as SettingsIcon, 
  LogOut, 
  User, 
  Lock, 
  Globe, 
  Shield, 
  Info, 
  MessageSquare, 
  CheckCircle2, 
  ChevronDown
} from 'lucide-react';
import Dropdown from '../shared/Dropdown';

export interface NavigationItem {
  name: string;
  icon: React.ComponentType<{ size: number; className?: string }>;
  badgeCount?: number;
}

interface DashboardShellProps {
  user: {
    name: string;
    role: string;
    email?: string;
    avatarUrl?: string;
  };
  navigationItems: NavigationItem[];
  activeTab: string;
  onTabChange: (tab: string) => void;
  onLogout: () => void;
  unreadNotificationsCount?: number;
  studentSwitcher?: React.ReactNode; // Optional switcher for Parent Portal
  children: React.ReactNode;
  
  // Settings callbacks (to wire up with portals if they have real backend logic)
  onSaveProfile?: (data: { name: string; email: string; phone?: string; designation?: string }) => Promise<void>;
  onSavePassword?: (newPass: string, currentPass: string) => Promise<void>;
}

export default function DashboardShell({
  user,
  navigationItems,
  activeTab,
  onTabChange,
  onLogout,
  unreadNotificationsCount = 0,
  studentSwitcher,
  children,
  onSaveProfile,
  onSavePassword
}: DashboardShellProps) {
  // Sidebar collapsed state (persisted in localStorage)
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('sidebar-collapsed') === 'true';
    } catch {
      return false;
    }
  });

  // Mobile/Tablet responsive states
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // ── Notifications Dropdown Logic ──
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(unreadNotificationsCount);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    setUnreadCount(unreadNotificationsCount);
  }, [unreadNotificationsCount]);

  const getRoutesForRole = (roleName: string) => {
    const roleLower = roleName.toLowerCase();
    if (roleLower.includes('admin') || roleLower.includes('administrator')) {
      return {
        list: '/api/admin/notifications',
        count: '/api/admin/notifications/unread/count',
        read: (id: string) => `/api/admin/notifications/${id}/read`,
        readAll: '/api/admin/notifications/read-all'
      };
    } else if (roleLower.includes('teacher')) {
      return {
        list: '/api/teacher/notifications',
        count: '/api/teacher/notifications/unread/count',
        read: (id: string) => `/api/teacher/notifications/${id}/read`,
        readAll: '/api/teacher/notifications/read-all'
      };
    } else {
      return {
        list: '/api/parent/notifications',
        count: '/api/parent/notifications/unread/count',
        read: (id: string) => `/api/parent/notifications/${id}/read`,
        readAll: '/api/parent/notifications/read/all'
      };
    }
  };

  const routes = getRoutesForRole(user.role);

  const fetchNotifs = async () => {
    try {
      const [listRes, countRes] = await Promise.all([
        api.get(routes.list),
        api.get(routes.count)
      ]);
      setNotifications(listRes.data.data || []);
      setUnreadCount(countRes.data.data.unreadCount || 0);
    } catch (err) {
      console.error('[DashboardShell] Error loading notifications:', err);
    }
  };

  useEffect(() => {
    fetchNotifs();
    const interval = setInterval(fetchNotifs, 15000); // Poll every 15 seconds
    return () => clearInterval(interval);
  }, [user.role]);

  // Close notifications on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkAsRead = async (notifId: string) => {
    try {
      await api.put(routes.read(notifId));
      setNotifications(prev => prev.map(n => n.id === notifId ? { ...n, isRead: true } : n));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err) {
      console.error('[DashboardShell] Failed to mark read:', err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.put(routes.readAll);
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('[DashboardShell] Failed to mark all read:', err);
    }
  };

  // Handle window resizing to adjust states
  useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth;
      const mobile = width < 768;
      const tablet = width >= 768 && width < 1024;
      setIsMobile(mobile);
      
      if (mobile) {
        setIsCollapsed(true);
      } else if (tablet) {
        setIsCollapsed(true);
      }
    };
    
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Settings Sub-tab state
  const [settingsTab, setSettingsTab] = useState<'profile' | 'password' | 'notifications' | 'appearance' | 'security' | 'language' | 'about' | 'support'>('profile');
  const [feedback, setFeedback] = useState('');

  // Save collapsed state
  useEffect(() => {
    try {
      localStorage.setItem('sidebar-collapsed', String(isCollapsed));
    } catch (err) {
      console.error(err);
    }
  }, [isCollapsed]);

  const triggerFeedback = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3000);
  };

  // Reusable settings forms state
  const [profileName, setProfileName] = useState(user.name);
  const [profileEmail, setProfileEmail] = useState(user.email || '');
  const [profilePhone, setProfilePhone] = useState('9876543210');
  const [profileDesignation, setProfileDesignation] = useState(user.role === 'teacher' ? 'Senior Educator' : 'Staff');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passError, setPassError] = useState('');

  // Support state
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');



  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (onSaveProfile) {
      try {
        await onSaveProfile({ 
          name: profileName, 
          email: profileEmail, 
          phone: profilePhone, 
          designation: profileDesignation 
        });
        triggerFeedback('Profile settings updated successfully!');
      } catch (err) {
        triggerFeedback('Profile update failed.');
      }
    } else {
      triggerFeedback('Profile settings saved (simulation).');
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      setPassError('Current password is required');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('Passwords do not match');
      return;
    }
    setPassError('');
    if (onSavePassword) {
      try {
        await onSavePassword(newPassword, currentPassword);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        triggerFeedback('Password updated successfully!');
      } catch (err) {
        setPassError('Password update failed.');
      }
    } else {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      triggerFeedback('Password changed successfully (simulation).');
    }
  };

  // Define profile dropdown options
  const profileDropdownItems = [
    { label: 'Profile Details', icon: User, onClick: () => { onTabChange('Settings'); setSettingsTab('profile'); } },
    { label: 'Portal Settings', icon: SettingsIcon, onClick: () => { onTabChange('Settings'); setSettingsTab('notifications'); } },
    { label: 'Privacy & Security', icon: Shield, onClick: () => { onTabChange('Settings'); setSettingsTab('security'); } },
    { label: 'Sign Out', icon: LogOut, danger: true, onClick: onLogout }
  ];

  return (
    <div className="portal-layout">
      {/* ── Mobile Sidebar Backdrop Overlay ── */}
      {isMobile && isMobileOpen && (
        <div 
          onClick={() => setIsMobileOpen(false)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.4)',
            backdropFilter: 'blur(4px)',
            zIndex: 45,
            transition: 'opacity 300ms ease'
          }}
        />
      )}

      {/* ── Fixed Sidebar ── */}
      <aside 
        className="sidebar"
        style={{
          width: isMobile ? '250px' : (isCollapsed ? '72px' : '250px'),
          transition: 'width 300ms cubic-bezier(0.4, 0, 0.2, 1), left 300ms cubic-bezier(0.4, 0, 0.2, 1)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '1.25rem 0.75rem',
          height: '100vh',
          position: isMobile ? 'fixed' : 'relative',
          left: isMobile ? (isMobileOpen ? '0' : '-250px') : undefined,
          top: isMobile ? 0 : undefined,
          zIndex: 50,
          backgroundColor: 'var(--portal-bg-sidebar)',
          borderRight: '1px solid var(--portal-border-color)',
          overflowY: 'auto',
          overflowX: 'hidden',
          flexShrink: 0
        }}
      >
        <div>
          {/* Sidebar Logo Header */}
          <div 
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: (isCollapsed && !isMobile) ? 'center' : 'space-between',
              marginBottom: '1.75rem',
              padding: '0 0.5rem',
              minHeight: '44px'
            }}
          >
            {!isCollapsed || isMobile ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, var(--portal-accent) 0%, #f97316 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'white',
                  fontWeight: 'bold',
                  fontSize: '1rem',
                  flexShrink: 0
                }}>
                  Edu
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--portal-text-primary)' }}>EduConnect</span>
                  <span className="sidebar-logo-subtitle" style={{ color: 'var(--portal-text-light)', fontSize: '0.7rem', textTransform: 'uppercase' }}>
                    {user.role}
                  </span>
                </div>
              </div>
            ) : (
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, var(--portal-accent) 0%, #f97316 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'white',
                fontWeight: 'bold',
                fontSize: '1rem'
              }}>
                Ed
              </div>
            )}
            
            {/* Collapse toggle button */}
            {!isCollapsed && !isMobile && (
              <button 
                onClick={() => setIsCollapsed(true)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--portal-text-light)', display: 'flex', alignItems: 'center' }}
              >
                <ChevronLeft size={16} />
              </button>
            )}
          </div>

          {/* Collapsed expand helper */}
          {isCollapsed && !isMobile && (
            <button 
              onClick={() => setIsCollapsed(false)}
              style={{
                background: 'var(--portal-primary-light)',
                border: '1px solid var(--portal-border-color)',
                borderRadius: '50%',
                width: '24px',
                height: '24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1.5rem',
                cursor: 'pointer',
                color: 'var(--portal-primary)'
              }}
            >
              <ChevronRight size={14} />
            </button>
          )}

          {/* Navigation Links */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            {navigationItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.name;
              return (
                <button
                  key={item.name}
                  type="button"
                  className={`sidebar-link ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    onTabChange(item.name);
                    if (isMobile) setIsMobileOpen(false);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: (isCollapsed && !isMobile) ? 'center' : 'flex-start',
                    gap: (isCollapsed && !isMobile) ? '0' : '0.85rem',
                    width: '100%',
                    padding: '0.65rem 0.85rem',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    transition: 'all 200ms ease',
                    textAlign: 'left',
                    position: 'relative'
                  }}
                  title={(isCollapsed && !isMobile) ? item.name : undefined}
                >
                  <Icon size={18} />
                  {(!isCollapsed || isMobile) && <span style={{ fontSize: '0.875rem', fontWeight: isActive ? 600 : 500 }}>{item.name}</span>}
                  
                  {/* Indicator for collapsed unread state */}
                  {item.badgeCount && item.badgeCount > 0 && (
                    <span 
                      style={{
                        position: (isCollapsed && !isMobile) ? 'absolute' : 'static',
                        top: (isCollapsed && !isMobile) ? '4px' : 'auto',
                        right: (isCollapsed && !isMobile) ? '4px' : 'auto',
                        marginLeft: (isCollapsed && !isMobile) ? '0' : 'auto',
                        backgroundColor: 'var(--portal-danger)',
                        color: 'white',
                        fontSize: '0.65rem',
                        padding: '2px 6px',
                        borderRadius: '10px',
                        fontWeight: 'bold'
                      }}
                    >
                      {item.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer options */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', borderTop: '1px solid var(--portal-border-color)', paddingTop: '1rem' }}>
          <button
            type="button"
            className={`sidebar-link ${activeTab === 'Settings' ? 'active' : ''}`}
            onClick={() => {
              onTabChange('Settings');
              if (isMobile) setIsMobileOpen(false);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: (isCollapsed && !isMobile) ? 'center' : 'flex-start',
              gap: (isCollapsed && !isMobile) ? '0' : '0.85rem',
              width: '100%',
              padding: '0.65rem 0.85rem',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              transition: 'all 200ms ease',
              textAlign: 'left'
            }}
            title={(isCollapsed && !isMobile) ? 'Settings' : undefined}
          >
            <SettingsIcon size={18} />
            {(!isCollapsed || isMobile) && <span style={{ fontSize: '0.875rem' }}>Settings</span>}
          </button>
        </div>
      </aside>

      {/* ── Main Content Shell ── */}
      <div 
        className="main-wrapper"
        style={{
          minWidth: 0,
          flexGrow: 1
        }}
      >
        {/* Sticky top navbar */}
        <header 
          className="portal-header animate-fade-in"
          style={{
            background: 'var(--portal-bg-card)',
            borderBottom: '1px solid var(--portal-border-color)',
            padding: isMobile ? '0.75rem 1rem' : '0.75rem 2rem',
            position: 'sticky',
            top: 0,
            zIndex: 40,
            boxShadow: 'var(--portal-shadow-sm)',
            height: '64px',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center'
          }}
        >
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%'
          }}>
            {/* Left: Mobile Toggle & Search Bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, maxWidth: isMobile ? 'fit-content' : '400px' }}>
              {isMobile && (
                <button
                  type="button"
                  onClick={() => setIsMobileOpen(true)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--portal-text-secondary)',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0.4rem',
                    borderRadius: '6px'
                  }}
                >
                  <Menu size={20} />
                </button>
              )}
              
              {!isMobile && (
                <div style={{ position: 'relative', width: '100%' }}>
                  <Search size={15} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--portal-text-light)' }} />
                  <input
                    type="text"
                    placeholder="Search roster, directories & notifications..."
                    className="form-input"
                    style={{
                      width: '100%',
                      paddingLeft: '2.35rem',
                      paddingRight: '1rem',
                      paddingTop: '0.45rem',
                      paddingBottom: '0.45rem',
                      borderRadius: '999px',
                      border: '1px solid var(--portal-border-color)',
                      background: 'var(--portal-bg-app)',
                      fontSize: '0.83rem',
                      color: 'var(--portal-text-primary)',
                      outline: 'none'
                    }}
                  />
                </div>
              )}
            </div>

            {/* Right: Actions, notifications, settings, and profile switcher */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginLeft: 'auto' }}>
              {/* Student switcher (Parents switch children accounts) */}
              {studentSwitcher}

              {/* Notifications Dropdown */}
              <div ref={notifRef} style={{ position: 'relative', display: 'inline-block' }}>
                <button 
                  type="button" 
                  className="header-icon-btn"
                  onClick={() => setIsNotifOpen(!isNotifOpen)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--portal-text-secondary)',
                    cursor: 'pointer',
                    padding: '0.4rem',
                    borderRadius: '50%',
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <Bell size={18} />
                  {unreadCount > 0 && (
                    <span style={{
                      position: 'absolute',
                      top: '-6px',
                      right: '-6px',
                      backgroundColor: 'var(--portal-danger)',
                      color: 'white',
                      fontSize: '0.62rem',
                      fontWeight: 'bold',
                      minWidth: '15px',
                      height: '15px',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 2px'
                    }}>
                      {unreadCount}
                    </span>
                  )}
                </button>

                {isNotifOpen && (
                  <div
                    className="animate-fade-in"
                    style={{
                      position: 'absolute',
                      top: '100%',
                      right: 0,
                      marginTop: '0.5rem',
                      width: '380px',
                      maxHeight: '450px',
                      backgroundColor: 'var(--portal-bg-card)',
                      borderRadius: '12px',
                      border: '1px solid var(--portal-border-color)',
                      boxShadow: 'var(--portal-shadow-lg)',
                      zIndex: 1000,
                      display: 'flex',
                      flexDirection: 'column',
                      overflow: 'hidden'
                    }}
                  >
                    {/* Dropdown Header */}
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.85rem 1.25rem',
                      borderBottom: '1px solid var(--portal-border-color)',
                      backgroundColor: 'var(--portal-bg-app)'
                    }}>
                      <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--portal-text-primary)' }}>
                        Notifications ({unreadCount})
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--portal-accent)',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            padding: 0
                          }}
                        >
                          Mark all as read
                        </button>
                      )}
                    </div>

                    {/* Dropdown Body */}
                    <div style={{ overflowY: 'auto', flex: 1, maxHeight: '350px' }}>
                      {notifications.filter(n => !n.isRead).length > 0 ? (
                        notifications.filter(n => !n.isRead).map((notif) => (
                          <div
                            key={notif.id}
                            onClick={() => {
                              if (!notif.isRead) {
                                handleMarkAsRead(notif.id);
                              }
                              setIsNotifOpen(false);
                              // If this is a complaint raised, navigate to complaints tab
                              if (notif.type === 'COMPLAINT_RAISED' || notif.type === 'COMPLAINT_REPLY') {
                                onTabChange('Complaints');
                              } else {
                                onTabChange('Notifications');
                              }
                            }}
                            style={{
                              padding: '0.85rem 1.25rem',
                              borderBottom: '1px solid var(--portal-border-color)',
                              cursor: 'pointer',
                              display: 'flex',
                              gap: '0.75rem',
                              alignItems: 'start',
                              backgroundColor: notif.isRead ? 'transparent' : 'var(--portal-primary-light)',
                              transition: 'background-color 150ms ease'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = 'var(--portal-bg-app)';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = notif.isRead ? 'transparent' : 'var(--portal-primary-light)';
                            }}
                          >
                            {/* Unread indicator */}
                            {!notif.isRead && (
                              <div style={{
                                width: '6px',
                                height: '6px',
                                borderRadius: '50%',
                                backgroundColor: 'var(--portal-accent)',
                                marginTop: '6px',
                                flexShrink: 0
                              }} />
                            )}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', width: '100%' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--portal-text-primary)' }}>
                                  {notif.title}
                                </span>
                                <span style={{ fontSize: '0.7rem', color: 'var(--portal-text-light)' }}>
                                  {new Date(notif.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <span style={{ fontSize: '0.78rem', color: 'var(--portal-text-secondary)', lineHeight: '1.25', wordBreak: 'break-word' }}>
                                {notif.message}
                              </span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div style={{
                          padding: '3rem 1.5rem',
                          textAlign: 'center',
                          color: 'var(--portal-text-light)',
                          fontSize: '0.8rem',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '0.5rem'
                        }}>
                          <Bell size={24} style={{ opacity: 0.4, color: 'var(--portal-text-light)' }} />
                          <span>No updates at the moment</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Dropdown Menu */}
              <Dropdown
                trigger={
                  <div className="header-profile-pill" style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', padding: '0.35rem 0.75rem', borderRadius: '999px', border: '1px solid var(--portal-border-color)', background: 'var(--portal-bg-app)', cursor: 'pointer' }}>
                    <div style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '50%',
                      background: 'linear-gradient(135deg, var(--portal-accent) 0%, #f97316 100%)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'white',
                      fontWeight: 'bold',
                      fontSize: '0.75rem',
                      flexShrink: 0
                    }}>
                      {user.name.substring(0, 2).toUpperCase()}
                    </div>
                    {!isMobile && (
                      <>
                        <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--portal-text-primary)' }}>{user.name}</span>
                        <ChevronDown size={12} style={{ color: 'var(--portal-text-light)' }} />
                      </>
                    )}
                  </div>
                }
                items={profileDropdownItems}
              />
            </div>
          </div>
        </header>

        {/* ── Page Body ── */}
        <main className="page-container">
          {/* Settings Tab UI Hijack */}
          {activeTab === 'Settings' ? (
            <div className="animate-fade-in flex flex-column gap-5">
              <div className="page-header" style={{ marginBottom: '1.5rem' }}>
                <h1 className="page-title">Portal Settings</h1>
                <p className="page-subtitle">Configure your personal preferences, credentials, and notification settings.</p>
              </div>

              {/* Feedback Alert */}
              {feedback && (
                <div className="feedback-banner" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', animation: 'pulse-glow 2s infinite' }}>
                  <CheckCircle2 size={18} />
                  <span>{feedback}</span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: '2rem', alignItems: 'start' }}>
                {/* Left: Navigation Sub-tabs */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', backgroundColor: 'var(--portal-bg-sidebar)', padding: '0.75rem', borderRadius: '12px', border: '1px solid var(--portal-border-color)' }}>
                  {[
                    { id: 'profile', label: 'Profile Details', icon: User },
                    { id: 'password', label: 'Password Security', icon: Lock },
                    { id: 'notifications', label: 'Notifications', icon: Bell },
                    { id: 'security', label: 'Session Security', icon: Shield },
                    { id: 'language', label: 'Language', icon: Globe },
                    { id: 'support', label: 'Support & Help', icon: MessageSquare },
                    { id: 'about', label: 'About', icon: Info }
                  ].map((subTab) => {
                    const SubIcon = subTab.icon;
                    const isSubActive = settingsTab === subTab.id;
                    return (
                      <button
                        key={subTab.id}
                        onClick={() => setSettingsTab(subTab.id as any)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.75rem',
                          padding: '0.6rem 0.85rem',
                          borderRadius: '8px',
                          border: 'none',
                          cursor: 'pointer',
                          fontWeight: isSubActive ? 600 : 500,
                          fontSize: '0.85rem',
                          backgroundColor: isSubActive ? 'var(--portal-primary-light)' : 'transparent',
                          color: isSubActive ? 'var(--portal-primary)' : 'var(--portal-text-secondary)',
                          textAlign: 'left',
                          transition: 'all 150ms ease'
                        }}
                      >
                        <SubIcon size={16} />
                        <span>{subTab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Right: Active Tab workspace */}
                <div className="dashboard-panel" style={{ padding: '2rem' }}>
                  {settingsTab === 'profile' && (
                    <form onSubmit={handleProfileSubmit} className="flex flex-column gap-3">
                      <h3 style={{ margin: '0 0 1rem' }}>Personal Profile</h3>
                      <div className="form-group">
                        <label>Full Name</label>
                        <input 
                          type="text" 
                          className="form-input" 
                          value={profileName} 
                          onChange={(e) => setProfileName(e.target.value)} 
                          required 
                        />
                      </div>
                      <div className="form-group">
                        <label>Email Address</label>
                        <input 
                          type="email" 
                          className="form-input" 
                          value={profileEmail} 
                          onChange={(e) => setProfileEmail(e.target.value)} 
                          required 
                        />
                      </div>
                      {user.role === 'teacher' && (
                        <div className="form-group">
                          <label>Designation</label>
                          <input 
                            type="text" 
                            className="form-input" 
                            value={profileDesignation} 
                            onChange={(e) => setProfileDesignation(e.target.value)} 
                          />
                        </div>
                      )}
                      <div className="form-group">
                        <label>Mobile Number (Exactly 10 digits)</label>
                        <input 
                          type="text" 
                          className="form-input" 
                          value={profilePhone} 
                          onChange={(e) => setProfilePhone(e.target.value)} 
                          required 
                        />
                      </div>
                      <button type="submit" className="btn btn-primary" style={{ width: 'fit-content', marginTop: '0.75rem' }}>
                        Save Profile Updates
                      </button>
                    </form>
                  )}

                  {settingsTab === 'password' && (
                    <form onSubmit={handlePasswordSubmit} className="flex flex-column gap-3">
                      <h3 style={{ margin: '0 0 1rem' }}>Credentials Security</h3>
                      <div className="form-group">
                        <label>Current Password</label>
                        <input 
                          type="password" 
                          className="form-input" 
                          placeholder="Type your current password" 
                          value={currentPassword} 
                          onChange={(e) => setCurrentPassword(e.target.value)} 
                          required 
                        />
                      </div>
                      <div className="form-group">
                        <label>New Password</label>
                        <input 
                          type="password" 
                          className="form-input" 
                          placeholder="Type new secure password" 
                          value={newPassword} 
                          onChange={(e) => setNewPassword(e.target.value)} 
                          required 
                        />
                      </div>
                      <div className="form-group">
                        <label>Confirm Password</label>
                        <input 
                          type="password" 
                          className="form-input" 
                          placeholder="Confirm your new password" 
                          value={confirmPassword} 
                          onChange={(e) => setConfirmPassword(e.target.value)} 
                          required 
                        />
                      </div>
                      {passError && <span style={{ color: 'var(--portal-danger)', fontSize: '0.78rem', fontWeight: 600 }}>{passError}</span>}
                      <button type="submit" className="btn btn-primary" style={{ width: 'fit-content', marginTop: '0.75rem' }}>
                        Update Password
                      </button>
                    </form>
                  )}

                  {settingsTab === 'notifications' && (
                    <div className="flex flex-column gap-4">
                      <h3 style={{ margin: 0 }}>Notification Preferences</h3>
                      <p style={{ color: 'var(--portal-text-secondary)', margin: 0 }}>Select where you want to receive administrative alerts.</p>
                      
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '0.5rem' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}>
                          <input type="checkbox" defaultChecked style={{ width: '16px', height: '16px' }} />
                          <span>Email notifications for academic updates and remarks</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}>
                          <input type="checkbox" defaultChecked style={{ width: '16px', height: '16px' }} />
                          <span>SMS alerts for critical attendance logs</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}>
                          <input type="checkbox" style={{ width: '16px', height: '16px' }} />
                          <span>Weekly AI summaries sent via email reports</span>
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}>
                          <input type="checkbox" defaultChecked style={{ width: '16px', height: '16px' }} />
                          <span>Direct PTM booking changes and acceptances</span>
                        </label>
                      </div>
                      <button 
                        type="button" 
                        className="btn btn-primary" 
                        onClick={() => triggerFeedback('Notification preferences updated.')} 
                        style={{ width: 'fit-content', marginTop: '0.75rem' }}
                      >
                        Save Preferences
                      </button>
                    </div>
                  )}

                  {settingsTab === 'security' && (
                    <div className="flex flex-column gap-4">
                      <h3 style={{ margin: 0 }}>Administrative Session Control</h3>
                      <p style={{ color: 'var(--portal-text-secondary)', margin: 0 }}>Manage browser sessions and authentication factors.</p>
                      
                      <div style={{ padding: '1rem', border: '1px solid var(--portal-border-color)', borderRadius: '8px', backgroundColor: 'var(--portal-bg-app)' }}>
                        <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.25rem' }}>Two-Factor Authentication (2FA)</div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--portal-text-secondary)' }}>Secures your account using temporary OTP authorization codes sent to your registered mail.</div>
                        <button 
                          type="button" 
                          className="btn btn-secondary" 
                          onClick={() => triggerFeedback('2FA Configuration modal triggered (simulation).')}
                          style={{ marginTop: '0.75rem', fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
                        >
                          Configure 2FA Options
                        </button>
                      </div>
                    </div>
                  )}

                  {settingsTab === 'language' && (
                    <div className="flex flex-column gap-3">
                      <h3 style={{ margin: 0 }}>Preferred Language</h3>
                      <label style={{ fontSize: '0.8rem' }}>Display Language</label>
                      <select 
                        className="form-input" 
                        defaultValue="en" 
                        onChange={() => triggerFeedback('Language preferences updated (simulation).')}
                        style={{ maxWidth: '300px' }}
                      >
                        <option value="en">English (Default)</option>
                        <option value="es">Español (Spanish)</option>
                        <option value="fr">Français (French)</option>
                        <option value="hi">हिन्दी (Hindi)</option>
                      </select>
                    </div>
                  )}

                  {settingsTab === 'support' && (
                    <form 
                      onSubmit={(e) => {
                        e.preventDefault();
                        setSupportSubject('');
                        setSupportMessage('');
                        triggerFeedback('Support request submitted. Support ticket generated.');
                      }} 
                      className="flex flex-column gap-3"
                    >
                      <h3 style={{ margin: 0 }}>Support Desk & Help Center</h3>
                      <p style={{ color: 'var(--portal-text-secondary)', margin: 0 }}>Submit an administrative support request regarding roster anomalies.</p>
                      <div className="form-group">
                        <label>Subject</label>
                        <input 
                          type="text" 
                          className="form-input" 
                          placeholder="e.g. Inaccurate roster details" 
                          value={supportSubject} 
                          onChange={(e) => setSupportSubject(e.target.value)} 
                          required 
                        />
                      </div>
                      <div className="form-group">
                        <label>Explain the problem</label>
                        <textarea 
                          className="form-input" 
                          placeholder="Describe your query in detail..." 
                          rows={4}
                          value={supportMessage} 
                          onChange={(e) => setSupportMessage(e.target.value)} 
                          required 
                          style={{ resize: 'vertical' }}
                        />
                      </div>
                      <button type="submit" className="btn btn-primary" style={{ width: 'fit-content' }}>
                        Submit Ticket
                      </button>
                    </form>
                  )}

                  {settingsTab === 'about' && (
                    <div className="flex flex-column gap-3">
                      <h3 style={{ margin: 0 }}>About EduConnect</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.85rem' }}>
                        <div><strong>Platform Version:</strong> v4.12.0-stable</div>
                        <div><strong>Core Engine:</strong> AI Agentic Roster v2.1</div>
                        <div><strong>Branding:</strong> Orange-Amber Theme active</div>
                        <div style={{ borderTop: '1px solid var(--portal-border-color)', paddingTop: '0.75rem', marginTop: '0.5rem', color: 'var(--portal-text-light)', fontSize: '0.78rem' }}>
                          © 2026 EduConnect Group. All rights reserved. Secure access authorized for school officers only.
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
