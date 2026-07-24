import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { InputHTMLAttributes } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  registration?: UseFormRegisterReturn;
  hasError?: boolean;
}

export function PasswordInput({ registration, hasError, className, ...rest }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="auth-password-wrapper">
      <input
        type={visible ? 'text' : 'password'}
        className={`auth-form-input auth-password-input ${hasError ? 'auth-form-input--error' : ''} ${className ?? ''}`}
        {...registration}
        {...rest}
      />
      <button
        type="button"
        className="auth-password-toggle"
        onClick={() => setVisible((v) => !v)}
        tabIndex={-1}
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}
