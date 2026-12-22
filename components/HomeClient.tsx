'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ChevronRight, Swords, ClipboardList } from 'lucide-react';
import { useLiveDataset } from '@/hooks/useLiveDataset';
import { useChallengesData } from '@/hooks/useChallengesData';
import { useSession } from './SessionContext';
import { AnimatedNumber } from './AnimatedNumber';
import { PlayerAvatar } from './ui/PlayerAvatar';
import { Button } from './ui/Button';
import { PinSheet } from './PinSheet';
import { SettingsSheet } from './sheets/SettingsSheet';
import { LogTodaySheet } from './sheets/LogTodaySheet';
import { ChallengeBuilderSheet } from './sheets/ChallengeBuilderSheet';
import { useToast } from './ToastProvider';
import {
  personSetCount,
  totalChallengeSets,
  durationLabel,
} from '@/lib/challenges';
import { formatShortDate, getKarachiDateString } from '@/lib/dates';
import type { ChallengesDataset } from '@/lib/challenges-data';
import type { FitnessDataset } from '@/lib/data';
import type { PersonId } from '@/lib/types';

type SheetKind = 'challenge' | 'today' | null;

function timeLeftLabel(deadlineIso: string, now: number): string {
  const ms = new Date(deadlineIso).getTime() - now;
  if (ms <= 0) return 'Time up';
  const hours = Math.floor(ms / 3_600_000);
  const mins = Math.floor((ms % 3_600_000) / 60_000);
  if (hours >= 48) return `${Math.floor(hours / 24)}d ${hours % 24}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${mins}m left`;
}

function RingSet({
  personId,
  snapshot,
  size = 104,
}: {
  personId: PersonId;
  snapshot: FitnessDataset['snapshots'][PersonId];
  size?: number;
}) {
  const profile = snapshot.profile;
  const workoutMin = snapshot.todayBreakdown.workoutMinutes;
  const steps = snapshot.todayLog?.steps ?? 0;
  const water = snapshot.todayLog?.water_liters ?? 0;
  const logged = snapshot.todayBreakdown.logged;

  const rings = [
    {
      value: workoutMin,
      goal: profile.goal_workout_min,
      color: '#FF375F',
      label: 'min',
      display: `${workoutMin}`,
    },
    {
      value: steps,
      goal: profile.goal_steps,
      color: '#30D158',
      label: 'steps',
      display: steps > 0 ? steps.toLocaleString() : '—',
    },
    {
      value: water,
      goal: profile.goal_water_l,
      color: '#64D2FF',
      label: 'water',
      display: water > 0 ? `${water}L` : '—',
    },
  ];

  const stroke = 7;
  const gap = 5;
  const radii = rings.map((_, i) => (size - stroke) / 2 - i * (stroke + gap));
  const circumference = (r: number) => 2 * Math.PI * r;

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          {rings.map((ring, i) => {
            const r = radii[i];
            const pct = Math.min(1, ring.goal > 0 ? ring.value / ring.goal : 0);
            return (
              <g key={ring.label}>
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke="var(--bg-fill-strong)"
                  strokeWidth={stroke}
                />
                <motion.circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={ring.color}
                  strokeWidth={stroke}
                  strokeLinecap="round"
                  strokeDasharray={circumference(r)}
                  initial={{ strokeDashoffset: circumference(r) }}
                  animate={{ strokeDashoffset: circumference(r) * (1 - pct) }}
                  transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: i * 0.08 }}
                />
              </g>
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {logged ? (
            <>
              <span className="tabular-nums text-[15px] font-bold" style={{ color: 'var(--text-primary)' }}>
                {workoutMin > 0 ? `${workoutMin}m` : steps > 0 ? steps.toLocaleString() : `${water}L`}
              </span>
              <span className="text-[10px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                today
              </span>
            </>
          ) : (
            <span className="px-2 text-center text-[11px] font-medium leading-tight" style={{ color: 'var(--text-tertiary)' }}>
              Not logged yet
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-col items-center gap-1">
        <PlayerAvatar personId={personId} profile={profile} size={30} />
        <span className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          {profile.display_name}
        </span>
      </div>
    </div>
  );
}

export function HomeClient({
  initialData,
  initialChallenges,
  initialSessionPersonId,
}: {
  initialData: FitnessDataset;
  initialChallenges: ChallengesDataset | null;
  initialSessionPersonId: PersonId | null;
}) {
  const router = useRouter();
  const { pushToast } = useToast();
  const { personId } = useSession();
  const me = personId ?? initialSessionPersonId;

  const { dataset, refetchDataset } = useLiveDataset(initialData, me);
  const { dataset: challenges, refetch: refetchChallenges } =
    useChallengesData(initialChallenges);

  const [sheet, setSheet] = useState<SheetKind>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinThen, setPinThen] = useState<SheetKind | 'settings' | 'challenge-respond' | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [responding, setResponding] = useState(false);

  const profiles = dataset.profiles;
  const todayStr = dataset.todayStr || getKarachiDateString();

  const pendingIncoming = useMemo(() => {
    if (!me || !challenges) return null;
    return (
      challenges.challenges.find(
        (c) => c.status === 'pending' && c.opponent_id === me
      ) ?? null
    );
  }, [challenges, me]);

  const activeChallenge = useMemo(() => {
    if (!me || !challenges) return null;
    return (
      challenges.challenges.find(
        (c) => c.status === 'active' && (c.challenger_id === me || c.opponent_id === me)
      ) ?? null
    );
  }, [challenges, me]);

  const exercisesFor = (challengeId: string) =>
    challenges?.exercises.filter((e) => e.challenge_id === challengeId) ?? [];

  const respond = async (challengeId: string, action: 'accept' | 'reject') => {
    if (!me) {
      setPinThen('challenge-respond');
      setPinOpen(true);
      return;
    }
    setResponding(true);
    try {
      const res = await fetch(`/api/challenges/${challengeId}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        pushToast({ variant: 'error', title: data.error?.message ?? 'Action failed.' });
      } else {
        pushToast({
          variant: 'success',
          title: action === 'accept' ? 'Challenge accepted.' : 'Challenge declined.',
        });
        refetchChallenges();
      }
    } finally {
      setResponding(false);
    }
  };

  const openSheet = (kind: Exclude<SheetKind, null>) => {
    if (!me) {
      setPinThen(kind);
      setPinOpen(true);
      return;
    }
    setSheet(kind);
  };

  const handlePinSuccess = () => {
    const pending = pinThen;
    setPinThen(null);
    if (pending === 'settings') setSettingsOpen(true);
    else if (pending && pending !== 'challenge-respond') setSheet(pending);
    refetchDataset();
  };

  // Week duel data
  const week = dataset.currentWeek;
  const scoreA = week.scores.a.total;
  const scoreB = week.scores.b.total;
  const lead = scoreA - scoreB;
  const h2h = challenges?.headToHead;
  const streaks = challenges?.streaks;

  const activeExercises = activeChallenge ? exercisesFor(activeChallenge.id) : [];
  const activeTotalSets = totalChallengeSets(activeExercises);
  const [now, setNow] = useState(() => Date.now());
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Responsive placement: mobile = single column in DOM order; tablet =
  // 2-col grid; desktop = 12-col grid — duel + rings in an 8-col main
  // column, challenge card and action buttons in a 4-col right rail.
  const railSpan = 'md:col-span-2 xl:col-start-9 xl:col-span-4';
  const mainSpan = 'xl:col-span-8';

  return (
    <div className="flex flex-col gap-5 md:grid md:grid-cols-2 md:gap-5 xl:grid-cols-12 xl:gap-6">
      {/* Header */}
      <div className="order-1 flex items-start justify-between md:col-span-2 xl:col-span-12">
        <div>
          <h1
            className="font-bold leading-[1.15]"
            style={{
              color: 'var(--text-primary)',
              letterSpacing: '-0.02em',
              fontSize: 'clamp(1.75rem, 1.2rem + 2.4vw, 2.125rem)',
            }}
          >
            Today
          </h1>
          <p className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
            {formatShortDate(todayStr)}
          </p>
        </div>
        {me ? (
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            className="mt-1"
          >
            <PlayerAvatar personId={me} profile={profiles[me]} size={38} />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setPinThen('settings');
              setPinOpen(true);
            }}
            className="mt-2 rounded-full px-3.5 py-1.5 text-[14px] font-semibold"
            style={{ background: 'var(--bg-fill)', color: 'var(--accent-ui-ink)' }}
          >
            Sign in
          </button>
        )}
      </div>

      {/* Pending incoming challenge */}
      {pendingIncoming && (
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="order-2 rounded-[20px] p-4 md:col-span-2 xl:col-span-12"
          style={{
            background: 'var(--bg-card)',
            border: '0.5px solid var(--separator)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="mb-1 flex items-center gap-2">
            <Swords className="h-4 w-4" style={{ color: 'var(--accent-ui)' }} strokeWidth={1.75} aria-hidden="true" />
            <span className="text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
              {profiles[pendingIncoming.challenger_id]?.display_name ?? 'Friend'} challenged you
            </span>
          </div>
          <p className="text-[17px] font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
            {pendingIncoming.title}
          </p>
          <p className="mt-0.5 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
            {durationLabel(pendingIncoming.duration_hours)}
            {pendingIncoming.stake ? ` · ${pendingIncoming.stake}` : ''}
          </p>
          <div className="mt-3 flex gap-2">
            <Button
              variant="tonal"
              onClick={() => respond(pendingIncoming.id, 'reject')}
              disabled={responding}
            >
              Decline
            </Button>
            <Button
              variant="primary"
              onClick={() => respond(pendingIncoming.id, 'accept')}
              disabled={responding}
            >
              {responding ? 'Sending…' : 'Accept'}
            </Button>
          </div>
        </motion.section>
      )}

      {/* Active challenge */}
      {activeChallenge && me && (
        <Link href={`/challenges/${activeChallenge.id}`} className="order-3 block md:col-start-2 xl:col-start-9 xl:col-span-4">
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center gap-3 rounded-[20px] p-4 transition active:scale-[0.99]"
            style={{
              background: 'var(--bg-card)',
              border: '0.5px solid var(--separator)',
              boxShadow: 'var(--shadow-card)',
            }}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {activeChallenge.title}
              </p>
              <div className="mt-2 flex flex-col gap-1.5">
                {(['a', 'b'] as const).map((pid) => {
                  const done = personSetCount(
                    challenges?.progress ?? [],
                    pid
                  );
                  const pct = activeTotalSets > 0 ? done / activeTotalSets : 0;
                  const p = profiles[pid];
                  return (
                    <div key={pid} className="flex items-center gap-2">
                      <span className="w-16 truncate text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {p?.display_name ?? pid.toUpperCase()}
                      </span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: 'var(--bg-fill-strong)' }}>
                        <motion.div
                          className="h-full rounded-full"
                          style={{ background: p?.color ?? (pid === 'a' ? '#FF9F0A' : '#0A84FF') }}
                          initial={false}
                          animate={{ width: `${Math.min(100, pct * 100)}%` }}
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                        />
                      </div>
                      <span className="tabular-nums w-10 text-right text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {done}/{activeTotalSets}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-[15px] font-bold tabular-nums" style={{ color: 'var(--accent-ui)' }}>
                {activeChallenge.deadline_at ? timeLeftLabel(activeChallenge.deadline_at, now) : ''}
              </span>
              <ChevronRight className="h-4 w-4" style={{ color: 'var(--text-tertiary)' }} strokeWidth={1.75} aria-hidden="true" />
            </div>
          </motion.section>
        </Link>
      )}

      {/* This week duel */}
      <section
        className={`order-4 rounded-[20px] p-4 md:col-span-1 ${mainSpan}`}
        style={{
          background: 'var(--bg-card)',
          border: '0.5px solid var(--separator)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
            This week
          </h2>
          <Link href="/weeks" className="text-[13px] font-medium" style={{ color: 'var(--accent-ui)' }}>
            Weeks
          </Link>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <PlayerAvatar personId="a" profile={profiles.a} size={34} />
            <span className="max-w-full truncate text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {profiles.a.display_name}
            </span>
            <span className="tabular-nums text-[26px] font-bold leading-none" style={{ color: 'var(--text-primary)' }}>
              <AnimatedNumber value={scoreA} />
            </span>
          </div>
          <div className="text-center">
            <p className="text-[12px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
              {week.daysLeft} day{week.daysLeft === 1 ? '' : 's'} left
            </p>
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <PlayerAvatar personId="b" profile={profiles.b} size={34} />
            <span className="max-w-full truncate text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {profiles.b.display_name}
            </span>
            <span className="tabular-nums text-[26px] font-bold leading-none" style={{ color: 'var(--text-primary)' }}>
              <AnimatedNumber value={scoreB} />
            </span>
          </div>
        </div>
        {/* Split bar */}
        <div className="mt-3 flex h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--bg-fill-strong)' }}>
          <motion.div
            className="h-full"
            style={{ background: profiles.a.color }}
            initial={false}
            animate={{ width: `${scoreA + scoreB > 0 ? (scoreA / (scoreA + scoreB)) * 100 : 50}%` }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          />
          <motion.div
            className="h-full"
            style={{ background: profiles.b.color }}
            initial={false}
            animate={{ width: `${scoreA + scoreB > 0 ? (scoreB / (scoreA + scoreB)) * 100 : 50}%` }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          />
        </div>
        <p className="mt-2.5 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>
          {lead === 0
            ? 'Dead even'
            : `${profiles[lead > 0 ? 'a' : 'b'].display_name} leads by ${Math.abs(lead)} point${Math.abs(lead) === 1 ? '' : 's'}`}
          {week.daysLeft > 0 ? `, ${week.daysLeft} day${week.daysLeft === 1 ? '' : 's'} left` : ''}
        </p>
        {h2h && (h2h.a.wins + h2h.a.losses + h2h.a.draws > 0) && (
          <p className="mt-1 text-center text-[12px]" style={{ color: 'var(--text-tertiary)' }}>
            {profiles.a.display_name} {h2h.a.wins}–{h2h.a.losses}–{h2h.a.draws} {profiles.b.display_name}
            {streaks && (streaks.a > 0 || streaks.b > 0) && (
              <> · {streaks.a > streaks.b ? `${profiles.a.display_name} on a ${streaks.a} win streak` : streaks.b > streaks.a ? `${profiles.b.display_name} on a ${streaks.b} win streak` : ''}</>
            )}
          </p>
        )}
      </section>

      {/* Rings */}
      <section
        className="order-5 grid grid-cols-2 gap-3 rounded-[20px] px-2 py-4 md:col-span-1 xl:col-span-12"
        style={{
          background: 'var(--bg-card)',
          border: '0.5px solid var(--separator)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <RingSet personId="a" snapshot={dataset.snapshots.a} />
        <RingSet personId="b" snapshot={dataset.snapshots.b} />
        <div className="col-span-2 mt-1 flex items-center justify-center gap-4">
          {[
            { color: '#FF375F', label: 'Workout' },
            { color: '#30D158', label: 'Steps' },
            { color: '#64D2FF', label: 'Water' },
          ].map((l) => (
            <span key={l.label} className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
              <span className="h-2 w-2 rounded-full" style={{ background: l.color }} aria-hidden="true" />
              {l.label}
            </span>
          ))}
        </div>
      </section>

      {/* Actions */}
      <div className={`order-6 flex flex-col gap-2.5 pt-1 ${railSpan}`}>
        <Button variant="primary" size="lg" onClick={() => openSheet('challenge')}>
          <Swords className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          Challenge
        </Button>
        <Button variant="tonal" size="lg" onClick={() => openSheet('today')}>
          <ClipboardList className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          Log today
        </Button>
      </div>

      {/* Sheets */}
      <PinSheet
        open={pinOpen}
        onClose={() => {
          setPinOpen(false);
          setPinThen(null);
        }}
        onSuccess={handlePinSuccess}
        profiles={[profiles.a, profiles.b]}
      />
      <SettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        personId={me}
        profile={me ? profiles[me] : undefined}
      />
      <LogTodaySheet
        open={sheet === 'today'}
        onClose={() => setSheet(null)}
        personId={me ?? 'a'}
        dataset={dataset}
        onSaved={() => {
          refetchDataset();
          router.refresh();
        }}
      />
      <ChallengeBuilderSheet
        open={sheet === 'challenge'}
        onClose={() => setSheet(null)}
        onSent={() => {
          refetchChallenges();
          router.refresh();
        }}
      />
    </div>
  );
}
