'use client';

import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { useToast } from '../ToastProvider';
import {
  CHALLENGE_DURATIONS,
  CHALLENGE_EXERCISE_PRESETS,
  CHALLENGE_MAX_EXERCISES,
  CHALLENGE_MAX_NAME_LENGTH,
  CHALLENGE_MAX_SETS_PER_EXERCISE,
  CHALLENGE_MAX_STAKE_LENGTH,
  challengeTargetStep,
  clampChallengeTarget,
  totalChallengeSets,
} from '@/lib/challenges';
import { CHALLENGE_WIN_POINTS } from '@/lib/scoring-config';
import type { ChallengeDurationHours, ChallengeUnit } from '@/lib/types';

export interface BuilderExercise {
  name: string;
  unit: ChallengeUnit;
  sets: number;
  target: number;
}

interface ChallengeBuilderSheetProps {
  open: boolean;
  onClose: () => void;
  onSent?: (challengeId: string | null) => void;
  /** Prefill for rematches. */
  initialExercises?: BuilderExercise[];
  initialDurationHours?: ChallengeDurationHours;
  initialStake?: string | null;
}

export function ChallengeBuilderSheet(props: ChallengeBuilderSheetProps) {
  return (
    <Sheet open={props.open} onClose={props.onClose} title="New challenge" maxHeight="92dvh">
      <BuilderForm
        onClose={props.onClose}
        onSent={props.onSent}
        initialExercises={props.initialExercises}
        initialDurationHours={props.initialDurationHours}
        initialStake={props.initialStake}
      />
    </Sheet>
  );
}

const DURATION_OPTIONS = CHALLENGE_DURATIONS.map((d) => ({
  value: String(d.hours) as `${ChallengeDurationHours}`,
  label: d.label,
}));

function defaultTarget(unit: ChallengeUnit): number {
  return unit === 'seconds' ? 30 : 10;
}

function BuilderForm({
  onClose,
  onSent,
  initialExercises,
  initialDurationHours = 24,
  initialStake = null,
}: {
  onClose: () => void;
  onSent?: (challengeId: string | null) => void;
  initialExercises?: BuilderExercise[];
  initialDurationHours?: ChallengeDurationHours;
  initialStake?: string | null;
}) {
  const { pushToast } = useToast();
  const [exercises, setExercises] = useState<BuilderExercise[]>(() =>
    initialExercises && initialExercises.length > 0
      ? initialExercises.map((e) => ({ ...e }))
      : [
          { name: 'Push-ups', unit: 'reps', sets: 3, target: 15 },
          { name: 'Squats', unit: 'reps', sets: 3, target: 20 },
        ]
  );
  const [duration, setDuration] = useState<StringKey>(String(initialDurationHours) as StringKey);
  const [stake, setStake] = useState(initialStake ?? '');
  const [showPicker, setShowPicker] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customUnit, setCustomUnit] = useState<ChallengeUnit>('reps');
  const [sending, setSending] = useState(false);

  type StringKey = '6' | '12' | '24' | '48' | '72' | '168';

  const summary = useMemo(() => {
    if (exercises.length === 0) return '';
    const sets = totalChallengeSets(exercises);
    const hours = Number(duration);
    const durLabel = CHALLENGE_DURATIONS.find((d) => d.hours === hours)?.label ?? `${hours} hours`;
    return `${exercises.length} exercise${exercises.length === 1 ? '' : 's'}, ${sets} sets, ${durLabel}`;
  }, [exercises, duration]);

  const validationError = useMemo(() => {
    if (exercises.length === 0) return 'Add at least one exercise.';
    for (const ex of exercises) {
      if (!ex.name.trim()) return 'Every exercise needs a name.';
      const max = ex.unit === 'seconds' ? 600 : 200;
      const min = ex.unit === 'seconds' ? 5 : 1;
      if (ex.target < min || ex.target > max) {
        return ex.unit === 'seconds'
          ? 'Timed targets must be 5–600 seconds.'
          : 'Rep targets must be 1–200.';
      }
    }
    return null;
  }, [exercises]);

  const addPreset = (preset: { name: string; unit: ChallengeUnit }) => {
    if (exercises.length >= CHALLENGE_MAX_EXERCISES) return;
    setExercises((prev) => [
      ...prev,
      { name: preset.name, unit: preset.unit, sets: 3, target: defaultTarget(preset.unit) },
    ]);
    setShowPicker(false);
  };

  const addCustom = () => {
    const name = customName.trim().slice(0, CHALLENGE_MAX_NAME_LENGTH);
    if (!name || exercises.length >= CHALLENGE_MAX_EXERCISES) return;
    setExercises((prev) => [
      ...prev,
      { name, unit: customUnit, sets: 3, target: defaultTarget(customUnit) },
    ]);
    setCustomName('');
    setShowPicker(false);
  };

  const update = (i: number, patch: Partial<BuilderExercise>) => {
    setExercises((prev) => prev.map((e, idx) => (idx === i ? { ...e, ...patch } : e)));
  };

  const send = async () => {
    if (validationError || sending) return;
    setSending(true);
    try {
      const res = await fetch('/api/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          exercises: exercises.map((e) => ({
            name: e.name.trim(),
            unit: e.unit,
            sets: e.sets,
            target: e.target,
          })),
          durationHours: Number(duration),
          stake: stake.trim() ? stake.trim() : null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
        challengeId?: string;
      };
      if (!res.ok) {
        pushToast({ variant: 'error', title: data.error?.message ?? 'Could not send challenge.' });
        return;
      }
      pushToast({ variant: 'success', title: 'Challenge sent.' });
      onSent?.(data.challengeId ?? null);
      onClose();
    } catch {
      pushToast({ variant: 'error', title: 'Network error. Try again.' });
    } finally {
      setSending(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    background: 'var(--bg-fill)',
    color: 'var(--text-primary)',
    border: '0.5px solid var(--separator)',
  };

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:gap-6">
        {/* Exercise rows */}
        <div className="flex flex-col gap-2.5">
          {exercises.map((ex, i) => (
            <motion.div
              key={`${ex.name}-${i}`}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              className="rounded-[16px] p-3.5"
              style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)' }}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="truncate text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {ex.name}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => update(i, { unit: ex.unit === 'reps' ? 'seconds' : 'reps' })}
                    className="rounded-full px-2.5 py-1 text-[12px] font-medium"
                    style={{ background: 'var(--bg-fill)', color: 'var(--accent-ui)' }}
                    aria-label={`Switch ${ex.name} to ${ex.unit === 'reps' ? 'seconds' : 'reps'}`}
                  >
                    {ex.unit === 'reps' ? 'reps' : 'sec'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExercises((prev) => prev.filter((_, idx) => idx !== i))}
                    aria-label={`Remove ${ex.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full transition active:scale-90"
                    style={{ color: 'var(--destructive)' }}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <ExerciseStepper
                  label="Sets"
                  value={ex.sets}
                  onChange={(v) => update(i, { sets: v })}
                  min={1}
                  max={CHALLENGE_MAX_SETS_PER_EXERCISE}
                />
                <ExerciseStepper
                  label={ex.unit === 'reps' ? 'Reps per set' : 'Seconds per set'}
                  value={ex.target}
                  onChange={(v) => update(i, { target: clampChallengeTarget(ex.unit, v) })}
                  min={ex.unit === 'seconds' ? 5 : 1}
                  max={ex.unit === 'seconds' ? 600 : 200}
                  step={challengeTargetStep(ex.unit)}
                />
              </div>
              <p className="mt-2 text-[12px] font-medium tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                {ex.sets} {ex.sets === 1 ? 'set' : 'sets'} ×{' '}
                {ex.unit === 'seconds' ? `${ex.target}s` : `${ex.target} reps`}
              </p>
            </motion.div>
          ))}
        </div>

        {/* Add exercise */}
        {exercises.length < CHALLENGE_MAX_EXERCISES && (
          <div>
            {!showPicker ? (
              <Button variant="tonal" onClick={() => setShowPicker(true)}>
                Add exercise
              </Button>
            ) : (
              <div className="rounded-[16px] p-3" style={{ background: 'var(--bg-fill)' }}>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {CHALLENGE_EXERCISE_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => addPreset(p)}
                      className="min-h-[34px] rounded-full px-3 text-[13px] font-medium transition active:scale-95"
                      style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value.slice(0, CHALLENGE_MAX_NAME_LENGTH))}
                    placeholder="Custom exercise"
                    className="min-h-[44px] flex-1 rounded-[12px] px-3 text-[15px] outline-none"
                    style={inputStyle}
                    aria-label="Custom exercise name"
                  />
                  <select
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value as ChallengeUnit)}
                    className="min-h-[44px] rounded-[12px] px-2 text-[15px] outline-none"
                    style={inputStyle}
                    aria-label="Custom exercise unit"
                  >
                    <option value="reps">reps</option>
                    <option value="seconds">sec</option>
                  </select>
                  <button
                    type="button"
                    onClick={addCustom}
                    disabled={!customName.trim()}
                    className="min-h-[44px] rounded-[12px] px-4 text-[15px] font-semibold transition active:scale-95 disabled:opacity-40"
                    style={{ background: 'var(--accent-ui)', color: 'var(--accent-ui-contrast)' }}
                  >
                    Add
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Settings column on desktop, continues below on mobile */}
        <div className="flex flex-col gap-4">
        {/* Time limit */}
        <div>
          <p className="mb-2 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Time limit
          </p>
          <SegmentedControl
            ariaLabel="Time limit"
            options={DURATION_OPTIONS}
            value={duration}
            onChange={(v) => setDuration(v as StringKey)}
          />
        </div>

        {/* Stake */}
        <div>
          <p className="mb-1.5 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Stake (optional)
          </p>
          <input
            value={stake}
            onChange={(e) => setStake(e.target.value.slice(0, CHALLENGE_MAX_STAKE_LENGTH))}
            placeholder="e.g. Loser buys lunch"
            maxLength={CHALLENGE_MAX_STAKE_LENGTH}
            className="min-h-[48px] w-full rounded-[12px] px-3.5 text-[17px] outline-none"
            style={inputStyle}
            aria-label="Stake"
          />
        </div>

        {summary && (
          <p className="text-[13px]" style={{ color: 'var(--text-tertiary)' }}>
            {summary}
            {stake.trim() ? ` · ${stake.trim()}` : ''}
          </p>
        )}
        <p className="text-[13px]" style={{ color: 'var(--text-tertiary)' }}>
          Winner earns +{CHALLENGE_WIN_POINTS} points this week.
        </p>
        {validationError && exercises.length > 0 && (
          <p className="text-[13px]" style={{ color: 'var(--destructive)' }} role="alert">
            {validationError}
          </p>
        )}

        <Button variant="primary" size="lg" onClick={send} disabled={!!validationError || sending}>
          {sending ? 'Sending…' : 'Send challenge'}
        </Button>
        </div>
    </div>
  );
}

function ExerciseStepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const btn =
    'flex h-11 w-11 items-center justify-center rounded-full transition active:scale-90 disabled:opacity-30';
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
        {label}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={value <= min}
          onClick={() => onChange(clamp(value - step))}
          className={btn}
          style={{ background: 'var(--bg-fill)', color: 'var(--text-primary)' }}
        >
          <Minus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
        <span className="tabular-nums w-10 text-center text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          {value}
        </span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          disabled={value >= max}
          onClick={() => onChange(clamp(value + step))}
          className={btn}
          style={{ background: 'var(--bg-fill)', color: 'var(--text-primary)' }}
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
