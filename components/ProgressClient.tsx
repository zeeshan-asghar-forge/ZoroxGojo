'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { motion } from 'framer-motion';
import { Footprints, Moon, Scale, Droplets } from 'lucide-react';
import { SegmentedControl } from './ui/SegmentedControl';
import { Sparkline } from './ui/Sparkline';
import { useSession } from './SessionContext';
import { HistoryClient } from './HistoryClient';
import { EntriesClient } from './EntriesClient';
import { useLiveDataset } from '@/hooks/useLiveDataset';
import { getRecentDateRange } from '@/lib/dates';
import type { FitnessDataset } from '@/lib/data';
import type { PersonId, DailyLog } from '@/lib/types';
import { playerTextColor } from '@/lib/player-colors';

const TrendsClient = dynamic(() => import('./TrendsClient').then((m) => m.TrendsClient), {
  ssr: false,
  loading: () => (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-64 animate-pulse rounded-[var(--radius-card)]" style={{ background: 'var(--bg-fill)' }} />
      ))}
    </div>
  ),
});

type Tab = 'trends' | 'calendar' | 'entries';

const TABS: { value: Tab; label: string }[] = [
  { value: 'trends', label: 'Trends' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'entries', label: 'Entries' },
];

function PersonalBestsCard({ dataset }: { dataset: FitnessDataset }) {
  const { personId } = useSession();
  const pid: PersonId = personId ?? 'a';
  const snap = dataset.snapshots[pid];
  const pb = snap.personalBests;
  const p = snap.profile;

  const items = [
    { label: 'Best streak', value: `${pb.longestStreak} days` },
    { label: 'Most steps', value: pb.mostSteps ? pb.mostSteps.value.toLocaleString() : '—' },
    {
      label: 'Longest workout',
      value: pb.longestWorkout ? `${pb.longestWorkout.value} min` : '—',
    },
    { label: 'Best week', value: pb.bestWeek ? `${pb.bestWeek.total} pts` : '—' },
  ];

  return (
    <section
      className="rounded-[var(--radius-card)] p-4"
      style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)', boxShadow: 'var(--shadow-card)' }}
    >
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          Personal bests
        </h2>
        <span className="text-[13px] font-medium" style={{ color: playerTextColor(pid) }}>
          {p.display_name}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {items.map((item) => (
          <div key={item.label}>
            <p className="text-[12px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
              {item.label}
            </p>
            <p className="tabular-nums text-[17px] font-bold" style={{ color: 'var(--text-primary)' }}>
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function StatTiles({ dataset }: { dataset: FitnessDataset }) {
  const { personId } = useSession();
  const pid: PersonId = personId ?? 'a';
  const { dataset: live } = useLiveDataset(dataset);

  const liveLogs = live.logs;
  const liveProfiles = live.profiles;

  const tiles = useMemo(() => {
    const dates = getRecentDateRange(7, new Date());
    const byDate = new Map(liveLogs.filter((l) => l.person_id === pid).map((l) => [l.log_date, l]));
    const series = (pick: (l: DailyLog) => number | null) =>
      dates.map((d) => {
        const l = byDate.get(d);
        return l ? pick(l) ?? 0 : 0;
      });
    const logs = dates.map((d) => byDate.get(d));
    const avg = (vals: (number | null | undefined)[]) => {
      const nums = vals.filter((v): v is number => typeof v === 'number');
      return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
    };
    const color = liveProfiles[pid].color;
    return [
      {
        label: 'Steps',
        icon: Footprints,
        value: avg(logs.map((l) => l?.steps)),
        format: (v: number) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`,
        unit: 'avg / day',
        values: series((l) => l.steps),
        color,
      },
      {
        label: 'Water',
        icon: Droplets,
        value: avg(logs.map((l) => l?.water_liters)),
        format: (v: number) => `${v.toFixed(1)} L`,
        unit: 'avg / day',
        values: series((l) => l.water_liters),
        color: 'var(--ring-water)',
      },
      {
        label: 'Sleep',
        icon: Moon,
        value: avg(logs.map((l) => l?.sleep_hours)),
        format: (v: number) => `${v.toFixed(1)} h`,
        unit: 'avg / day',
        values: series((l) => l.sleep_hours),
        color: 'var(--ring-steps)',
      },
      {
        label: 'Weight',
        icon: Scale,
        value: logs.map((l) => l?.weight_kg).filter((v): v is number => typeof v === 'number').pop() ?? null,
        format: (v: number) => `${v.toFixed(1)} kg`,
        unit: 'latest',
        values: series((l) => l.weight_kg),
        color: 'var(--text-secondary)',
      },
    ];
  }, [liveLogs, liveProfiles, pid]);

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t) => (
        <div
          key={t.label}
          className="rounded-[var(--radius-card)] p-3.5"
          style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: 'var(--text-tertiary)' }}>
              <t.icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              {t.label}
            </p>
            <Sparkline values={t.values} color={t.color} width={64} height={22} />
          </div>
          <p className="mt-1.5 tabular-nums text-[20px] font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
            {t.value === null ? '—' : t.format(t.value)}
          </p>
          <p className="text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>{t.unit} · 7 days</p>
        </div>
      ))}
    </div>
  );
}

export function ProgressClient({
  initialData,
  initialTab = 'trends',
}: {
  initialData: FitnessDataset;
  initialTab?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);

  return (
    <div className="flex flex-col gap-4">
      <h1
        className="text-[clamp(1.75rem,6vw,2.125rem)] font-bold leading-[1.15]"
        style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}
      >
        Progress
      </h1>

      {tab === 'trends' && <StatTiles dataset={initialData} />}

      <SegmentedControl
        ariaLabel="Progress view"
        options={TABS}
        value={tab}
        onChange={setTab}
      />

      <motion.div
        key={tab}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18 }}
      >
        {tab === 'trends' && <TrendsClient initialData={initialData} />}
        {tab === 'calendar' && <HistoryClient initialData={initialData} />}
        {tab === 'entries' && <EntriesClient initialData={initialData} />}
        {tab !== 'entries' && <PersonalBestsCard dataset={initialData} />}
      </motion.div>
    </div>
  );
}
