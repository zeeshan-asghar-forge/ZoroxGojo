'use client';

import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="glass-card mx-auto mt-10 max-w-lg rounded-3xl p-6 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h1 className="text-xl font-bold text-[var(--text-primary)]">
        Something went wrong
      </h1>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">
        {error.message || 'Unable to load ZoroxGojo data right now.'}
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:brightness-110"
        style={{ background: 'var(--accent-a-fill)' }}
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        <span>Try again</span>
      </button>
    </div>
  );
}
