'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { House, LogOut, Settings, Swords, TrendingUp, Trophy } from 'lucide-react';
import { useSession } from './SessionContext';
import { NotificationBanner } from './NotificationBanner';
import { OfflineBanner } from './OfflineBanner';
import { PinSheet } from './PinSheet';
import { SettingsSheet } from './sheets/SettingsSheet';
import { HowItWorksSheet } from './sheets/HowItWorksSheet';
import { PlayerAvatar } from './ui/PlayerAvatar';
import { LogoMark, LogoWordmark } from './Logo';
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
          <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pb-28 pt-5 md:px-6 md:pb-12 md:pt-8 xl:px-8">
            {children}
          </main>
        </div>
      }
    >
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { personId, setPersonId } = useSession();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [unreadCount, setUnreadCount] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // First-visit "How it works" for viewers.
  useEffect(() => {
    try {
      if (!personId && !window.localStorage.getItem('zxg-seen-howto')) {
        window.localStorage.setItem('zxg-seen-howto', '1');
        const t = setTimeout(() => setHelpOpen(true), 600);
        return () => clearTimeout(t);
      }
    } catch {
      // localStorage unavailable — skip onboarding.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const open = () => setHelpOpen(true);
    window.addEventListener('zxg-open-howto', open);
    return () => window.removeEventListener('zxg-open-howto', open);
  }, []);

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

  const signOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setPersonId(null);
    window.dispatchEvent(new Event('zxg-auth-changed'));
    setSettingsOpen(false);
  };

  return (
    <div className="flex min-h-dvh">
      <NotificationBanner />
      <OfflineBanner />

      {/* Desktop sidebar */}
      {isDesktop && (
        <aside
          className="fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r"
          style={{
            borderColor: 'var(--separator)',
            background: 'var(--bg-page)',
            paddingTop: 'env(safe-area-inset-top, 0px)',
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          }}
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 px-5 pb-6 pt-7"
            aria-label="ZoroxGojo home"
          >
            <LogoMark size={36} />
            <LogoWordmark className="text-[19px] font-bold tracking-tight" />
          </Link>

          <nav aria-label="Primary" className="flex-1 px-3">
            <ul className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isActive(pathname, item.href);
                const showBadge = 'badge' in item && item.badge && unreadCount > 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className="relative flex min-h-[44px] items-center gap-3 rounded-[12px] px-3 text-[15px] font-medium transition-colors"
                      style={{
                        background: active ? 'var(--bg-fill)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                      <span className="flex-1">{item.label}</span>
                      {showBadge && (
                        <span
                          className="flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold"
                          style={{ background: 'var(--destructive)', color: 'var(--accent-ui-contrast)' }}
                          aria-label={`${unreadCount} unread notifications`}
                        >
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="border-t px-3 py-3" style={{ borderColor: 'var(--separator)' }}>
            {personId ? (
              <div className="flex items-center gap-3 px-1">
                <PlayerAvatar personId={personId} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold capitalize" style={{ color: 'var(--text-primary)' }}>
                    Player {personId.toUpperCase()}
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--text-tertiary)' }}>
                    Signed in
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Open settings"
                  className="flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95"
                  style={{ background: 'var(--bg-fill)', color: 'var(--text-secondary)' }}
                >
                  <Settings className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={signOut}
                  aria-label="Sign out"
                  className="flex h-9 w-9 items-center justify-center rounded-full transition active:scale-95"
                  style={{ background: 'var(--bg-fill)', color: 'var(--text-secondary)' }}
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPinOpen(true)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] text-[15px] font-semibold"
                style={{ background: 'var(--accent-ui)', color: 'var(--accent-ui-contrast)' }}
              >
                Sign in
              </button>
            )}
          </div>
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pb-28 pt-5 md:px-6 md:pb-12 md:pt-8 xl:pb-16 xl:pt-10">
          {children}
        </main>

        {/* Bottom tab bar — phones and tablets */}
        {!isDesktop && (
          <nav
            aria-label="Primary"
            className="fixed inset-x-0 bottom-0 z-40 border-t"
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
                              color: 'var(--accent-ui-contrast)',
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
        )}
      </div>

      <PinSheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onSuccess={() => setPinOpen(false)}
      />
      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        personId={personId}
      />
      <HowItWorksSheet open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
