import React from 'react';

/**
 * ZoroxGojo logomark — a circle split between the two player colors.
 * Matches the PWA/OG icons generated from the same geometry.
 */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={className}
      role="img"
      aria-label="ZoroxGojo"
    >
      <circle cx="24" cy="24" r="22" fill="#1C1C1E" />
      <path d="M24 4a20 20 0 0 1 0 40Z" fill="#0A84FF" />
      <path d="M24 4a20 20 0 0 0 0 40Z" fill="#FF9F0A" />
      <rect x="23" y="6" width="2" height="36" rx="1" fill="#1C1C1E" opacity="0.85" />
    </svg>
  );
}

export function LogoWordmark({ className }: { className?: string }) {
  return (
    <span className={className} style={{ color: 'var(--text-primary)' }}>
      Zoro<span style={{ color: 'var(--accent-ui)' }}>x</span>Gojo
    </span>
  );
}
