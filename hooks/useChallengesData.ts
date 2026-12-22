'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChallengesDataset } from '@/lib/challenges-data';
import { getBrowserSupabaseClient } from '@/lib/supabase/client';

/**
 * Client-side challenges dataset with Supabase Realtime refresh.
 * Falls back to a 60s poll if Realtime is unavailable.
 */
export function useChallengesData(initialData: ChallengesDataset | null) {
  const [override, setOverride] = useState<{
    base: ChallengesDataset | null;
    data: ChallengesDataset;
  } | null>(null);

  const dataset =
    override && override.base === initialData ? override.data : initialData;

  const refetch = useCallback(async () => {
    try {
      const res = await fetch('/api/challenges-data', { cache: 'no-store' });
      if (!res.ok) return null;
      const next = (await res.json()) as ChallengesDataset;
      setOverride({ base: initialData, data: next });
      return next;
    } catch {
      return null;
    }
  }, [initialData]);

  const refetchRef = useRef(refetch);
  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  useEffect(() => {
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const trigger = () => {
      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => refetchRef.current(), 400);
    };

    let channel: ReturnType<
      ReturnType<typeof getBrowserSupabaseClient>['channel']
    > | null = null;
    let supabase: ReturnType<typeof getBrowserSupabaseClient> | null = null;
    try {
      supabase = getBrowserSupabaseClient();
      channel = supabase
        .channel('zxg-challenges-realtime')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'challenges' }, trigger)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'challenge_progress' },
          trigger
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications' },
          trigger
        )
        .subscribe();
    } catch {
      // Realtime optional.
    }

    const poll = setInterval(() => refetchRef.current(), 60_000);
    return () => {
      if (debounce) clearTimeout(debounce);
      clearInterval(poll);
      if (supabase && channel) supabase.removeChannel(channel);
    };
  }, []);

  return { dataset, refetch };
}
