import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { changeTempPasswordSchema } from '@/features/authentication/schemas/auth-schemas';
import type { ChangeTempPasswordInput } from '@/features/authentication/schemas/auth-schemas';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import { authService } from '../services/auth-service';
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useWatch } from 'react-hook-form';
import { AuthLayout } from './auth-layout';
import { PasswordInput } from './password-input';
import { PasswordStrength } from './password-strength';

export function ChangePassword() {
  const [isChanging, setIsChanging] = useState(false);
  const navigate = useNavigate();
  const form = useForm<ChangeTempPasswordInput>({
    resolver: zodResolver(changeTempPasswordSchema),
    defaultValues: { newPassword: '' },
  });

  const newPasswordValue = useWatch({ control: form.control, name: 'newPassword' });

  const handleSubmit = form.handleSubmit(async (data) => {
    try {
      setIsChanging(true);
      const res = await authService.changeTempPassword(data);
      if (res.success || res.data?.success) {
        navigate({ to: '/dashboard' });
      }
    } catch (e: any) {
      console.error(e);
      form.setError('newPassword', { message: e.response?.data?.error || 'Failed to change password' });
    } finally {
      setIsChanging(false);
    }
  });

  return (
    <AuthLayout>
      <div className="auth-card-inner">
        <div className="auth-card-header">
          <div className="auth-icon-header">
            <span className="auth-icon-circle auth-icon-circle--warning">
              <ShieldAlert size={20} />
            </span>
          </div>
          <h2 className="auth-card-title">Set a new password</h2>
          <p className="auth-card-subtitle">
            Your account requires you to set a permanent password before continuing.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-form-group">
            <label htmlFor="change-new-password" className="auth-form-label">New password</label>
            <PasswordInput
              id="change-new-password"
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

          <button
            type="submit"
            className="auth-btn-primary auth-btn-block"
            disabled={isChanging}
          >
            {isChanging ? (
              <span className="auth-spinner">Updating…</span>
            ) : (
              <>
                <span>Update Password</span>
                <ArrowRight size={15} />
              </>
            )}
          </button>
        </form>
      </div>
    </AuthLayout>
  );
}
