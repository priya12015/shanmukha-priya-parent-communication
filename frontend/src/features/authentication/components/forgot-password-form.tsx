import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema } from '@/features/authentication/schemas/auth-schemas';
import type { ForgotPasswordInput } from '@/features/authentication/schemas/auth-schemas';
import { useForgotPassword } from '@/features/authentication/hooks/use-forgot-password';
import { ArrowRight, ArrowLeft, Mail, CheckCircle2 } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { AuthLayout } from './auth-layout';

export function ForgotPasswordForm() {
  const { forgotPassword, isLoading, isSuccess } = useForgotPassword();

  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const handleSubmit = form.handleSubmit((data) => {
    forgotPassword(data);
  });

  return (
    <AuthLayout>
      <div className="auth-card-inner">
        {isSuccess ? (
          <div className="auth-success-state">
            <span className="auth-success-icon">
              <CheckCircle2 size={32} />
            </span>
            <h2 className="auth-card-title">Check your inbox</h2>
            <p className="auth-card-subtitle">
              We've sent a password reset link to your email address. It may take a few minutes to arrive.
            </p>
            <Link to="/login" className="auth-btn-primary auth-btn-block auth-btn-link">
              <ArrowLeft size={15} />
              <span>Back to Sign In</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="auth-card-header">
              <Link to="/login" className="auth-back-btn">
                <ArrowLeft size={14} />
                <span>Back to Sign In</span>
              </Link>
              <div className="auth-icon-header">
                <span className="auth-icon-circle">
                  <Mail size={20} />
                </span>
              </div>
              <h2 className="auth-card-title">Forgot your password?</h2>
              <p className="auth-card-subtitle">
                Enter your email address and we'll send you a link to reset your password.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="auth-form">
              <div className="auth-form-group">
                <label htmlFor="forgot-email" className="auth-form-label">Email address</label>
                <input
                  id="forgot-email"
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

              <button
                type="submit"
                className="auth-btn-primary auth-btn-block"
                disabled={isLoading}
              >
                {isLoading ? (
                  <span className="auth-spinner">Sending…</span>
                ) : (
                  <>
                    <span>Send Reset Link</span>
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
            </form>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
