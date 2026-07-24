import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '@/features/authentication/hooks/use-auth';
import { loginSchema } from '@/features/authentication/schemas/auth-schemas';
import type { LoginInput } from '@/features/authentication/schemas/auth-schemas';
import { ArrowRight, ArrowLeft, Shield, GraduationCap, User, ChevronRight, AlertCircle } from 'lucide-react';
import { Link, useSearch } from '@tanstack/react-router';
import { useAuthStore } from '@/features/authentication/store/auth-store';
import { Role } from '@/features/authentication/types/auth-types';
import { authService } from '../services/auth-service';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { AuthLayout } from './auth-layout';
import { PasswordInput } from './password-input';

const roles = [
  {
    role: Role.ADMIN,
    label: 'Administrator',
    description: 'Manage school operations & staff',
    icon: Shield,
  },
  {
    role: Role.TEACHER,
    label: 'Teacher',
    description: 'Communicate student progress',
    icon: GraduationCap,
  },
  {
    role: Role.PARENT,
    label: 'Parent',
    description: 'Stay informed about your child',
    icon: User,
  },
];

export function LoginForm() {
  const { login, isLoggingIn, error, resetLoginError } = useAuth();
  const { selectedRole, setSelectedRole } = useAuthStore();
  const [googleLoading, setGoogleLoading] = useState(false);

  // Read ?error= query param set by Better Auth's errorCallbackURL after a failed OAuth attempt
  const search = useSearch({ strict: false }) as { error?: string };
  const oauthError = search?.error ? decodeURIComponent(search.error) : null;

  // Clear authentication error when user switches role
  useEffect(() => {
    resetLoginError();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRole]);

  // Extract clean error message
  const getFriendlyErrorMessage = (err: any) => {
    if (!err) return null;
    const data = err.response?.data;
    const backendMessage = 
      data?.message || 
      (typeof data?.error === 'string' ? data.error : data?.error?.message) || 
      (typeof data === 'string' ? data : null);
    return backendMessage || err.message || 'An error occurred during sign in';
  };

  const apiError = getFriendlyErrorMessage(error);

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const handleSubmit = form.handleSubmit((data) => {
    login(data);
  });

  const handleGoogleLogin = async () => {
    try {
      setGoogleLoading(true);
      const data = await authService.googleLogin(selectedRole ?? undefined);
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (e) {
      console.error(e);
    } finally {
      setGoogleLoading(false);
    }
  };

  /* ── Role Selection Screen ── */
  if (!selectedRole) {
    return (
      <AuthLayout>
        <div className="auth-card-inner">
          <div className="auth-card-header">
            <h2 className="auth-card-title">Select your role</h2>
            <p className="auth-card-subtitle">Choose how you want to access the portal</p>
          </div>

          <div className="auth-role-list">
            {roles.map(({ role, label, description, icon: Icon }) => (
              <motion.button
                key={role}
                type="button"
                className="auth-role-card"
                onClick={() => setSelectedRole(role)}
                whileHover={{ x: 3 }}
                transition={{ duration: 0.15 }}
              >
                <div className="auth-role-card-left">
                  <span className="auth-role-icon">
                    <Icon size={18} />
                  </span>
                  <div className="auth-role-text">
                    <span className="auth-role-name">{label}</span>
                    <span className="auth-role-desc">{description}</span>
                  </div>
                </div>
                <ChevronRight size={16} className="auth-role-chevron" />
              </motion.button>
            ))}
          </div>
        </div>
      </AuthLayout>
    );
  }

  /* ── Login Form Screen ── */
  return (
    <AuthLayout>
      <div className="auth-card-inner">
        <div className="auth-card-header">
          <div className="auth-back-row">
            <button
              type="button"
              className="auth-back-btn"
              onClick={() => setSelectedRole(null)}
            >
              <ArrowLeft size={14} />
              <span>Change role</span>
            </button>
            <span className="auth-role-badge">
              {roles.find((r) => r.role === selectedRole)?.label}
            </span>
          </div>
          <h2 className="auth-card-title">Welcome back</h2>
          <p className="auth-card-subtitle">Sign in to your portal account</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {(apiError || oauthError) && (
            <div className="auth-alert-danger">
              <AlertCircle size={16} className="auth-alert-icon-svg" />
              <span>{oauthError || apiError}</span>
            </div>
          )}

          {/* Email */}
          <div className="auth-form-group">
            <label htmlFor="login-email" className="auth-form-label">Email address</label>
            <input
              id="login-email"
              type="email"
              className={`auth-form-input ${form.formState.errors.email ? 'auth-form-input--error' : ''}`}
              {...form.register('email')}
              placeholder="name@school.edu"
              autoComplete="email"
            />
            {form.formState.errors.email && (
              <p className="auth-form-error">{form.formState.errors.email.message}</p>
            )}
          </div>

          {/* Password */}
          <div className="auth-form-group">
            <div className="auth-label-row">
              <label htmlFor="login-password" className="auth-form-label">Password</label>
              <Link to="/forgot-password" className="auth-link-sm">Forgot password?</Link>
            </div>
            <PasswordInput
              id="login-password"
              registration={form.register('password')}
              hasError={!!form.formState.errors.password}
              placeholder="••••••••"
              autoComplete="current-password"
            />
            {form.formState.errors.password && (
              <p className="auth-form-error">{form.formState.errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            className="auth-btn-primary auth-btn-block"
            disabled={isLoggingIn}
          >
            {isLoggingIn ? (
              <span className="auth-spinner">Signing in…</span>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight size={15} />
              </>
            )}
          </button>
        </form>

        {selectedRole && (
          <>
            <div className="auth-divider">
              <span>or continue with</span>
            </div>

            <button
              type="button"
              className="auth-btn-google"
              onClick={handleGoogleLogin}
              disabled={googleLoading}
            >
              {googleLoading ? (
                <span className="auth-spinner">Connecting…</span>
              ) : (
                <>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                  <span>Continue with Google</span>
                </>
              )}
            </button>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
