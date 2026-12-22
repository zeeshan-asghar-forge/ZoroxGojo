'use client';

import React, { useMemo } from 'react';
import { ClipboardList } from 'lucide-react';
import type { FitnessDataset } from '@/lib/data';
import { formatShortDate } from '@/lib/dates';
import { calculateDailyPoints } from '@/lib/scoring';
import { useLiveDataset } from '@/hooks/useLiveDataset';
import { useSession } from './SessionContext';
import type { PersonId } from '@/lib/types';

interface Entry {
  id: string;
  date: string;
  personId: PersonId;
  kind: 'log' | 'workout';
  title: string;
  detail: string;
  points: number | null;
}

export function EntriesClient({ initialData }: { initialData: FitnessDataset }) {
  const { dataset } = useLiveDataset(initialData);
  const { personId } = useSession();
  const me: PersonId = personId ?? 'a';

  const allLogs = dataset.logs;
  const allWorkouts = dataset.workouts;

  const entries = useMemo<Entry[]>(() => {
    const list: Entry[] = [];
    const logMap = new Map<string, typeof allLogs>();
    for (const l of allLogs) {
      const key = `${l.person_id}:${l.log_date}`;
      const arr = logMap.get(key);
      if (arr) arr.push(l);
      else logMap.set(key, [l]);
    }
    const workoutMap = new Map<string, typeof allWorkouts>();
    for (const w of allWorkouts) {
      const key = `${w.person_id}:${w.log_date}`;
      const arr = workoutMap.get(key);
      if (arr) arr.push(w);
      else workoutMap.set(key, [w]);
    }

    const dates = new Set<string>();
    for (const l of allLogs) dates.add(`${l.person_id}:${l.log_date}`);
    for (const w of allWorkouts) dates.add(`${w.person_id}:${w.log_date}`);

    const sorted = [...dates].sort().reverse().slice(0, 90);
    for (const key of sorted) {
      const [pid, date] = key.split(':') as [PersonId, string];
      const logs = logMap.get(key) ?? [];
      const workouts = workoutMap.get(key) ?? [];
      const pts = calculateDailyPoints(logs[0], workouts).total;
      for (const l of logs) {
        const parts: string[] = [];
        if (l.steps != null) parts.push(`${l.steps.toLocaleString()} steps`);
        if (l.water_liters != null) parts.push(`${l.water_liters} L water`);
        if (l.sleep_hours != null) parts.push(`${l.sleep_hours} h sleep`);
        if (l.weight_kg != null) parts.push(`${l.weight_kg} kg`);
        list.push({
          id: `log-${l.id}`,
          date,
          personId: pid,
          kind: 'log',
          title: 'Daily log',
          detail: parts.join(' · ') || 'Metrics only',
          points: pts,
        });
      }
      for (const w of workouts) {
        list.push({
          id: `wk-${w.id}`,
          date,
          personId: pid,
          kind: 'workout',
          title: w.type || 'Workout',
          detail: `${w.duration_min} min · intensity ${w.intensity}/5${w.calories ? ` · ${w.calories} kcal` : ''}`,
          points: pts,
        });
      }
    }
    return list;
  }, [allLogs, allWorkouts]);

  const visible = entries.filter((e) => e.personId === me);
  const byDate = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const e of visible) {
      const arr = map.get(e.date);
      if (arr) arr.push(e);
      else map.set(e.date, [e]);
    }
    return [...map.entries()];
  }, [visible]);

  return (
    <div className="flex flex-col gap-3">
      <p className="px-1 text-[13px]" style={{ color: 'var(--text-tertiary)' }}>
        Showing entries for {dataset.profiles[me].display_name}. Log new entries from Home.
      </p>
      {byDate.length === 0 && (
        <div
          className="flex flex-col items-center gap-2 rounded-[var(--radius-card)] px-6 py-10 text-center"
          style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)' }}
        >
          <ClipboardList className="h-8 w-8" style={{ color: 'var(--text-tertiary)' }} strokeWidth={1.5} aria-hidden="true" />
          <p className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            No entries yet
          </p>
          <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
            Log today from the Home tab to start your history.
          </p>
        </div>
      )}
      {byDate.map(([date, items]) => (
        <section
          key={date}
          className="overflow-hidden rounded-[var(--radius-card)]"
          style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)', boxShadow: 'var(--shadow-card)' }}
        >
          <header className="flex items-center justify-between px-4 pb-1 pt-3">
            <h2 className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {formatShortDate(date)}
            </h2>
            <span className="text-[12px] font-medium tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
              {items[0].points ?? '—'} pts
            </span>
          </header>
          <ul className="divide-y px-1 pb-1" style={{ borderColor: 'var(--separator)' }}>
            {items.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-3 py-2.5">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-bold uppercase"
                  style={{
                    background: e.kind === 'workout' ? 'var(--ring-workout)' : 'var(--bg-fill)',
                    color: e.kind === 'workout' ? '#fff' : 'var(--text-secondary)',
                  }}
                  aria-hidden="true"
                >
                  {e.kind === 'workout' ? 'W' : 'D'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {e.title}
                  </p>
                  <p className="truncate text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                    {e.detail}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
