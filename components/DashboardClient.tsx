'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Award,
  Clock,
  Crown,
  Dumbbell,
  Flame,
  Footprints,
  Moon,
  PenSquare,
  Scale,
  Smile,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import type { FitnessDataset, PersonTodaySnapshot } from '@/lib/data';
import { formatRelativeTime, formatShortDate, formatWeekRange } from '@/lib/dates';
import type { PersonId, Profile } from '@/lib/types';
import { useLiveDataset } from '@/hooks/useLiveDataset';
import { AnimatedNumber } from './AnimatedNumber';
import { GoalEditorModal } from './GoalEditorModal';
import { ProgressRing } from './ProgressRing';

const MOOD_LABELS: Record<number, { label: string; emoji: string }> = {
  1: { label: 'Drained', emoji: '😫' },
  2: { label: 'Low', emoji: '😕' },
  3: { label: 'Steady', emoji: '😐' },
  4: { label: 'Strong', emoji: '😄' },
  5: { label: 'Peak', emoji: '🔥' },
};

const cardVariants = {
  hidden: { opacity: 0, y: 14 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.05, duration: 0.35, ease: [0.22, 1, 0.36, 1] as const },
  }),
};

function PersonTodayCard({
  personId,
  snapshot,
  weekScore,
  isLoggedInSelf,
  onProfileUpdated,
  index,
}: {
  personId: PersonId;
  snapshot: PersonTodaySnapshot;
  weekScore: FitnessDataset['currentWeek']['scores']['a'];
  isLoggedInSelf: boolean;
  onProfileUpdated: (updated: Profile) => void;
  index: number;
}) {
  const {
    profile,
    todayLog,
    todayWorkouts,
    todayBreakdown,
    lastUpdatedAt,
    latestWeightKg,
    streaks,
  } = snapshot;

  const isA = personId === 'a';
  const accentFill = isA ? 'var(--accent-a-fill)' : 'var(--accent-b-fill)';
  const accentText = isA ? 'var(--accent-a-text)' : 'var(--accent-b-text)';
  const accentSoft = isA ? 'var(--accent-a-soft)' : 'var(--accent-b-soft)';
  const accentBorder = isA ? 'var(--accent-a-border)' : 'var(--accent-b-border)';

  const hasLoggedToday = todayBreakdown.logged;
  const steps = todayLog?.steps ?? 0;
  const water = todayLog?.water_liters ?? 0;
  const sleep = todayLog?.sleep_hours ?? 0;
  const workoutMin = todayBreakdown.workoutMinutes;
  const moodInfo = todayLog?.mood ? MOOD_LABELS[todayLog.mood] : null;

  const weeklyParts = Object.values(weekScore.dailyBreakdown).reduce(
    (acc, d) => ({
      workout: acc.workout + d.workoutPoints,
      steps: acc.steps + d.stepsPoints,
      water: acc.water + d.waterPoints,
      sleep: acc.sleep + d.sleepPoints,
    }),
    { workout: 0, steps: 0, water: 0, sleep: 0 }
  );

  return (
    <motion.section
      custom={index}
      initial="hidden"
      animate="visible"
      variants={cardVariants}
      aria-label={`${profile.display_name} today`}
      className="glass-card flex flex-col justify-between rounded-3xl p-5 sm:p-6"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-sm font-black text-slate-950"
              style={{ background: accentFill }}
            >
              {profile.display_name.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-lg font-bold text-[var(--text-primary)]">
                  {profile.display_name}
                </h2>
                <span
                  className="rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider"
                  style={{
                    background: accentSoft,
                    borderColor: accentBorder,
                    color: accentText,
                  }}
                >
                  Today: <AnimatedNumber value={todayBreakdown.total} /> pts
                </span>
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {hasLoggedToday && lastUpdatedAt
                  ? `Updated ${formatRelativeTime(lastUpdatedAt)}`
                  : 'Not logged yet today'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold"
              style={{
                background: streaks.currentStreak > 0 ? accentSoft : 'var(--bg-subtle)',
                borderColor:
                  streaks.currentStreak > 0 ? accentBorder : 'var(--border-glass)',
                color:
                  streaks.currentStreak > 0 ? accentText : 'var(--text-secondary)',
              }}
              title="Current consecutive logged days (best streak next to it)"
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums">{streaks.currentStreak}d</span>
              <span className="text-[var(--text-muted)]">· Best {streaks.bestStreak}d</span>
            </div>
            {isLoggedInSelf && (
              <GoalEditorModal profile={profile} onUpdated={onProfileUpdated} />
            )}
          </div>
        </div>

        {!hasLoggedToday && (
          <div className="glass-subtle mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
            <p className="text-xs text-[var(--text-secondary)]">
              No stats logged yet today — rings stay ready when {profile.display_name} checks in.
            </p>
            <Link
              href="/log"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition hover:brightness-110"
              style={{ background: accentSoft, color: accentText }}
            >
              <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log today</span>
            </Link>
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <ProgressRing
            value={steps}
            goal={profile.goal_steps}
            label="Steps"
            valueText={`${steps.toLocaleString()} / ${(profile.goal_steps / 1000).toFixed(1)}k`}
            accentVar={personId}
          />
          <ProgressRing
            value={water}
            goal={profile.goal_water_l}
            label="Water"
            valueText={`${water} / ${profile.goal_water_l} L`}
            accentVar={personId}
          />
          <ProgressRing
            value={sleep}
            goal={profile.goal_sleep_h}
            label="Sleep"
            valueText={`${sleep} / ${profile.goal_sleep_h} h`}
            accentVar={personId}
          />
          <ProgressRing
            value={workoutMin}
            goal={profile.goal_workout_min}
            label="Workout"
            valueText={`${workoutMin} / ${profile.goal_workout_min}m`}
            accentVar={personId}
          />
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <span className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Weight:{' '}
              <strong className="tabular-nums text-[var(--text-primary)]">
                {todayLog?.weight_kg !== null && todayLog?.weight_kg !== undefined
                  ? `${todayLog.weight_kg} kg`
                  : latestWeightKg !== null
                    ? `${latestWeightKg} kg (last)`
                    : '—'}
              </strong>
            </span>
          </span>

          <span className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <Smile className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Mood:{' '}
              <strong className="text-[var(--text-primary)]">
                {moodInfo ? `${moodInfo.emoji} ${moodInfo.label}` : '—'}
              </strong>
            </span>
          </span>

          {todayLog?.calories_burned !== null &&
            todayLog?.calories_burned !== undefined && (
              <span className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                  {todayLog.calories_burned.toLocaleString()} kcal
                </span>
              </span>
            )}
        </div>

        {todayWorkouts.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {todayWorkouts.map((w) => (
              <span
                key={w.id}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold"
                style={{
                  background: accentSoft,
                  borderColor: accentBorder,
                  color: accentText,
                }}
              >
                <Dumbbell className="h-3 w-3" aria-hidden="true" />
                <span>
                  {w.type} · {w.duration_min}m
                </span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 border-t border-[var(--border-glass)] pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            This Week Breakdown
          </span>
          <span className="tabular-nums font-bold text-[var(--text-primary)]">
            {weekScore.loggedDays}/7 days logged
            {weekScore.consistencyBonus > 0 ? ' · +5 bonus' : ''}
          </span>
        </div>
        <div className="mt-2.5 grid grid-cols-4 gap-2 text-center">
          <div className="glass-subtle rounded-xl px-2 py-1.5">
            <p className="text-[10px] uppercase text-[var(--text-muted)]">Workout</p>
            <p className="tabular-nums text-sm font-bold text-[var(--text-primary)]">
              {weeklyParts.workout}
            </p>
          </div>
          <div className="glass-subtle rounded-xl px-2 py-1.5">
            <p className="text-[10px] uppercase text-[var(--text-muted)]">Steps</p>
            <p className="tabular-nums text-sm font-bold text-[var(--text-primary)]">
              {weeklyParts.steps}
            </p>
          </div>
          <div className="glass-subtle rounded-xl px-2 py-1.5">
            <p className="text-[10px] uppercase text-[var(--text-muted)]">Water</p>
            <p className="tabular-nums text-sm font-bold text-[var(--text-primary)]">
              {weeklyParts.water}
            </p>
          </div>
          <div className="glass-subtle rounded-xl px-2 py-1.5">
            <p className="text-[10px] uppercase text-[var(--text-muted)]">Sleep</p>
            <p className="tabular-nums text-sm font-bold text-[var(--text-primary)]">
              {weeklyParts.sleep}
            </p>
          </div>
        </div>
      </div>
    </motion.section>
  );
}

export function DashboardClient({
  initialData,
  sessionPersonId,
}: {
  initialData: FitnessDataset;
  sessionPersonId: PersonId | null;
}) {
  const { dataset, setDataset } = useLiveDataset(initialData, sessionPersonId);
  const { currentWeek, profiles, snapshots, activityFeed } = dataset;

  const scoreA = currentWeek.scores.a;
  const scoreB = currentWeek.scores.b;
  const totalCombined = scoreA.total + scoreB.total;
  const ratioA = totalCombined > 0 ? (scoreA.total / totalCombined) * 100 : 50;

  const leaderName =
    currentWeek.winner === 'a'
      ? profiles.a.display_name
      : currentWeek.winner === 'b'
        ? profiles.b.display_name
        : null;

  let statusHeadline = 'All tied right now';
  if (currentWeek.winner !== 'draw' && leaderName) {
    statusHeadline =
      currentWeek.pointGap > 0
        ? `${leaderName} leads by ${currentWeek.pointGap} pt${currentWeek.pointGap === 1 ? '' : 's'}`
        : `${leaderName} leads on logged days (${Math.max(scoreA.loggedDays, scoreB.loggedDays)} vs ${Math.min(scoreA.loggedDays, scoreB.loggedDays)})`;
  }

  const handleProfileUpdated = (updated: Profile) => {
    setDataset((prev) => ({
      ...prev,
      profiles: {
        ...prev.profiles,
        [updated.id]: updated,
      },
      snapshots: {
        ...prev.snapshots,
        [updated.id]: {
          ...prev.snapshots[updated.id],
          profile: updated,
        },
      },
    }));
  };

  return (
    <div className="space-y-5">
      {/* Hero Head-to-Head Weekly Arena Card */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
        aria-label="Current week head-to-head scoreboard"
        className="glass-card relative overflow-hidden rounded-3xl p-5 sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-a-border)] bg-[var(--accent-a-soft)] px-3 py-1 text-xs font-bold text-[var(--accent-a-text)]">
              <span className="h-2 w-2 rounded-full bg-current animate-pulse" />
              In progress
            </span>
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {formatWeekRange(currentWeek.weekStart)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="glass-subtle rounded-full px-3 py-1 text-xs font-semibold text-[var(--text-primary)] tabular-nums">
              {currentWeek.daysLeft === 1
                ? 'Final day today'
                : `${currentWeek.daysLeft} days left`}
            </span>
            <Link
              href="/log"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold text-slate-950 transition hover:brightness-110"
              style={{ background: 'var(--accent-a-fill)' }}
            >
              <PenSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log Today</span>
            </Link>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 items-center gap-6 sm:grid-cols-[1fr_auto_1fr]">
          {/* Person A */}
          <div className="flex items-center justify-between sm:justify-start sm:gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ background: 'var(--accent-a-fill)' }}
                />
                <span className="truncate text-base font-bold text-[var(--text-primary)] sm:text-lg">
                  {profiles.a.display_name}
                </span>
                {currentWeek.winner === 'a' && (
                  <Crown
                    className="h-4 w-4 shrink-0"
                    style={{ color: 'var(--accent-a-text)' }}
                    aria-label="Current leader"
                  />
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                {scoreA.loggedDays}/7 days ·{' '}
                {scoreA.consistencyBonus > 0 ? '+5 streak bonus' : '7 days = +5 bonus'}
              </p>
            </div>
            <div className="text-right sm:ml-auto">
              <p
                className="text-4xl font-black tracking-tight sm:text-5xl"
                style={{ color: 'var(--accent-a-text)' }}
              >
                <AnimatedNumber value={scoreA.total} />
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                pts
              </p>
            </div>
          </div>

          {/* Center VS */}
          <div className="hidden flex-col items-center justify-center sm:flex">
            <span className="glass-subtle flex h-10 w-10 items-center justify-center rounded-2xl text-xs font-black uppercase tracking-widest text-[var(--text-muted)]">
              VS
            </span>
          </div>

          {/* Person B */}
          <div className="flex items-center justify-between sm:flex-row-reverse sm:justify-start sm:gap-4">
            <div className="min-w-0 sm:text-right">
              <div className="flex items-center gap-2 sm:flex-row-reverse">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ background: 'var(--accent-b-fill)' }}
                />
                <span className="truncate text-base font-bold text-[var(--text-primary)] sm:text-lg">
                  {profiles.b.display_name}
                </span>
                {currentWeek.winner === 'b' && (
                  <Crown
                    className="h-4 w-4 shrink-0"
                    style={{ color: 'var(--accent-b-text)' }}
                    aria-label="Current leader"
                  />
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                {scoreB.loggedDays}/7 days ·{' '}
                {scoreB.consistencyBonus > 0 ? '+5 streak bonus' : '7 days = +5 bonus'}
              </p>
            </div>
            <div className="text-right sm:mr-auto sm:text-left">
              <p
                className="text-4xl font-black tracking-tight sm:text-5xl"
                style={{ color: 'var(--accent-b-text)' }}
              >
                <AnimatedNumber value={scoreB.total} />
              </p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                pts
              </p>
            </div>
          </div>
        </div>

        {/* Head-to-Head Progress Bar */}
        <div className="mt-6">
          <div
            className="flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)] p-0.5 ring-1 ring-[var(--border-glass)]"
            role="progressbar"
            aria-label={statusHeadline}
            aria-valuenow={Math.round(ratioA)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <motion.div
              className="h-full rounded-l-full"
              style={{ background: 'var(--accent-a-fill)' }}
              initial={{ width: '50%' }}
              animate={{ width: `${ratioA}%` }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            />
            <motion.div
              className="h-full rounded-r-full"
              style={{ background: 'var(--accent-b-fill)' }}
              initial={{ width: '50%' }}
              animate={{ width: `${100 - ratioA}%` }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">{statusHeadline}</p>
            <p className="text-[var(--text-muted)]">
              Max 29 pts/day + 5 bonus for logging 7/7 days
            </p>
          </div>
        </div>
      </motion.section>

      {/* Bento Grid: Today Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <PersonTodayCard
          personId="a"
          snapshot={snapshots.a}
          weekScore={scoreA}
          isLoggedInSelf={sessionPersonId === 'a'}
          onProfileUpdated={handleProfileUpdated}
          index={1}
        />
        <PersonTodayCard
          personId="b"
          snapshot={snapshots.b}
          weekScore={scoreB}
          isLoggedInSelf={sessionPersonId === 'b'}
          onProfileUpdated={handleProfileUpdated}
          index={2}
        />
      </div>

      {/* Bento Row 2: Personal Bests + Live Activity Feed */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Personal Bests */}
        <motion.section
          custom={3}
          initial="hidden"
          animate="visible"
          variants={cardVariants}
          aria-label="Personal bests"
          className="glass-card rounded-3xl p-5 sm:p-6 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5" style={{ color: 'var(--accent-a-text)' }} aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Personal Bests
              </h2>
            </div>
            <Link
              href="/weeks"
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              All weeks →
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {[
              {
                label: 'Longest Streak',
                icon: Flame,
                aVal: `${snapshots.a.personalBests.longestStreak} days`,
                bVal: `${snapshots.b.personalBests.longestStreak} days`,
              },
              {
                label: 'Most Steps in a Day',
                icon: Footprints,
                aVal: snapshots.a.personalBests.mostSteps
                  ? `${snapshots.a.personalBests.mostSteps.value.toLocaleString()}`
                  : '—',
                bVal: snapshots.b.personalBests.mostSteps
                  ? `${snapshots.b.personalBests.mostSteps.value.toLocaleString()}`
                  : '—',
              },
              {
                label: 'Longest Workout',
                icon: Dumbbell,
                aVal: snapshots.a.personalBests.longestWorkout
                  ? `${snapshots.a.personalBests.longestWorkout.value}m ${snapshots.a.personalBests.longestWorkout.type}`
                  : '—',
                bVal: snapshots.b.personalBests.longestWorkout
                  ? `${snapshots.b.personalBests.longestWorkout.value}m ${snapshots.b.personalBests.longestWorkout.type}`
                  : '—',
              },
              {
                label: 'Best Week Score',
                icon: Trophy,
                aVal: snapshots.a.personalBests.bestWeek
                  ? `${snapshots.a.personalBests.bestWeek.total} pts`
                  : '—',
                bVal: snapshots.b.personalBests.bestWeek
                  ? `${snapshots.b.personalBests.bestWeek.total} pts`
                  : '—',
              },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <div
                  key={row.label}
                  className="glass-subtle rounded-2xl p-3"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{row.label}</span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-2 text-sm font-bold tabular-nums">
                    <div>
                      <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
                        {profiles.a.display_name}
                      </span>
                      <span style={{ color: 'var(--accent-a-text)' }}>{row.aVal}</span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
                        {profiles.b.display_name}
                      </span>
                      <span style={{ color: 'var(--accent-b-text)' }}>{row.bVal}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>

        {/* Live Activity Feed */}
        <motion.section
          custom={4}
          initial="hidden"
          animate="visible"
          variants={cardVariants}
          aria-label="Live activity feed"
          className="glass-card rounded-3xl p-5 sm:p-6 lg:col-span-7"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5" style={{ color: 'var(--accent-b-text)' }} aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Live Activity Feed
              </h2>
            </div>
            <Link
              href="/history"
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Full history →
            </Link>
          </div>

          {activityFeed.length === 0 ? (
            <div className="glass-subtle mt-4 flex flex-col items-center justify-center rounded-2xl px-4 py-10 text-center">
              <Moon className="h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
                No entries logged yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--text-secondary)]">
                Log steps, water, sleep, or a workout on the Log tab to start the weekly battle.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--border-glass)]">
              {activityFeed.map((item) => {
                const isA = item.personId === 'a';
                return (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          background: isA ? 'var(--accent-a-fill)' : 'var(--accent-b-fill)',
                        }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          {item.summary}
                        </p>
                        {item.detail && (
                          <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                            {item.detail}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <span className="block text-xs font-medium text-[var(--text-muted)]">
                        {formatRelativeTime(item.timestamp)}
                      </span>
                      <span className="block text-[11px] text-[var(--text-muted)]">
                        {formatShortDate(item.logDate)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </motion.section>
      </div>
    </div>
  );
}
