'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Crown, Flame, Medal, Sparkles, Trophy } from 'lucide-react';
import type { FitnessDataset } from '@/lib/data';
import { formatWeekRange } from '@/lib/dates';
import type { WeeklyStanding } from '@/lib/types';
import { useLiveDataset } from '@/hooks/useLiveDataset';
import { useChallengesData } from '@/hooks/useChallengesData';
import type { ChallengesDataset } from '@/lib/challenges-data';
import { playerTextColor } from '@/lib/player-colors';

function WeekCard({
  week,
  nameA,
  nameB,
  featured = false,
}: {
  week: WeeklyStanding;
  nameA: string;
  nameB: string;
  featured?: boolean;
}) {
  const sA = week.scores.a;
  const sB = week.scores.b;
  const isTieOnPoints = sA.total === sB.total;
  const noActivity = sA.loggedDays === 0 && sB.loggedDays === 0;

  let winnerLabel = 'Draw';
  if (noActivity && week.isFinal) {
    winnerLabel = 'No logs';
  } else if (week.winner === 'a') {
    winnerLabel = week.isFinal ? `${nameA} won` : `${nameA} leads`;
  } else if (week.winner === 'b') {
    winnerLabel = week.isFinal ? `${nameB} won` : `${nameB} leads`;
  } else {
    winnerLabel = 'Draw';
  }

  return (
    <article
      className={`glass-card rounded-[20px] p-5 ${
        featured ? 'ring-1 ring-[var(--accent-a-border)]' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {week.isFinal ? (
            <span className="glass-subtle rounded-full px-3 py-1 text-xs font-semibold text-[var(--text-secondary)]">
              Final
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold"
              style={{
                background: 'var(--accent-a-soft)',
                borderColor: 'var(--accent-a-border)',
                color: 'var(--accent-a-text)',
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
              In progress · {week.daysLeft === 1 ? 'Final day' : `${week.daysLeft}d left`}
            </span>
          )}
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            {formatWeekRange(week.weekStart)}
          </h3>
        </div>

        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold"
          style={
            week.winner === 'a'
              ? {
                  background: 'var(--accent-a-soft)',
                  borderColor: 'var(--accent-a-border)',
                  color: 'var(--player-a-ink)',
                }
              : week.winner === 'b'
                ? {
                    background: 'var(--accent-b-soft)',
                    borderColor: 'var(--accent-b-border)',
                    color: 'var(--player-b-ink)',
                  }
                : {
                    background: 'var(--bg-subtle)',
                    borderColor: 'var(--border-glass)',
                    color: 'var(--text-secondary)',
                  }
          }
        >
          {week.winner !== 'draw' && !noActivity && (
            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {winnerLabel}
            {week.pointGap > 0 ? ` (+${week.pointGap})` : ''}
          </span>
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="glass-subtle flex items-center justify-between rounded-2xl px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[var(--text-primary)]">{nameA}</p>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {sA.loggedDays}/7 days
              {sA.consistencyBonus > 0 ? ' · +5 bonus' : ''}
              {sA.challengeBonus > 0 ? ` · +${sA.challengeBonus} challenges` : ''}
            </p>
          </div>
          <p
            className="tabular-nums text-2xl font-black"
            style={{ color: 'var(--accent-a-text)' }}
          >
            {sA.total}
          </p>
        </div>

        <div className="glass-subtle flex items-center justify-between rounded-2xl px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[var(--text-primary)]">{nameB}</p>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {sB.loggedDays}/7 days
              {sB.consistencyBonus > 0 ? ' · +5 bonus' : ''}
              {sB.challengeBonus > 0 ? ` · +${sB.challengeBonus} challenges` : ''}
            </p>
          </div>
          <p
            className="tabular-nums text-2xl font-black"
            style={{ color: 'var(--accent-b-text)' }}
          >
            {sB.total}
          </p>
        </div>
      </div>

      {isTieOnPoints && week.winner !== 'draw' && (
        <p className="mt-2.5 text-xs text-[var(--text-secondary)]">
          Tiebreaker applied: equal points ({sA.total}), decided by more logged days (
          {Math.max(sA.loggedDays, sB.loggedDays)} vs{' '}
          {Math.min(sA.loggedDays, sB.loggedDays)}).
        </p>
      )}
    </article>
  );
}

export function WeeksClient({
  initialData,
  initialChallenges = null,
}: {
  initialData: FitnessDataset;
  initialChallenges?: ChallengesDataset | null;
}) {
  const { dataset } = useLiveDataset(initialData);
  const { dataset: challenges } = useChallengesData(initialChallenges);
  const { profiles, currentWeek, allWeeks, trophies, snapshots } = dataset;
  const finishedWeeks = allWeeks.filter((w) => w.isFinal);
  const h2h = challenges?.headToHead;
  const streaks = challenges?.streaks;

  return (
    <div className="space-y-5">
      <section className="glass-card rounded-[20px] p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-2xl"
            style={{ background: 'var(--accent-a-soft)', color: 'var(--accent-a-text)' }}
          >
            <Trophy className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              Weekly Championships
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Weeks run Monday 00:00 to Sunday 23:59 (Asia/Karachi) and lock after Sunday.
            </p>
          </div>
        </div>

        {/* Trophy Cabinet + Best Week Ever */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-subtle rounded-2xl p-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ background: 'var(--accent-a-fill)' }}
                />
                <span className="text-base font-bold text-[var(--text-primary)]">
                  {profiles.a.display_name}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Medal
                  className="h-4 w-4"
                  style={{ color: 'var(--accent-a-text)' }}
                  aria-hidden="true"
                />
                <span
                  className="tabular-nums text-2xl font-black"
                  style={{ color: 'var(--accent-a-text)' }}
                >
                  {trophies.a}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  win{trophies.a === 1 ? '' : 's'}
                </span>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[var(--border-glass)] pt-2.5 text-xs">
              <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Best Week Ever
              </span>
              <span className="tabular-nums font-bold text-[var(--text-primary)]">
                {snapshots.a.personalBests.bestWeek
                  ? `${snapshots.a.personalBests.bestWeek.total} pts (${formatWeekRange(snapshots.a.personalBests.bestWeek.weekStart)})`
                  : '—'}
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="glass-subtle rounded-2xl p-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ background: 'var(--accent-b-fill)' }}
                />
                <span className="text-base font-bold text-[var(--text-primary)]">
                  {profiles.b.display_name}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Medal
                  className="h-4 w-4"
                  style={{ color: 'var(--accent-b-text)' }}
                  aria-hidden="true"
                />
                <span
                  className="tabular-nums text-2xl font-black"
                  style={{ color: 'var(--accent-b-text)' }}
                >
                  {trophies.b}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  win{trophies.b === 1 ? '' : 's'}
                </span>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-[var(--border-glass)] pt-2.5 text-xs">
              <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Best Week Ever
              </span>
              <span className="tabular-nums font-bold text-[var(--text-primary)]">
                {snapshots.b.personalBests.bestWeek
                  ? `${snapshots.b.personalBests.bestWeek.total} pts (${formatWeekRange(snapshots.b.personalBests.bestWeek.weekStart)})`
                  : '—'}
              </span>
            </div>
          </motion.div>
        </div>

        {trophies.draws > 0 && (
          <p className="mt-3 text-center text-xs text-[var(--text-muted)]">
            Draws recorded: <strong className="tabular-nums">{trophies.draws}</strong>
          </p>
        )}
      </section>

      {/* Head-to-head challenge record */}
      {h2h && (h2h.a.wins + h2h.a.losses + h2h.a.draws > 0) && (
        <section
          className="glass-card rounded-[20px] p-5"
          aria-label="Challenge head to head"
        >
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Challenges
          </h2>
          <div className="mt-3 flex items-center justify-between">
            <div className="flex flex-col items-center gap-1">
              <span className="text-sm font-bold" style={{ color: playerTextColor('a') }}>
                {profiles.a.display_name}
              </span>
              <span className="tabular-nums text-xl font-black" style={{ color: 'var(--text-primary)' }}>
                {h2h.a.wins}
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>wins</span>
            </div>
            <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              <p className="tabular-nums font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {h2h.a.draws} draw{h2h.a.draws === 1 ? '' : 's'}
              </p>
              {streaks && (streaks.a > 0 || streaks.b > 0) && (
                <p className="mt-0.5">
                  {Math.max(streaks.a, streaks.b) > 1
                    ? `${profiles[streaks.a > streaks.b ? 'a' : 'b'].display_name} on a ${Math.max(streaks.a, streaks.b)} win streak`
                    : 'Win streaks'}
                </p>
              )}
            </div>
            <div className="flex flex-col items-center gap-1">
              <span className="text-sm font-bold" style={{ color: playerTextColor('b') }}>
                {profiles.b.display_name}
              </span>
              <span className="tabular-nums text-xl font-black" style={{ color: 'var(--text-primary)' }}>
                {h2h.b.wins}
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>wins</span>
            </div>
          </div>
        </section>
      )}

      {/* Current Week */}
      <section className="space-y-3" aria-label="Current week">
        <div className="flex items-center gap-2 px-1">
          <Flame className="h-4 w-4" style={{ color: 'var(--accent-a-text)' }} aria-hidden="true" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Current Week
          </h2>
        </div>
        <WeekCard
          week={currentWeek}
          nameA={profiles.a.display_name}
          nameB={profiles.b.display_name}
          featured
        />
      </section>

      {/* Finished Weeks */}
      <section className="space-y-3" aria-label="Completed weeks">
        <h2 className="px-1 text-sm font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          Completed Weeks ({finishedWeeks.length})
        </h2>

        {finishedWeeks.length === 0 ? (
          <div className="glass-card rounded-[20px] p-8 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              No completed weeks yet
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Once Sunday 23:59 PKT passes, this week&apos;s final score and winner will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {finishedWeeks.map((week) => (
              <WeekCard
                key={week.weekStart}
                week={week}
                nameA={profiles.a.display_name}
                nameB={profiles.b.display_name}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
