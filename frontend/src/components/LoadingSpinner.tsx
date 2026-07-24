import React from 'react';

export default function LoadingSpinner({ message = 'Loading...', fullScreen = false }: { message?: string, fullScreen?: boolean }) {
  const containerStyle: React.CSSProperties = fullScreen 
    ? { position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'rgba(255, 255, 255, 0.8)', zIndex: 9999 }
    : { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '2rem', width: '100%' };

  return (
    <div style={containerStyle}>
      <div className="spinner-ring" style={{
        width: '40px',
        height: '40px',
        border: '4px solid var(--portal-border-color, #e2e8f0)',
        borderTopColor: 'var(--portal-primary, #3b82f6)',
        borderRadius: '50%',
        animation: 'spin 1s linear infinite'
      }} />
      {message && <p style={{ marginTop: '1rem', fontWeight: 500, color: 'var(--portal-text-secondary, #64748b)' }}>{message}</p>}
      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
