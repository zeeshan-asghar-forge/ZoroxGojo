'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { SegmentedControl } from './ui/SegmentedControl';
import { useSession } from './SessionContext';
import { TrendsClient } from './TrendsClient';
import { HistoryClient } from './HistoryClient';
import { LogClient } from './LogClient';
import type { FitnessDataset } from '@/lib/data';
import type { PersonId } from '@/lib/types';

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
      className="rounded-[20px] p-4"
      style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)' }}
    >
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          Personal bests
        </h2>
        <span className="text-[13px] font-medium" style={{ color: p.color }}>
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

export function ProgressClient({
  initialData,
  initialSessionPersonId,
  initialTab = 'trends',
}: {
  initialData: FitnessDataset;
  initialSessionPersonId: PersonId | null;
  initialTab?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);

  return (
    <div className="flex flex-col gap-4">
      <h1
        className="text-[34px] font-bold leading-[41px]"
        style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}
      >
        Progress
      </h1>

      <PersonalBestsCard dataset={initialData} />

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
        {tab === 'entries' && (
          <LogClient
            initialData={initialData}
            initialSessionPersonId={initialSessionPersonId}
          />
        )}
      </motion.div>
    </div>
  );
}
