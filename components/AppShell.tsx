'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  BarChart3,
  CalendarDays,
  Flame,
  Moon,
  PenSquare,
  Sun,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { useTheme } from './ThemeProvider';
import type { PersonId } from '@/lib/types';

const NAV_ITEMS = [
  { href: '/', label: 'Arena', mobileLabel: 'Arena', icon: Flame },
  { href: '/log', label: 'Log', mobileLabel: 'Log', icon: PenSquare },
  { href: '/trends', label: 'Trends', mobileLabel: 'Trends', icon: BarChart3 },
  { href: '/weeks', label: 'Weeks', mobileLabel: 'Weeks', icon: Trophy },
  { href: '/history', label: 'History', mobileLabel: 'History', icon: CalendarDays },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [sessionPersonId, setSessionPersonId] = useState<PersonId | null>(null);

  useEffect(() => {
    let active = true;
    const loadSession = async () => {
      try {
        const res = await fetch('/api/auth/session', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { personId: PersonId | null };
        if (active) setSessionPersonId(data.personId);
      } catch {
        // Ignore transient network errors
      }
    };
    loadSession();

    const onAuthChange = () => {
      loadSession();
    };
    window.addEventListener('zxg-auth-changed', onAuthChange);
    return () => {
      active = false;
      window.removeEventListener('zxg-auth-changed', onAuthChange);
    };
  }, [pathname]);

  return (
    <div className="bg-mesh-grid relative flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-[var(--border-glass)] bg-[var(--bg-elevated)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-1.5 transition hover:opacity-90"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-lime-400 to-violet-500 text-slate-950 shadow-sm">
              <Activity className="h-4.5 w-4.5" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <span className="text-sm font-extrabold tracking-tight text-[var(--text-primary)] sm:text-base">
                ZoroxGojo
              </span>
              <span className="hidden text-[10px] font-medium uppercase tracking-widest text-[var(--text-muted)] sm:block">
                Karachi Arena
              </span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                    isActive
                      ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--border-strong)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/log"
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition hover:brightness-110"
              style={
                sessionPersonId
                  ? {
                      background:
                        sessionPersonId === 'a'
                          ? 'var(--accent-a-soft)'
                          : 'var(--accent-b-soft)',
                      borderColor:
                        sessionPersonId === 'a'
                          ? 'var(--accent-a-border)'
                          : 'var(--accent-b-border)',
                      color:
                        sessionPersonId === 'a'
                          ? 'var(--accent-a-text)'
                          : 'var(--accent-b-text)',
                    }
                  : {
                      background: 'var(--bg-subtle)',
                      borderColor: 'var(--border-glass)',
                      color: 'var(--text-secondary)',
                    }
              }
            >
              {sessionPersonId ? (
                <>
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{sessionPersonId === 'a' ? 'Player A' : 'Player B'}</span>
                </>
              ) : (
                <>
                  <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>PIN Log</span>
                </>
              )}
            </Link>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-3 pt-4 pb-24 sm:px-6 sm:pt-6 md:pb-12">
        {children}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-glass)] bg-[var(--bg-elevated)] backdrop-blur-xl md:hidden"
        style={{
          paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom, 0px))',
        }}
      >
        <ul className="grid grid-cols-5 gap-0.5 px-1.5 pt-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            return (
              <li key={item.href} className="min-w-0">
                <Link
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition ${
                    isActive
                      ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--border-strong)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  <span className="truncate">{item.mobileLabel}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
