import React from 'react';

export type EmptyStateKind = 'challenges' | 'logs' | 'history' | 'notifications' | 'offline';

const STROKE = { stroke: 'var(--text-tertiary)', strokeWidth: 1.75, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

function Illustration({ kind }: { kind: EmptyStateKind }) {
  switch (kind) {
    case 'challenges':
      // Two crossed bolts
      return (
        <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
          <path d="M44 14 30 40h10l-4 18 16-28H40l4-16Z" {...STROKE} />
          <path d="M28 58 42 32" {...STROKE} opacity="0.5" />
        </svg>
      );
    case 'logs':
      // Clipboard with check
      return (
        <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
          <rect x="20" y="14" width="32" height="44" rx="6" {...STROKE} />
          <rect x="30" y="10" width="12" height="8" rx="3" {...STROKE} />
          <path d="M27 34l5 5 12-12" {...STROKE} />
        </svg>
      );
    case 'history':
      // Calendar
      return (
        <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
          <rect x="14" y="18" width="44" height="40" rx="6" {...STROKE} />
          <path d="M14 30h44M26 12v10M46 12v10" {...STROKE} />
          <circle cx="28" cy="40" r="2" fill="var(--text-tertiary)" />
          <circle cx="36" cy="40" r="2" fill="var(--text-tertiary)" />
          <circle cx="44" cy="40" r="2" fill="var(--text-tertiary)" />
          <circle cx="28" cy="50" r="2" fill="var(--text-tertiary)" />
          <circle cx="36" cy="50" r="2" fill="var(--text-tertiary)" />
        </svg>
      );
    case 'notifications':
      // Bell
      return (
        <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
          <path d="M36 16a12 12 0 0 1 12 12v8l4 8H20l4-8v-8a12 12 0 0 1 12-12Z" {...STROKE} />
          <path d="M32 52a4 4 0 0 0 8 0" {...STROKE} />
          <path d="M36 14v-4" {...STROKE} />
        </svg>
      );
    case 'offline':
      // Cloud with slash
      return (
        <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden="true">
          <path d="M22 46a10 10 0 0 1-1-20 14 14 0 0 1 27-4 10 10 0 0 1 2 24H22Z" {...STROKE} />
          <path d="M22 22l28 28" {...STROKE} />
        </svg>
      );
  }
}

export function EmptyState({
  kind,
  title,
  body,
  action,
}: {
  kind: EmptyStateKind;
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      className="flex flex-col items-center gap-2 rounded-[var(--radius-card)] px-6 py-10 text-center"
      style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)', boxShadow: 'var(--shadow-card)' }}
    >
      <Illustration kind={kind} />
      <p className="mt-1 text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
        {title}
      </p>
      {body && (
        <p className="max-w-[280px] text-[14px]" style={{ color: 'var(--text-secondary)' }}>
          {body}
        </p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
