'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Swords } from 'lucide-react';
import { useSession } from './SessionContext';
import { getBrowserSupabaseClient } from '@/lib/supabase/client';
import type { AppNotification } from '@/lib/types';

interface BannerState {
  id: string;
  title: string;
  body: string | null;
  challengeId: string | null;
}

/** iOS-style slide-down banner for realtime notifications. */
export function NotificationBanner() {
  const router = useRouter();
  const { personId } = useSession();
  const [banner, setBanner] = useState<BannerState | null>(null);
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
              title: n.title,
              body: n.body,
              challengeId: n.challenge_id,
            });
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

  const open = () => {
    if (!banner) return;
    const url = banner.challengeId ? `/challenges/${banner.challengeId}` : '/challenges';
    // Mark as read (fire and forget).
    fetch('/api/notifications/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [banner.id] }),
    }).catch(() => {});
    dismiss();
    router.push(url);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[80] flex justify-center px-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))]">
      <AnimatePresence>
        {banner && (
          <motion.button
            type="button"
            onClick={open}
            initial={{ opacity: 0, y: -60, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -40, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="pointer-events-auto flex w-full max-w-[420px] items-center gap-3 rounded-[20px] px-4 py-3 text-left shadow-2xl"
            style={{
              background: 'var(--bg-card)',
              border: '0.5px solid var(--separator)',
            }}
            role="status"
            aria-live="polite"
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
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
