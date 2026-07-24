interface PasswordStrengthProps {
  value: string;
}

function getStrength(password: string): { level: number; label: string } {
  if (!password) return { level: 0, label: '' };
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  return { level: score, label: labels[score] };
}

const segmentColors = [
  '', // 0 — none
  '#B91C1C', // 1 — weak  (deep red)
  '#F59E0B', // 2 — fair  (amber)
  '#D97706', // 3 — good  (warm gold)
  '#0F766E', // 4 — strong (teal green)
];

export function PasswordStrength({ value }: PasswordStrengthProps) {
  const { level, label } = getStrength(value);

  if (!value) return null;

  return (
    <div className="auth-strength-wrapper" aria-live="polite">
      <div className="auth-strength-bars">
        {[1, 2, 3, 4].map((seg) => (
          <div
            key={seg}
            className="auth-strength-segment"
            style={{
              backgroundColor: seg <= level ? segmentColors[level] : '#E5E7EB',
              transition: 'background-color 0.3s ease',
            }}
          />
        ))}
      </div>
      {label && (
        <span
          className="auth-strength-label"
          style={{ color: segmentColors[level] }}
        >
          {label}
        </span>
      )}
    </div>
  );
}
