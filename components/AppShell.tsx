'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { House, Swords, TrendingUp, Trophy } from 'lucide-react';
import { useSession } from './SessionContext';
import { NotificationBanner } from './NotificationBanner';
import { getBrowserSupabaseClient } from '@/lib/supabase/client';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: House },
  { href: '/challenges', label: 'Challenges', icon: Swords, badge: true },
  { href: '/progress', label: 'Progress', icon: TrendingUp },
  { href: '/weeks', label: 'Weeks', icon: Trophy },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh flex-col">
          <main className="mx-auto w-full max-w-[720px] flex-1 px-4 pb-28 pt-5 md:px-6 md:pb-12 md:pt-8">
            {children}
          </main>
        </div>
      }
    >
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { personId } = useSession();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!personId) {
        setUnreadCount(0);
        return;
      }
      try {
        const res = await fetch('/api/notifications?unread=1', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { notifications: unknown[] };
        if (!cancelled) setUnreadCount(data.notifications.length);
      } catch {
        // ignore
      }
    };
    const boot = setTimeout(() => void load(), 0);

    let channel: ReturnType<
      ReturnType<typeof getBrowserSupabaseClient>['channel']
    > | null = null;
    let supabase: ReturnType<typeof getBrowserSupabaseClient> | null = null;
    try {
      supabase = getBrowserSupabaseClient();
      channel = supabase
        .channel(`zxg-notifications-${personId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `person_id=eq.${personId}`,
          },
          () => {
            setUnreadCount((c) => c + 1);
          }
        )
        .subscribe();
    } catch {
      // Realtime optional.
    }

    return () => {
      cancelled = true;
      clearTimeout(boot);
      if (supabase && channel) supabase.removeChannel(channel);
    };
  }, [personId, pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <NotificationBanner />
      {/* Desktop top navigation */}
      <header
        className="sticky top-0 z-40 hidden border-b md:block"
        style={{
          borderColor: 'var(--separator)',
          background: 'color-mix(in srgb, var(--bg-page) 82%, transparent)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
        }}
      >
        <div className="mx-auto flex h-14 w-full max-w-[720px] items-center justify-between px-4">
          <Link
            href="/"
            className="text-[17px] font-bold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            ZoroxGojo
          </Link>
          <DesktopNav pathname={pathname} unreadCount={unreadCount} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[720px] flex-1 px-4 pb-28 pt-5 md:px-6 md:pb-12 md:pt-8">
        {children}
      </main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t md:hidden"
        style={{
          borderColor: 'var(--separator)',
          background: 'color-mix(in srgb, var(--bg-card) 88%, transparent)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <ul className="mx-auto grid max-w-[720px] grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            const showBadge = 'badge' in item && item.badge && unreadCount > 0;
            return (
              <li key={item.href} className="relative">
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className="flex h-[49px] flex-col items-center justify-center gap-0.5"
                  style={{ color: active ? 'var(--accent-ui)' : 'var(--text-tertiary)' }}
                >
                  <span className="relative">
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    {showBadge && (
                      <span
                        className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold"
                        style={{
                          background: 'var(--destructive)',
                          color: '#fff',
                        }}
                        aria-label={`${unreadCount} unread notifications`}
                      >
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] font-medium">{item.label}</span>
                </Link>
                {active && (
                  <motion.span
                    layoutId="tab-indicator"
                    className="absolute inset-x-6 top-0 h-[2px] rounded-full"
                    style={{ background: 'var(--accent-ui)' }}
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

function DesktopNav({
  pathname,
  unreadCount,
}: {
  pathname: string;
  unreadCount: number;
}) {
  return (
    <nav aria-label="Primary" className="flex items-center gap-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isActive(pathname, item.href);
        const showBadge = 'badge' in item && item.badge && unreadCount > 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className="relative flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors"
            style={{
              background: active ? 'var(--bg-fill)' : 'transparent',
              color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{item.label}</span>
            {showBadge && (
              <span
                className="flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold"
                style={{ background: 'var(--destructive)', color: '#fff' }}
              >
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
