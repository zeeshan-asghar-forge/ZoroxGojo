'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Check, RotateCcw, Swords, Undo2 } from 'lucide-react';
import { useChallengesData } from '@/hooks/useChallengesData';
import { useSession } from './SessionContext';
import { Button } from './ui/Button';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { PlayerAvatar } from './ui/PlayerAvatar';
import { PinSheet } from './PinSheet';
import { ChallengeBuilderSheet, type BuilderExercise } from './sheets/ChallengeBuilderSheet';
import { useToast } from './ToastProvider';
import {
  allowedChallengeActions,
  latestProgressFor,
  personSetCount,
  totalChallengeSets,
} from '@/lib/challenges';
import { durationLabel } from '@/lib/challenges';
import { playerTextColor } from '@/lib/player-colors';
import type { ChallengesDataset } from '@/lib/challenges-data';
import type { FitnessDataset } from '@/lib/data';
import type { ChallengeExercise, PersonId } from '@/lib/types';

function formatDuration(ms: number): string {
  if (ms < 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function CountdownRing({
  targetIso,
  totalMs,
  label,
}: {
  targetIso: string;
  totalMs: number;
  label: string;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const remaining = new Date(targetIso).getTime() - now;
  const frac = Math.max(0, Math.min(1, remaining / totalMs));
  const R = 26;
  const C = 2 * Math.PI * R;
  const urgent = remaining <= 0 || remaining < 3600_000;
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-16 w-16 shrink-0" role="img" aria-label={`${label}: ${formatDuration(remaining)}`}>
        <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
          <circle cx="32" cy="32" r={R} fill="none" stroke="var(--bg-fill-strong)" strokeWidth="6" />
          <motion.circle
            cx="32"
            cy="32"
            r={R}
            fill="none"
            stroke={urgent ? 'var(--destructive)' : 'var(--accent-ui)'}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={C}
            initial={false}
            animate={{ strokeDashoffset: C * (1 - frac) }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className="text-[13px] font-bold tabular-nums"
            style={{ color: urgent ? 'var(--destructive)' : 'var(--text-primary)' }}
          >
            {formatDuration(remaining)}
          </span>
        </div>
      </div>
      <div>
        <p className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          {formatDuration(remaining)}
        </p>
        <p className="text-[12px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
          {label}
        </p>
      </div>
    </div>
  );
}

function SetDots({
  exercise,
  personId,
  progress,
  interactive,
  onComplete,
  onUndo,
  busy,
}: {
  exercise: ChallengeExercise;
  personId: PersonId;
  progress: ChallengesDataset['progress'];
  interactive: boolean;
  onComplete?: (setNumber: number) => void;
  onUndo?: () => void;
  busy?: boolean;
}) {
  const done = new Set(
    progress
      .filter((p) => p.person_id === personId && p.exercise_id === exercise.id)
      .map((p) => p.set_number)
  );
  const canAct = interactive && !busy;
  const latest = latestProgressFor(progress, personId);
  const canUndo = interactive && latest !== null && !busy;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {Array.from({ length: exercise.sets }, (_, i) => i + 1).map((n) => {
        const isDone = done.has(n);
        if (!interactive) {
          return (
            <span
              key={n}
              role="img"
              className="h-3.5 w-3.5 rounded-full"
              style={{
                background: isDone ? 'var(--accent-ui)' : 'var(--bg-fill-strong)',
              }}
              aria-label={isDone ? `Set ${n} done` : `Set ${n} not done`}
            />
          );
        }
        return (
          <motion.button
            key={n}
            type="button"
            whileTap={isDone ? undefined : { scale: 0.85 }}
            disabled={isDone || !canAct}
            onClick={() => onComplete?.(n)}
            aria-label={isDone ? `Set ${n} done` : `Complete set ${n}`}
            className="flex h-11 w-11 items-center justify-center rounded-full transition disabled:cursor-default"
            style={{
              background: isDone ? 'var(--accent-ui)' : 'var(--bg-fill)',
              color: isDone ? 'var(--accent-ui-contrast)' : 'var(--text-secondary)',
            }}
          >
            {isDone ? (
              <Check className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <span className="text-[13px] font-semibold tabular-nums">{n}</span>
            )}
          </motion.button>
        );
      })}
      {interactive && (
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label="Undo last set"
          className="ml-1 flex h-9 w-9 items-center justify-center rounded-full transition active:scale-90 disabled:opacity-30"
          style={{ background: 'var(--bg-fill)', color: 'var(--text-secondary)' }}
        >
          <Undo2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function ChallengeDetailClient({
  challengeId,
  initialChallenges,
  dataset,
  initialSessionPersonId,
}: {
  challengeId: string;
  initialChallenges: ChallengesDataset | null;
  dataset: FitnessDataset;
  initialSessionPersonId: PersonId | null;
}) {
  const router = useRouter();
  const { pushToast } = useToast();
  const { personId } = useSession();
  const me = personId ?? initialSessionPersonId;
  const reducedMotion = useReducedMotion();
  const { dataset: challenges, refetch } = useChallengesData(initialChallenges);

  const [busy, setBusy] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const challenge = challenges?.challenges.find((c) => c.id === challengeId) ?? null;
  const profiles = dataset.profiles;

  const exercises = useMemo(
    () =>
      (challenges?.exercises ?? [])
        .filter((e) => e.challenge_id === challengeId)
        .sort((a, b) => a.position - b.position),
    [challenges, challengeId]
  );

  const progress = challenges?.progress ?? [];
  const totalSets = totalChallengeSets(exercises);

  const doneCount = (pid: PersonId) => personSetCount(progress, pid);

  const lastCompletion = (pid: PersonId) =>
    progress
      .filter((p) => p.person_id === pid)
      .map((p) => p.completed_at)
      .sort()
      .pop() ?? null;

  const actions = challenge && me
    ? allowedChallengeActions(challenge, me, new Date())
    : [];

  const requireAuth = (fn: () => void) => {
    if (!me) {
      setPinOpen(true);
      return;
    }
    fn();
  };

  const callApi = async (path: string, method: string, body?: unknown) => {
    setBusy(true);
    try {
      const res = await fetch(path, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        pushToast({ variant: 'error', title: data.error?.message ?? 'Action failed.' });
        return false;
      }
      refetch();
      router.refresh();
      return true;
    } finally {
      setBusy(false);
    }
  };

  const completeSet = (exerciseId: string, setNumber: number) => {
    requireAuth(() => {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(10);
      }
      void callApi(`/api/challenges/${challengeId}/sets`, 'POST', {
        exerciseId,
        setNumber,
      });
    });
  };

  const undoSet = () => {
    requireAuth(() => void callApi(`/api/challenges/${challengeId}/sets`, 'DELETE'));
  };

  const respond = (action: 'accept' | 'reject') => {
    requireAuth(() =>
      void callApi(`/api/challenges/${challengeId}/respond`, 'POST', { action })
    );
  };

  const cancel = () => {
    requireAuth(() =>
      void callApi(`/api/challenges/${challengeId}/cancel`, 'POST').then((ok) => {
        if (ok) setDeleteOpen(false);
      })
    );
  };

  if (!challenges || !challenge) {
    return (
      <div className="flex flex-col gap-3 py-10">
        <div className="h-8 w-40 animate-pulse rounded-lg" style={{ background: 'var(--bg-fill)' }} />
        <div className="h-40 animate-pulse rounded-[20px]" style={{ background: 'var(--bg-fill)' }} />
        <div className="h-40 animate-pulse rounded-[20px]" style={{ background: 'var(--bg-fill)' }} />
      </div>
    );
  }

  const isFinished =
    challenge.status === 'completed' || challenge.status === 'expired' ||
    challenge.status === 'rejected' || challenge.status === 'cancelled';
  const winner = challenge.winner_id;
  const isDraw = challenge.result === 'draw' || challenge.status === 'expired';

  const startMs = challenge.started_at ? new Date(challenge.started_at).getTime() : null;
  const endMs = challenge.completed_at ? new Date(challenge.completed_at).getTime() : null;
  const totalTime = startMs !== null && endMs !== null ? endMs - startMs : null;

  const rematchExercises: BuilderExercise[] = exercises.map((e) => ({
    name: e.name,
    unit: e.unit,
    sets: e.sets,
    target: e.target,
  }));

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/challenges"
        className="flex min-h-[36px] w-fit items-center gap-1 text-[15px] font-medium"
        style={{ color: 'var(--accent-ui)' }}
      >
        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        Challenges
      </Link>

      {/* Header */}
      <section
        className="rounded-[20px] p-4"
        style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)' }}
      >
        <div className="flex items-center justify-between">
          {(['a', 'b'] as const).map((pid) => {
            const p = profiles[pid];
            const isWinner = winner === pid && !isDraw;
            return (
              <div key={pid} className="flex flex-col items-center gap-1.5">
                <motion.div
                  animate={
                    isWinner && !reducedMotion
                      ? { scale: [1, 1.12, 1] }
                      : { scale: 1 }
                  }
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                >
                  <PlayerAvatar personId={pid} profile={p} size={44} />
                </motion.div>
                <span className="max-w-[90px] truncate text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {p.display_name}
                </span>
                {isWinner && (
                  <span className="text-[11px] font-bold" style={{ color: 'var(--success-text)' }}>
                    Winner
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-center text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          {challenge.title}
        </p>
        <p className="mt-0.5 text-center text-[13px]" style={{ color: 'var(--text-secondary)' }}>
          {durationLabel(challenge.duration_hours)} limit
          {challenge.stake ? ` · ${challenge.stake}` : ''}
        </p>

        {/* Countdown / status */}
        {challenge.status === 'pending' && (
          <div className="mt-3">
            <CountdownRing
              targetIso={challenge.pending_expires_at}
              totalMs={24 * 3600_000}
              label="to respond"
            />
          </div>
        )}
        {challenge.status === 'active' && challenge.deadline_at && challenge.started_at && (
          <div className="mt-3">
            <CountdownRing
              targetIso={challenge.deadline_at}
              totalMs={new Date(challenge.deadline_at).getTime() - new Date(challenge.started_at).getTime()}
              label="left on the clock"
            />
          </div>
        )}

        {/* Pending actions */}
        {challenge.status === 'pending' && me === challenge.opponent_id && (
          <div className="mt-3 hidden grid-cols-2 gap-2 md:grid">
            <Button variant="tonal" onClick={() => respond('reject')} disabled={busy}>
              Decline
            </Button>
            <Button variant="primary" onClick={() => respond('accept')} disabled={busy}>
              Accept
            </Button>
          </div>
        )}
        {challenge.status === 'pending' && me === challenge.challenger_id && (
          <div className="mt-3 hidden md:block">
            <Button variant="destructive" onClick={() => setDeleteOpen(true)} disabled={busy}>
              Delete challenge
            </Button>
          </div>
        )}
      </section>

      {/* Exercises */}
      {!isFinished && (
        <section className="flex flex-col gap-2.5">
          {exercises.map((ex) => (
            <div
              key={ex.id}
              className="rounded-[16px] p-3.5"
              style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)' }}
            >
              <div className="mb-2 flex items-baseline justify-between">
                <p className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {ex.name}
                </p>
                <p className="text-[12px] font-medium tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                  {ex.sets} × {ex.unit === 'seconds' ? `${ex.target}s` : ex.target}
                </p>
              </div>
              {challenge.status === 'active' && (
                <div className="grid grid-cols-[1fr_auto] items-center gap-3">
                  {/* Challenger column */}
                  <div className="flex items-center gap-2">
                    <span className="w-14 truncate text-[12px] font-medium" style={{ color: playerTextColor(challenge.challenger_id) }}>
                      {profiles[challenge.challenger_id].display_name}
                    </span>
                    <SetDots
                      exercise={ex}
                      personId={challenge.challenger_id}
                      progress={progress}
                      interactive={false}
                    />
                  </div>
                  {/* Opponent column */}
                  <div className="flex items-center gap-2">
                    <span className="w-14 truncate text-right text-[12px] font-medium" style={{ color: playerTextColor(challenge.opponent_id) }}>
                      {profiles[challenge.opponent_id].display_name}
                    </span>
                    <SetDots
                      exercise={ex}
                      personId={challenge.opponent_id}
                      progress={progress}
                      interactive={false}
                    />
                  </div>
                </div>
              )}
              {challenge.status === 'active' && me && (
                <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--separator)' }}>
                  <p className="mb-1.5 text-[12px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
                    Your sets
                  </p>
                  <SetDots
                    exercise={ex}
                    personId={me}
                    progress={progress}
                    interactive={actions.includes('complete_set')}
                    busy={busy}
                    onComplete={(n) => completeSet(ex.id, n)}
                    onUndo={undoSet}
                  />
                </div>
              )}
              {challenge.status === 'pending' && (
                <div className="flex gap-1.5 pt-1">
                  {Array.from({ length: ex.sets }, (_, i) => (
                    <span key={i} className="h-2 w-2 rounded-full" style={{ background: 'var(--bg-fill-strong)' }} />
                  ))}
                </div>
              )}
            </div>
          ))}
          {challenge.status === 'active' && me && actions.includes('undo_set') && (
            <p className="text-center text-[12px]" style={{ color: 'var(--text-tertiary)' }}>
              Tap a set to complete it · undo removes your latest set
            </p>
          )}
        </section>
      )}

      {/* Result screen */}
      {isFinished && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-[20px] p-5 text-center"
          style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)' }}
        >
          {challenge.status === 'pending' ? null : isDraw ? (
            <>
              <Swords className="mx-auto h-8 w-8" style={{ color: 'var(--text-tertiary)' }} strokeWidth={1.5} aria-hidden="true" />
              <p className="mt-2 text-[22px] font-bold" style={{ color: 'var(--text-primary)' }}>
                {challenge.status === 'expired' ? 'Time ran out' : 'No winner'}
              </p>
              <p className="mt-1 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                The challenge ended in a draw.
              </p>
            </>
          ) : (
            <>
              <motion.div
                initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-full"
                style={{
                  background: `color-mix(in srgb, ${winner ? profiles[winner].color : '#fff'} 20%, transparent)`,
                }}
              >
                <PlayerAvatar personId={winner ?? 'a'} profile={winner ? profiles[winner] : undefined} size={52} />
              </motion.div>
              <p className="mt-3 text-[22px] font-bold" style={{ color: 'var(--text-primary)' }}>
                {winner ? `${profiles[winner].display_name} wins` : 'Finished'}
              </p>
              <p className="mt-1 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
                {totalTime !== null ? `Total time ${formatDuration(totalTime)}` : ''}
                {challenge.stake ? ` · ${challenge.stake}` : ''}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-left">
                {(['a', 'b'] as const).map((pid) => {
                  const finish = lastCompletion(pid);
                  return (
                    <div
                      key={pid}
                      className="rounded-[12px] px-3 py-2"
                      style={{ background: 'var(--bg-fill)' }}
                    >
                      <p className="truncate text-[12px] font-semibold" style={{ color: playerTextColor(pid) }}>
                        {profiles[pid].display_name}
                      </p>
                      <p className="tabular-nums text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {doneCount(pid)}/{totalSets} sets
                        {finish && startMs ? ` · ${formatDuration(new Date(finish).getTime() - startMs)}` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {(challenge.status === 'completed' || challenge.status === 'expired') && (
            <div className="mt-4">
              <Button
                variant="tonal"
                onClick={() => setBuilderOpen(true)}
                disabled={!me}
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Rematch
              </Button>
            </div>
          )}
          {challenge.status === 'rejected' && (
            <p className="mt-3 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
              {profiles[challenge.opponent_id].display_name} declined this challenge.
            </p>
          )}
          {challenge.status === 'cancelled' && (
            <p className="mt-3 text-[14px]" style={{ color: 'var(--text-secondary)' }}>
              {profiles[challenge.challenger_id].display_name} cancelled this challenge.
            </p>
          )}
        </motion.section>
      )}

      {/* Sticky mobile action bar */}
      {((challenge.status === 'pending' && me) || (challenge.status === 'active' && me)) && (
        <div
          className="fixed inset-x-0 z-30 px-4 md:hidden"
          style={{
            bottom: 'calc(49px + env(safe-area-inset-bottom, 0px))',
            paddingBottom: 'calc(8px + env(safe-area-inset-bottom, 0px))',
          }}
        >
          <div
            className="flex items-center gap-2 rounded-[20px] px-3 py-2.5"
            style={{
              background: 'var(--bg-card)',
              border: '0.5px solid var(--separator)',
              boxShadow: 'var(--shadow-raised, 0 8px 30px rgba(0,0,0,0.18))',
            }}
          >
            {challenge.status === 'pending' && me === challenge.opponent_id && (
              <>
                <Button variant="tonal" onClick={() => respond('reject')} disabled={busy} className="!w-auto flex-1 px-4">
                  Decline
                </Button>
                <Button variant="primary" onClick={() => respond('accept')} disabled={busy} className="!w-auto flex-1 px-4">
                  Accept
                </Button>
              </>
            )}
            {challenge.status === 'pending' && me === challenge.challenger_id && (
              <Button variant="destructive" onClick={() => setDeleteOpen(true)} disabled={busy} className="flex-1">
                Delete challenge
              </Button>
            )}
            {challenge.status === 'active' && me && (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {doneCount(me)}/{totalSets} sets done
                  </p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--bg-fill-strong)' }}>
                    <motion.div
                      className="h-full rounded-full"
                      style={{ background: profiles[me].color }}
                      initial={false}
                      animate={{ width: `${totalSets ? (doneCount(me) / totalSets) * 100 : 0}%` }}
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={undoSet}
                  disabled={busy || !actions.includes('undo_set') || latestProgressFor(progress, me) === null}
                  aria-label="Undo last set"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-90 disabled:opacity-30"
                  style={{ background: 'var(--bg-fill)', color: 'var(--text-secondary)' }}
                >
                  <Undo2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {/* Spacer so content clears the sticky bar */}
      {((challenge.status === 'pending' && me) || (challenge.status === 'active' && me)) && (
        <div className="h-20 md:hidden" aria-hidden="true" />
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete challenge?"
        message="This withdraws your pending challenge. This cannot be undone."
        confirmLabel="Delete"
        destructive
        busy={busy}
        onConfirm={cancel}
        onCancel={() => setDeleteOpen(false)}
      />
      <PinSheet
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        profiles={[profiles.a, profiles.b]}
      />
      <ChallengeBuilderSheet
        open={builderOpen}
        onClose={() => setBuilderOpen(false)}
        initialExercises={rematchExercises}
        initialDurationHours={challenge.duration_hours}
        initialStake={challenge.stake}
        onSent={() => {
          refetch();
          router.push('/challenges');
        }}
      />
    </div>
  );
}
