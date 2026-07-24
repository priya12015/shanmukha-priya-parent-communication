import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { twoFactorSchema } from '@/features/authentication/schemas/auth-schemas';
import type { TwoFactorVerifyInput } from '@/features/authentication/schemas/auth-schemas';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { authService } from '../services/auth-service';
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { AuthLayout } from './auth-layout';

export function TwoFactorVerify() {
  const [isVerifying, setIsVerifying] = useState(false);
  const navigate = useNavigate();
  const form = useForm<TwoFactorVerifyInput>({
    resolver: zodResolver(twoFactorSchema),
    defaultValues: { code: '' },
  });

  const handleSubmit = form.handleSubmit(async (data) => {
    try {
      setIsVerifying(true);
      const res = await authService.verify2FA(data);
      if (res.success || (res as any).session) {
        navigate({ to: '/dashboard' });
      }
    } catch (e) {
      console.error(e);
      form.setError('code', { message: 'Invalid verification code' });
    } finally {
      setIsVerifying(false);
    }
  });

  return (
    <AuthLayout>
      <div className="auth-card-inner">
        <div className="auth-card-header">
          <div className="auth-icon-header">
            <span className="auth-icon-circle">
              <ShieldCheck size={20} />
            </span>
          </div>
          <h2 className="auth-card-title">Two-step verification</h2>
          <p className="auth-card-subtitle">
            Enter the 6-digit code sent to your registered email or authenticator app.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-form-group">
            <label htmlFor="otp-code" className="auth-form-label">Verification code</label>
            <input
              id="otp-code"
              type="text"
              inputMode="numeric"
              className={`auth-form-input auth-otp-input ${form.formState.errors.code ? 'auth-form-input--error' : ''}`}
              {...form.register('code')}
              placeholder="000000"
              maxLength={6}
              autoComplete="one-time-code"
            />
            {form.formState.errors.code && (
              <p className="auth-form-error">{form.formState.errors.code.message}</p>
            )}
          </div>

          <button
            type="submit"
            className="auth-btn-primary auth-btn-block"
            disabled={isVerifying}
          >
            {isVerifying ? (
              <span className="auth-spinner">Verifying…</span>
            ) : (
              <>
                <span>Verify Code</span>
                <ArrowRight size={15} />
              </>
            )}
          </button>
        </form>

        <p className="auth-help-text">
          Didn't receive a code? Check your spam folder or contact your administrator.
        </p>
      </div>
    </AuthLayout>
  );
}
