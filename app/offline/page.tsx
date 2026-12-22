import type { Metadata } from 'next';
import Link from 'next/link';
import { WifiOff } from 'lucide-react';
import { LogoMark } from '@/components/Logo';

export const metadata: Metadata = {
  title: 'Offline — ZoroxGojo',
};

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <LogoMark size={56} />
      <WifiOff className="h-8 w-8" style={{ color: 'var(--text-tertiary)' }} strokeWidth={1.5} aria-hidden="true" />
      <h1 className="text-[24px] font-bold" style={{ color: 'var(--text-primary)' }}>
        You are offline
      </h1>
      <p className="max-w-[300px] text-[15px]" style={{ color: 'var(--text-secondary)' }}>
        ZoroxGojo needs a connection to load your scores and challenges. Check your connection and try again.
      </p>
      <Link
        href="/"
        className="mt-2 flex min-h-[44px] items-center rounded-[14px] px-6 text-[15px] font-semibold"
        style={{ background: 'var(--accent-ui)', color: 'var(--accent-ui-contrast)' }}
      >
        Try again
      </Link>
    </div>
  );
}
