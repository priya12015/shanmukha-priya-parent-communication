import { MessageCircleCode, BookOpen, Users, TrendingUp } from 'lucide-react';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';

interface AuthLayoutProps {
  children: ReactNode;
}

const features = [
  { icon: BookOpen, text: 'Real-time academic insights' },
  { icon: Users, text: 'Direct parent–teacher communication' },
  { icon: TrendingUp, text: 'Advanced progress tracking' },
];

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="auth-split-layout">
      {/* ── Left brand panel ── */}
      <div className="auth-left-panel">
        {/* Floating background shapes */}
        <div className="auth-shape auth-shape-1" />
        <div className="auth-shape auth-shape-2" />
        <div className="auth-shape auth-shape-3" />

        <div className="auth-left-content">
          {/* Logo */}
          <div className="auth-brand-logo">
            <div className="auth-brand-icon">
              <MessageCircleCode size={26} />
            </div>
            <span className="auth-brand-name">Academic Clarity</span>
          </div>

          {/* Headline */}
          <div className="auth-left-headline">
            <h1 className="auth-left-title">
              Clarity in Every<br />
              <span className="auth-left-title-accent">Conversation.</span>
            </h1>
            <p className="auth-left-subtitle">
              The intelligent portal connecting parents, teachers, and administrators.
            </p>
          </div>

          {/* Feature list */}
          <ul className="auth-features-list">
            {features.map(({ icon: Icon, text }) => (
              <li key={text} className="auth-feature-item">
                <span className="auth-feature-icon">
                  <Icon size={14} />
                </span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer note */}
        <p className="auth-left-footer">
          © 2026 Academic Clarity. All rights reserved.
        </p>
      </div>

      {/* ── Right form panel ── */}
      <div className="auth-right-panel">
        <motion.div
          className="auth-card"
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          {children}
        </motion.div>

        <p className="auth-right-footer">
          © 2026 Academic Clarity Parent Communication Portal.
        </p>
      </div>
    </div>
  );
}
