export function showSuccessToast(message: string) {
  const el = document.createElement('div');
  el.className = 'custom-success-toast';
  
  // Style the element dynamically so we don't need a stylesheet update
  Object.assign(el.style, {
    position: 'fixed',
    bottom: '24px',
    right: '24px',
    backgroundColor: '#10b981', // emerald-500
    color: '#ffffff',
    padding: '12px 24px',
    borderRadius: '8px',
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
    zIndex: '10000',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontWeight: '500',
    opacity: '0',
    transform: 'translateY(10px)',
    transition: 'all 0.3s ease'
  });

  el.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
      <polyline points="22 4 12 14.01 9 11.01"></polyline>
    </svg>
    <span>${message}</span>
  `;

  document.body.appendChild(el);

  // Fade in
  requestAnimationFrame(() => {
    el.style.opacity = '1';
    el.style.transform = 'translateY(0)';
  });

  // Remove after 3 seconds
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(10px)';
    setTimeout(() => {
      if (document.body.contains(el)) {
        document.body.removeChild(el);
      }
    }, 300);
  }, 3000);
}
