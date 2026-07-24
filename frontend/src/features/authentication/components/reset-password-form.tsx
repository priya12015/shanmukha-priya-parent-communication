import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { resetPasswordSchema } from '@/features/authentication/schemas/auth-schemas';
import type { ResetPasswordInput } from '@/features/authentication/schemas/auth-schemas';
import { useResetPassword } from '@/features/authentication/hooks/use-reset-password';
import { ArrowRight, ArrowLeft, KeyRound, CheckCircle2 } from 'lucide-react';
import { Link, useRouter } from '@tanstack/react-router';
import { useWatch } from 'react-hook-form';
import { AuthLayout } from './auth-layout';
import { PasswordInput } from './password-input';
import { PasswordStrength } from './password-strength';

export function ResetPasswordForm({ token }: { token: string }) {
  const { resetPassword, isLoading, isSuccess } = useResetPassword();
  const router = useRouter();

  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const newPasswordValue = useWatch({ control: form.control, name: 'newPassword' });

  const handleSubmit = form.handleSubmit((data) => {
    resetPassword({ ...data, token }, {
      onSuccess: () => {
        setTimeout(() => {
          router.navigate({ to: '/login' });
        }, 3000);
      }
    });
  });

  return (
    <AuthLayout>
      <div className="auth-card-inner">
        {isSuccess ? (
          <div className="auth-success-state">
            <span className="auth-success-icon">
              <CheckCircle2 size={32} />
            </span>
            <h2 className="auth-card-title">Password reset!</h2>
            <p className="auth-card-subtitle">
              Your password has been updated successfully. Redirecting you to sign in…
            </p>
            <Link to="/login" className="auth-btn-primary auth-btn-block auth-btn-link">
              <ArrowLeft size={15} />
              <span>Go to Sign In</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="auth-card-header">
              <div className="auth-icon-header">
                <span className="auth-icon-circle">
                  <KeyRound size={20} />
                </span>
              </div>
              <h2 className="auth-card-title">Create new password</h2>
              <p className="auth-card-subtitle">
                Your new password must be at least 8 characters long.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="auth-form">
              <div className="auth-form-group">
                <label htmlFor="reset-new-password" className="auth-form-label">New password</label>
                <PasswordInput
                  id="reset-new-password"
                  registration={form.register('newPassword')}
                  hasError={!!form.formState.errors.newPassword}
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
                <PasswordStrength value={newPasswordValue} />
                {form.formState.errors.newPassword && (
                  <p className="auth-form-error">{form.formState.errors.newPassword.message}</p>
                )}
              </div>

              <div className="auth-form-group">
                <label htmlFor="reset-confirm-password" className="auth-form-label">Confirm password</label>
                <PasswordInput
                  id="reset-confirm-password"
                  registration={form.register('confirmPassword')}
                  hasError={!!form.formState.errors.confirmPassword}
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
                {form.formState.errors.confirmPassword && (
                  <p className="auth-form-error">{form.formState.errors.confirmPassword.message}</p>
                )}
              </div>

              <button
                type="submit"
                className="auth-btn-primary auth-btn-block"
                disabled={isLoading}
              >
                {isLoading ? (
                  <span className="auth-spinner">Saving…</span>
                ) : (
                  <>
                    <span>Reset Password</span>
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
