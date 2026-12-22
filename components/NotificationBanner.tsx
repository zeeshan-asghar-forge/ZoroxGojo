'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Swords } from 'lucide-react';
import { useSession } from './SessionContext';
import { useToast } from './ToastProvider';
import { getBrowserSupabaseClient } from '@/lib/supabase/client';
import type { AppNotification } from '@/lib/types';

interface BannerState {
  id: string;
  type: AppNotification['type'];
  title: string;
  body: string | null;
  challengeId: string | null;
}

/** iOS-style slide-down banner for realtime notifications. */
export function NotificationBanner() {
  const router = useRouter();
  const { personId } = useSession();
  const { pushToast } = useToast();
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [responding, setResponding] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setBanner(null);
  }, []);

  useEffect(() => {
    if (!personId) return;
    let supabase: ReturnType<typeof getBrowserSupabaseClient> | null = null;
    let channel: ReturnType<
      ReturnType<typeof getBrowserSupabaseClient>['channel']
    > | null = null;
    try {
      supabase = getBrowserSupabaseClient();
      channel = supabase
        .channel(`zxg-banner-${personId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'notifications',
            filter: `person_id=eq.${personId}`,
          },
          (payload) => {
            const n = payload.new as AppNotification;
            setBanner({
              id: n.id,
              type: n.type,
              title: n.title,
              body: n.body,
              challengeId: n.challenge_id,
            });
            setResponding(false);
            if (timerRef.current) clearTimeout(timerRef.current);
            timerRef.current = setTimeout(dismiss, 5000);
          }
        )
        .subscribe();
    } catch {
      // Realtime optional.
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (supabase && channel) supabase.removeChannel(channel);
    };
  }, [personId, dismiss]);

  const markRead = (id: string) => {
    fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [id] }),
    }).catch(() => {});
  };

  const open = () => {
    if (!banner) return;
    const url = banner.challengeId ? `/challenges/${banner.challengeId}` : '/challenges';
    markRead(banner.id);
    dismiss();
    router.push(url);
  };

  const respond = async (action: 'accept' | 'reject') => {
    if (!banner?.challengeId || responding) return;
    setResponding(true);
    try {
      const res = await fetch(`/api/challenges/${banner.challengeId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        pushToast({
          variant: 'error',
          title: data.error?.message ?? 'Could not respond. Open the challenge to try again.',
        });
        return;
      }
      markRead(banner.id);
      dismiss();
      router.refresh();
      if (action === 'accept') router.push(`/challenges/${banner.challengeId}`);
    } catch {
      pushToast({ variant: 'error', title: 'Network error. Try again.' });
    } finally {
      setResponding(false);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[80] flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))]">
      <AnimatePresence>
        {banner && (() => {
          const actionable =
            banner.type === 'challenge_received' && banner.challengeId !== null;
          return (
            <motion.div
              initial={{ opacity: 0, y: -60, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -40, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="pointer-events-auto w-full max-w-[420px] rounded-[20px] px-4 py-3 shadow-2xl"
              style={{
                background: 'var(--bg-card)',
                border: '0.5px solid var(--separator)',
              }}
              role="status"
              aria-live="polite"
            >
              <button
                type="button"
                onClick={open}
                className="flex w-full items-center gap-3 text-left"
                aria-label={actionable ? 'Open challenge' : undefined}
              >
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                  style={{ background: 'var(--accent-b-soft)', color: 'var(--accent-b-text)' }}
                >
                  <Swords className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {banner.title}
                  </span>
                  {banner.body && (
                    <span className="block truncate text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                      {banner.body}
                    </span>
                  )}
                </span>
              </button>
              {actionable && (
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void respond('reject')}
                    disabled={responding}
                    className="min-h-[40px] flex-1 rounded-[12px] text-[15px] font-semibold transition active:scale-[0.98] disabled:opacity-40"
                    style={{ background: 'var(--bg-fill)', color: 'var(--text-primary)' }}
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={() => void respond('accept')}
                    disabled={responding}
                    className="min-h-[40px] flex-1 rounded-[12px] text-[15px] font-semibold transition active:scale-[0.98] disabled:opacity-40"
                    style={{ background: 'var(--accent-ui)', color: 'var(--accent-ui-contrast)' }}
                  >
                    {responding ? 'Working…' : 'Accept'}
                  </button>
                </div>
              )}
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
