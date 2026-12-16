'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { FitnessDataset } from '@/lib/data';
import { getBrowserSupabaseClient } from '@/lib/supabase/client';
import type { PersonId } from '@/lib/types';
import { useToast } from '@/components/ToastProvider';

export function useLiveDataset(
  initialData: FitnessDataset,
  sessionPersonId?: PersonId | null
) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [override, setOverride] = useState<{
    base: FitnessDataset;
    data: FitnessDataset;
  } | null>(null);

  const dataset =
    override && override.base === initialData ? override.data : initialData;

  const datasetRef = useRef(dataset);
  const sessionRef = useRef<PersonId | null>(sessionPersonId ?? null);

  useEffect(() => {
    datasetRef.current = dataset;
  }, [dataset]);

  useEffect(() => {
    sessionRef.current = sessionPersonId ?? null;
  }, [sessionPersonId]);

  const setDataset = useCallback(
    (updater: FitnessDataset | ((prev: FitnessDataset) => FitnessDataset)) => {
      setOverride((curr) => {
        const current = curr && curr.base === initialData ? curr.data : initialData;
        const next = typeof updater === 'function' ? updater(current) : updater;
        return { base: initialData, data: next };
      });
    },
    [initialData]
  );

  const refetchDataset = useCallback(async () => {
    try {
      const res = await fetch('/api/fitness-data', { cache: 'no-store' });
      if (!res.ok) return null;
      const next = (await res.json()) as FitnessDataset;
      setDataset(next);
      return next;
    } catch {
      return null;
    }
  }, [setDataset]);

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let pendingPersonId: PersonId | null = null;

    const triggerSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(async () => {
        const changedBy = pendingPersonId;
        pendingPersonId = null;

        const next = await refetchDataset();
        router.refresh();

        if (changedBy && changedBy !== sessionRef.current) {
          const activeProfiles = next?.profiles ?? datasetRef.current.profiles;
          const personName = activeProfiles[changedBy]?.display_name ?? 'Your friend';
          pushToast({
            variant: 'info',
            title: `${personName} just updated their stats.`,
          });
        }
      }, 500);
    };

    let channel: ReturnType<ReturnType<typeof getBrowserSupabaseClient>['channel']> | null =
      null;
    let supabase: ReturnType<typeof getBrowserSupabaseClient> | null = null;

    try {
      supabase = getBrowserSupabaseClient();
      channel = supabase
        .channel('zoroxgojo-realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'daily_logs' },
          (payload) => {
            const pid =
              (payload.new as { person_id?: PersonId } | null)?.person_id ??
              (payload.old as { person_id?: PersonId } | null)?.person_id ??
              null;
            if (pid === 'a' || pid === 'b') pendingPersonId = pid;
            triggerSync();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'workouts' },
          (payload) => {
            const pid =
              (payload.new as { person_id?: PersonId } | null)?.person_id ??
              (payload.old as { person_id?: PersonId } | null)?.person_id ??
              null;
            if (pid === 'a' || pid === 'b') pendingPersonId = pid;
            triggerSync();
          }
        )
        .subscribe();
    } catch {
      // Realtime degrades cleanly to 60s polling if client env is unavailable
    }

    const pollInterval = setInterval(() => {
      refetchDataset();
    }, 60_000);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(pollInterval);
      if (supabase && channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [pushToast, refetchDataset, router]);

  return { dataset, setDataset, refetchDataset };
}
