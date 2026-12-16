import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="glass-card mx-auto mt-12 max-w-md rounded-3xl p-7 text-center">
      <p
        className="tabular-nums text-5xl font-black tracking-tight"
        style={{ color: 'var(--accent-a-text)' }}
      >
        404
      </p>
      <h1 className="mt-2 text-xl font-bold text-[var(--text-primary)]">
        Page not found
      </h1>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">
        That route isn&apos;t part of the ZoroxGojo arena.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:brightness-110"
        style={{ background: 'var(--accent-a-fill)' }}
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Arena</span>
      </Link>
    </div>
  );
}
