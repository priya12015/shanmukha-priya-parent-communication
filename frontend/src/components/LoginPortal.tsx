import React, { useState } from 'react';
import { Shield, Users, User, ArrowRight, Sparkles, MessageCircleCode } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { authService } from '@/features/authentication/services/auth-service';
import { useAuthStore } from '@/features/authentication/store/auth-store';

interface LoginPortalProps {
  onLogin?: (userData: any) => void;
}

export default function LoginPortal({ onLogin }: LoginPortalProps) {
  const navigate = useNavigate();
  const setUser = useAuthStore((state) => state.setUser);
  const setSelectedRole = useAuthStore((state) => state.setSelectedRole);
  const [role, setRole] = useState<'parent' | 'teacher' | 'management'>('parent');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRoleChange = (newRole: 'parent' | 'teacher' | 'management') => {
    setRole(newRole);
    setEmail('');
    setPassword('');
    setErrorMessage(null);
  };

  const roleMatchesSelection = (apiRole: string) => {
    const selectedRole = role === 'management' ? 'admin' : role;
    return apiRole.toLowerCase() === selectedRole;
  };

  const finishLogin = (userData: any) => {
    setUser(userData);
    setSelectedRole(userData.role);
    onLogin?.(userData);

    if (userData.twoFactorEnabled) {
      navigate({ to: '/2fa-verify' });
      return;
    }

    if (userData.mustChangePassword) {
      navigate({ to: '/change-password' });
      return;
    }

    navigate({ to: '/dashboard' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const session = await authService.login({ email, password });

      if (!roleMatchesSelection(session.user.role)) {
        await authService.logout().catch(() => undefined);
        setErrorMessage(`This account is registered as ${session.user.role}. Please choose the matching portal tab.`);
        return;
      }

      finishLogin(session.user);
    } catch (error: any) {
      const data = error.response?.data;
      const backendMessage = data?.message || data?.error || (typeof data === 'string' ? data : null);
      setErrorMessage(backendMessage || error.message || 'Unable to sign in with those credentials.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const data = await authService.googleLogin(role);
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (error: any) {
      setErrorMessage(error.response?.data?.message || error.response?.data?.error || 'Google sign-in could not be started.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-wrapper">
      <div className="login-background">
        <div className="bg-glow bg-glow-1"></div>
        <div className="bg-glow bg-glow-2"></div>
      </div>
      
      <div className="login-container">
        <div className="login-header">
          <div className="login-logo">
            <div className="logo-icon-wrapper">
              <MessageCircleCode size={28} />
            </div>
            <div>
              <h2>Academic Clarity</h2>
              <p>Parent Communication Agentic Portal</p>
            </div>
          </div>
          <div className="ai-tag">
            <Sparkles size={12} className="ai-glow-icon" />
            <span>AI-Powered Insights</span>
          </div>
        </div>

        <div className="login-card">
          <div className="role-tabs">
            <button 
              type="button" 
              className={`role-tab ${role === 'parent' ? 'active' : ''}`}
              onClick={() => handleRoleChange('parent')}
            >
              <User size={16} />
              <span>Parent Portal</span>
            </button>
            <button 
              type="button" 
              className={`role-tab ${role === 'teacher' ? 'active' : ''}`}
              onClick={() => handleRoleChange('teacher')}
            >
              <Users size={16} />
              <span>Teacher Portal</span>
            </button>
            <button 
              type="button" 
              className={`role-tab ${role === 'management' ? 'active' : ''}`}
              onClick={() => handleRoleChange('management')}
            >
              <Shield size={16} />
              <span>Management</span>
            </button>
          </div>

          <div className="login-card-content">
            <div className="login-form-header">
              <h3>Sign In</h3>
              <p>
                Accessing {role === 'parent' ? 'Parent Portal' : role === 'teacher' ? 'Teacher Portal' : 'Management Console'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="login-form">
              {errorMessage && (
                <div className="form-error" role="alert">
                  {errorMessage}
                </div>
              )}
              <div className="form-group">
                <label>Email Address</label>
                <input 
                  type="email" 
                  className="form-input" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@school.edu"
                  required
                />
              </div>

              <div className="form-group">
                <div className="justify-between flex">
                  <label>Password</label>
                  <a href="/forgot-password" className="forgot-password-link">Forgot password?</a>
                </div>
                <input 
                  type="password" 
                  className="form-input" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>

              <button 
                type="submit" 
                className="btn btn-primary btn-block login-btn"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <span className="spinner">Connecting...</span>
                ) : (
                  <>
                    <span>Enter Portal</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>

            {role && (
              <>
                <div className="login-divider">
                  <span>or continue with</span>
                </div>

                <div className="login-options-container" style={{ marginBottom: 0 }}>
                  <button
                    type="button"
                    className="login-option-btn"
                    onClick={handleGoogleLogin}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <span className="spinner">Connecting...</span>
                    ) : (
                      <>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                        <span>Continue with Google</span>
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="login-footer">
          <p>© 2026 Academic Clarity Parent Communication Portal. Powered by Agentic AI.</p>
        </div>
      </div>
    </div>
  );
}
