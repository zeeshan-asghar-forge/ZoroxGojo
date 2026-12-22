'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, Trash2 } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { Stepper } from '../ui/Stepper';
import { SegmentedControl } from '../ui/SegmentedControl';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ToastProvider';
import { calculateDailyPoints } from '@/lib/scoring';
import {
  formatShortDate,
  getAllowedEntryDates,
  getKarachiDateString,
} from '@/lib/dates';
import { WORKOUT_PRESETS } from '@/lib/constants';
import type { FitnessDataset } from '@/lib/data';
import type { DailyLog, PersonId, Workout } from '@/lib/types';

interface LogTodaySheetProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
  personId: PersonId;
  dataset: FitnessDataset;
}

/* ---------- shared bits ---------- */

function MoodFace({ value, active, onSelect }: { value: number; active: boolean; onSelect: () => void }) {
  const mouthPath = [
    'M14 30 Q20 24 26 30',
    'M14 29 Q20 25 26 29',
    'M15 28 H25',
    'M14 27 Q20 31 26 27',
    'M14 25 Q20 33 26 25',
  ][value - 1];
  const eyeY = value <= 2 ? 17 : 16;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`Mood ${value} of 5`}
      aria-pressed={active}
      className="flex h-14 w-14 items-center justify-center rounded-[14px] transition active:scale-90"
      style={{
        background: active ? 'var(--bg-fill-strong)' : 'var(--bg-fill)',
        boxShadow: active ? 'inset 0 0 0 2px var(--accent-ui)' : 'none',
        color: 'var(--text-primary)',
      }}
    >
      <svg width="30" height="30" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.85" />
        <circle cx="14" cy={eyeY} r="1.8" fill="currentColor" />
        <circle cx="26" cy={eyeY} r="1.8" fill="currentColor" />
        <path d={mouthPath} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </button>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
      {children}
    </p>
  );
}

/* ---------- draft model ---------- */

interface MetricsDraft {
  steps: number | null;
  water: number | null;
  sleep: number | null;
  weight: string;
  mood: number | null;
}

interface WorkoutRow {
  key: string;
  /** Present for workouts that already exist in the database. */
  existingId?: string;
  type: string;
  customType: string;
  duration: number;
  intensity: number;
  calories: string;
  note: string;
}

interface DayDraft {
  metrics: MetricsDraft;
  rows: WorkoutRow[];
  removedIds: string[];
}

type SaveOp =
  | { kind: 'metrics'; date: string; metrics: MetricsDraft }
  | { kind: 'delete'; id: string }
  | { kind: 'add'; date: string; row: WorkoutRow; notify: boolean };

const INTENSITY_OPTIONS = [
  { value: '1', label: 'Easy' },
  { value: '2', label: 'Light' },
  { value: '3', label: 'Mod' },
  { value: '4', label: 'Hard' },
  { value: '5', label: 'Max' },
] as const;

function metricsFromLog(log: DailyLog | null | undefined): MetricsDraft {
  return {
    steps: log?.steps ?? null,
    water: log?.water_liters ?? null,
    sleep: log?.sleep_hours ?? null,
    weight: log?.weight_kg != null ? String(log.weight_kg) : '',
    mood: log?.mood ?? null,
  };
}

function rowFromWorkout(w: Workout): WorkoutRow {
  const isPreset = (WORKOUT_PRESETS as readonly string[]).includes(w.type);
  return {
    key: `ex-${w.id}`,
    existingId: w.id,
    type: isPreset ? w.type : 'Other',
    customType: isPreset ? '' : w.type,
    duration: w.duration_min,
    intensity: w.intensity,
    calories: w.calories != null ? String(w.calories) : '',
    note: w.note ?? '',
  };
}

function newWorkoutRow(seq: number): WorkoutRow {
  return {
    key: `new-${seq}`,
    type: 'Gym',
    customType: '',
    duration: 30,
    intensity: 3,
    calories: '',
    note: '',
  };
}

function baselineDraft(
  date: string,
  personId: PersonId,
  dataset: FitnessDataset
): DayDraft {
  const log =
    dataset.logs.find((l) => l.person_id === personId && l.log_date === date) ?? null;
  const rows = dataset.workouts
    .filter((w) => w.person_id === personId && w.log_date === date)
    .map(rowFromWorkout);
  return { metrics: metricsFromLog(log), rows, removedIds: [] };
}

function metricsEqual(a: MetricsDraft, b: MetricsDraft): boolean {
  const num = (s: string) => {
    const t = s.trim();
    return t === '' ? null : Number(t);
  };
  return (
    a.steps === b.steps &&
    a.water === b.water &&
    a.sleep === b.sleep &&
    a.mood === b.mood &&
    num(a.weight) === num(b.weight)
  );
}

function draftIsDirty(draft: DayDraft, baseline: DayDraft): boolean {
  return (
    !metricsEqual(draft.metrics, baseline.metrics) ||
    draft.rows.some((r) => !r.existingId) ||
    draft.removedIds.length > 0
  );
}

function workoutTypeOf(row: WorkoutRow): string {
  return row.type === 'Other' ? row.customType.trim() : row.type;
}

function rowToPreviewWorkout(row: WorkoutRow, date: string): Workout | null {
  const type = workoutTypeOf(row);
  if (!type || row.duration < 1) return null;
  return {
    id: row.existingId ?? row.key,
    person_id: 'a',
    log_date: date,
    type,
    duration_min: row.duration,
    intensity: row.intensity,
    calories: row.calories.trim() ? Number(row.calories) : null,
    note: row.note.trim() || null,
    created_at: '',
  };
}

/* ---------- component ---------- */

export function LogTodaySheet({
  open,
  onClose,
  onSaved,
  personId,
  dataset,
}: LogTodaySheetProps) {
  const dirtyRef = useRef(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const handleClose = () => {
    if (dirtyRef.current) setConfirmDiscard(true);
    else onClose();
  };

  return (
    <>
      <Sheet open={open} onClose={handleClose} title="Log today" maxHeight="92dvh">
        {open ? (
          <LogTodayForm
            key={`${personId}-${dataset.todayStr}`}
            onClose={onClose}
            onSaved={onSaved}
            personId={personId}
            dataset={dataset}
            dirtyRef={dirtyRef}
          />
        ) : null}
      </Sheet>
      <ConfirmDialog
        open={confirmDiscard}
        title="Discard changes?"
        message="Your unsaved entries will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={() => {
          setConfirmDiscard(false);
          dirtyRef.current = false;
          onClose();
        }}
        onCancel={() => setConfirmDiscard(false)}
      />
    </>
  );
}

function LogTodayForm({
  onClose,
  onSaved,
  personId,
  dataset,
  dirtyRef,
}: {
  onClose: () => void;
  onSaved?: () => void;
  personId: PersonId;
  dataset: FitnessDataset;
  dirtyRef: React.MutableRefObject<boolean>;
}) {
  const { pushToast } = useToast();
  const todayStr = dataset.todayStr || getKarachiDateString();
  const allowedDates = useMemo(() => getAllowedEntryDates(), []);
  const [date, setDate] = useState(todayStr);

  // Per-date drafts persist while the sheet is open.
  const [drafts, setDrafts] = useState<Record<string, DayDraft>>({});
  const draftSeq = useRef(0);

  const baseline = useMemo(() => baselineDraft(date, personId, dataset), [date, personId, dataset]);
  const draft = drafts[date] ?? baseline;

  const updateDraft = (updater: (d: DayDraft) => DayDraft) => {
    setDrafts((prev) => ({ ...prev, [date]: updater(prev[date] ?? baseline) }));
  };

  const anyDirty = useMemo(() => {
    const keys = new Set([...Object.keys(drafts), date]);
    for (const d of keys) {
      if (draftIsDirty(drafts[d] ?? baselineDraft(d, personId, dataset), baselineDraft(d, personId, dataset))) {
        return true;
      }
    }
    return false;
  }, [drafts, date, personId, dataset]);

  const otherDatesDirty = (exclude: string) => {
    for (const d of Object.keys(drafts)) {
      if (d === exclude) continue;
      const base = baselineDraft(d, personId, dataset);
      if (draftIsDirty(drafts[d], base)) return true;
    }
    return false;
  };

  useEffect(() => {
    dirtyRef.current = anyDirty;
  }, [anyDirty, dirtyRef]);

  // ---- save pipeline ----
  const [pendingOps, setPendingOps] = useState<SaveOp[] | null>(null);
  const [failedOp, setFailedOp] = useState<{ label: string; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Switching dates resets the save state; drafts themselves persist.
  // (Render-phase state adjustment — the documented alternative to effects.)
  const [lastDate, setLastDate] = useState(date);
  if (lastDate !== date) {
    setLastDate(date);
    setPendingOps(null);
    setFailedOp(null);
    setSaved(false);
  }

  const buildOps = (d: DayDraft, dstr: string): SaveOp[] => {
    const ops: SaveOp[] = [];
    const base = baselineDraft(dstr, personId, dataset);
    if (!metricsEqual(d.metrics, base.metrics)) {
      ops.push({ kind: 'metrics', date: dstr, metrics: d.metrics });
    }
    for (const id of d.removedIds) ops.push({ kind: 'delete', id });
    const added = d.rows.filter((r) => !r.existingId);
    added.forEach((row, i) => {
      ops.push({
        kind: 'add',
        date: dstr,
        row,
        notify: i === added.length - 1, // one push for the whole batch
      });
    });
    return ops;
  };

  const execOp = async (op: SaveOp): Promise<{ ok: boolean; message?: string }> => {
    try {
      if (op.kind === 'metrics') {
        const weightNum = op.metrics.weight.trim() ? Number(op.metrics.weight) : null;
        if (weightNum !== null && (Number.isNaN(weightNum) || weightNum < 20 || weightNum > 300)) {
          return { ok: false, message: 'Weight must be between 20 and 300 kg.' };
        }
        const res = await fetch('/api/daily-logs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            logDate: op.date,
            steps: op.metrics.steps,
            water_liters: op.metrics.water,
            sleep_hours: op.metrics.sleep,
            weight_kg: weightNum,
            mood: op.metrics.mood,
          }),
        });
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
          return { ok: false, message: j.error?.message ?? 'Could not save daily stats.' };
        }
        return { ok: true };
      }
      if (op.kind === 'delete') {
        const res = await fetch(`/api/workouts/${op.id}`, { method: 'DELETE' });
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
          return { ok: false, message: j.error?.message ?? 'Could not remove a workout.' };
        }
        return { ok: true };
      }
      // add
      const type = workoutTypeOf(op.row);
      const caloriesNum = op.row.calories.trim() ? Number(op.row.calories) : null;
      if (!type) return { ok: false, message: 'Every workout needs a type.' };
      if (caloriesNum !== null && (Number.isNaN(caloriesNum) || caloriesNum < 0)) {
        return { ok: false, message: 'Calories must be a positive number.' };
      }
      const res = await fetch('/api/workouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logDate: op.date,
          type,
          duration_min: op.row.duration,
          intensity: op.row.intensity,
          calories: caloriesNum,
          note: op.row.note.trim() || null,
          notify: op.notify,
        }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        return { ok: false, message: j.error?.message ?? 'Could not save a workout.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, message: 'Network error. Check your connection and retry.' };
    }
  };

  const opLabel = (op: SaveOp): string => {
    if (op.kind === 'metrics') return 'daily stats';
    if (op.kind === 'delete') return 'remove a workout';
    return `add ${workoutTypeOf(op.row) || 'workout'}`;
  };

  const runOps = async (ops: SaveOp[]) => {
    setSaving(true);
    setFailedOp(null);
    for (let i = 0; i < ops.length; i += 1) {
      const res = await execOp(ops[i]);
      if (!res.ok) {
        setPendingOps(ops.slice(i));
        setFailedOp({ label: opLabel(ops[i]), message: res.message ?? 'Save failed.' });
        setSaving(false);
        return;
      }
    }
    setPendingOps(null);
    setFailedOp(null);
    // Clear the saved date's draft.
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[date];
      return next;
    });
    setSaved(true);
    onSaved?.();
    const remainingDirty = otherDatesDirty(date);
    if (remainingDirty) {
      pushToast({ variant: 'info', title: 'Saved. You still have unsaved changes for another date.' });
    } else {
      pushToast({ variant: 'success', title: 'Saved.' });
      setTimeout(onClose, 800);
    }
    setSaving(false);
  };

  const save = () => {
    if (saving || saved) return;
    const ops = pendingOps ?? buildOps(draft, date);
    if (ops.length === 0) {
      setSaved(true);
      pushToast({ variant: 'success', title: 'Nothing to save.' });
      setTimeout(onClose, 600);
      return;
    }
    void runOps(ops);
  };

  // ---- points preview ----
  const preview = useMemo(() => {
    const fakeLog: DailyLog = {
      id: 'preview',
      person_id: personId,
      log_date: date,
      steps: draft.metrics.steps,
      water_liters: draft.metrics.water,
      sleep_hours: draft.metrics.sleep,
      weight_kg: null,
      calories_burned: null,
      mood: draft.metrics.mood,
      notes: null,
      created_at: '',
      updated_at: '',
    };
    const fakeWorkouts = draft.rows
      .map((r) => rowToPreviewWorkout(r, date))
      .filter((w): w is Workout => w !== null);
    return calculateDailyPoints(fakeLog, fakeWorkouts);
  }, [draft, date, personId]);

  const dateOptions = allowedDates.map((d, i) => ({
    value: d,
    label: i === 0 ? 'Today' : i === 1 ? 'Yesterday' : '2 days ago',
  }));

  const inputCls =
    'w-full rounded-[12px] px-3.5 py-3 text-[16px] outline-none';
  const inputStyle: React.CSSProperties = {
    background: 'var(--bg-fill)',
    color: 'var(--text-primary)',
    border: '0.5px solid var(--separator)',
  };

  const setMetrics = (patch: Partial<MetricsDraft>) =>
    updateDraft((d) => ({ ...d, metrics: { ...d.metrics, ...patch } }));

  const setRow = (key: string, patch: Partial<WorkoutRow>) =>
    updateDraft((d) => ({
      ...d,
      rows: d.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    }));

  const removeRow = (row: WorkoutRow) =>
    updateDraft((d) => ({
      ...d,
      rows: d.rows.filter((r) => r.key !== row.key),
      removedIds: row.existingId ? [...d.removedIds, row.existingId] : d.removedIds,
    }));

  const addRow = () => {
    draftSeq.current += 1;
    const row = newWorkoutRow(draftSeq.current);
    updateDraft((d) => ({ ...d, rows: [...d.rows, row] }));
  };

  const m = draft.metrics;

  return (
    <div className="flex flex-col gap-5">
      {/* Date selector */}
      <div className="flex flex-col gap-1.5">
        <SegmentedControl
          options={dateOptions}
          value={date}
          onChange={setDate}
          ariaLabel="Choose date"
        />
        <p className="text-center text-[12px]" style={{ color: 'var(--text-tertiary)' }}>
          {formatShortDate(date)}
        </p>
      </div>

      {/* Activity */}
      <section className="flex flex-col gap-3">
        <SectionLabel>Activity</SectionLabel>
        <div className="rounded-[16px] px-4 py-3" style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)' }}>
          <Stepper
            label="Steps"
            value={m.steps ?? 0}
            onChange={(v) => setMetrics({ steps: v === 0 ? null : v })}
            min={0}
            max={100000}
            step={500}
            format={(v) => (v === 0 ? '—' : v.toLocaleString())}
          />
          <div className="my-2 h-px" style={{ background: 'var(--separator)' }} />
          <Stepper
            label="Water"
            value={m.water ?? 0}
            onChange={(v) => setMetrics({ water: v === 0 ? null : v })}
            min={0}
            max={15}
            step={0.25}
            format={(v) => (v === 0 ? '—' : `${v} L`)}
          />
          <div className="my-2 h-px" style={{ background: 'var(--separator)' }} />
          <Stepper
            label="Sleep"
            value={m.sleep ?? 0}
            onChange={(v) => setMetrics({ sleep: v === 0 ? null : v })}
            min={0}
            max={24}
            step={0.5}
            format={(v) => (v === 0 ? '—' : `${v} h`)}
          />
        </div>

        <div>
          <p className="mb-1.5 text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>
            Weight (kg, optional)
          </p>
          <input
            value={m.weight}
            onChange={(e) => setMetrics({ weight: e.target.value.replace(/[^0-9.]/g, '') })}
            inputMode="decimal"
            placeholder="e.g. 74.5"
            className={inputCls}
            style={inputStyle}
            aria-label="Weight in kilograms"
          />
        </div>

        <div>
          <p className="mb-2 text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>
            Mood
          </p>
          <div className="flex justify-between" role="radiogroup" aria-label="Mood">
            {[1, 2, 3, 4, 5].map((v) => (
              <MoodFace key={v} value={v} active={m.mood === v} onSelect={() => setMetrics({ mood: m.mood === v ? null : v })} />
            ))}
          </div>
        </div>
      </section>

      {/* Workouts */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <SectionLabel>Workouts</SectionLabel>
          <button
            type="button"
            onClick={addRow}
            className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-semibold transition active:scale-95"
            style={{ background: 'var(--bg-fill)', color: 'var(--accent-ui)' }}
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            Add
          </button>
        </div>

        {draft.rows.length === 0 && (
          <p className="rounded-[16px] px-4 py-6 text-center text-[14px]" style={{ background: 'var(--bg-card)', border: '0.5px dashed var(--separator)', color: 'var(--text-secondary)' }}>
            No workouts logged for this date.
          </p>
        )}

        <AnimatePresence initial={false}>
          {draft.rows.map((row) => (
            <WorkoutEditor
              key={row.key}
              row={row}
              onChange={(patch) => setRow(row.key, patch)}
              onRemove={() => removeRow(row)}
            />
          ))}
        </AnimatePresence>
      </section>

      {/* Points preview */}
      <div
        className="flex items-center justify-between rounded-[14px] px-4 py-3"
        style={{ background: 'var(--bg-fill)' }}
      >
        <span className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
          Points for {date === todayStr ? 'today' : formatShortDate(date)}
        </span>
        <span className="tabular-nums text-[17px] font-bold" style={{ color: 'var(--accent-ui)' }}>
          +{preview.total}
        </span>
      </div>

      {failedOp && (
        <div
          className="flex items-start justify-between gap-3 rounded-[14px] px-4 py-3"
          style={{ background: 'color-mix(in srgb, var(--destructive) 12%, transparent)', border: '0.5px solid color-mix(in srgb, var(--destructive) 40%, transparent)' }}
          role="alert"
        >
          <div>
            <p className="text-[14px] font-semibold" style={{ color: 'var(--destructive)' }}>
              Could not {failedOp.label}
            </p>
            <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
              {failedOp.message} Earlier steps were saved.
            </p>
          </div>
          <Button variant="tonal" onClick={save} disabled={saving} className="!w-auto shrink-0 px-4">
            {saving ? 'Saving…' : 'Retry'}
          </Button>
        </div>
      )}

      <Button variant="primary" size="lg" onClick={save} disabled={saving || saved}>
        {saved ? 'Saved' : saving ? 'Saving…' : pendingOps ? 'Retry save' : 'Save'}
      </Button>
    </div>
  );
}

/* ---------- workout row editor ---------- */

function WorkoutEditor({
  row,
  onChange,
  onRemove,
}: {
  row: WorkoutRow;
  onChange: (patch: Partial<WorkoutRow>) => void;
  onRemove: () => void;
}) {
  const isExisting = !!row.existingId;
  const inputCls = 'w-full rounded-[10px] px-3 py-2 text-[15px] outline-none';
  const inputStyle: React.CSSProperties = {
    background: 'var(--bg-fill)',
    color: 'var(--text-primary)',
    border: '0.5px solid var(--separator)',
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      className="rounded-[16px] p-3.5"
      style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)' }}
    >
      <div className="mb-2.5 flex items-center justify-between">
        <span className="text-[13px] font-semibold" style={{ color: 'var(--text-tertiary)' }}>
          {isExisting ? 'Logged workout' : 'New workout'}
        </span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={isExisting ? 'Remove logged workout' : 'Remove workout'}
          className="flex h-8 w-8 items-center justify-center rounded-full transition active:scale-90"
          style={{ color: 'var(--destructive)' }}
        >
          <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      {isExisting ? (
        <div className="flex flex-col gap-1">
          <p className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            {workoutTypeOf(row)} · {row.duration} min
          </p>
          <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
            Intensity {row.intensity}/5
            {row.calories.trim() ? ` · ${row.calories} kcal` : ''}
            {row.note.trim() ? ` · ${row.note}` : ''}
          </p>
          <p className="text-[12px]" style={{ color: 'var(--text-tertiary)' }}>
            Remove and save to delete it.
          </p>
        </div>
      ) : (
        <>
      {/* Type chips */}
      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Workout type">
        {[...WORKOUT_PRESETS].map((preset) => {
          const active = row.type === preset;
          return (
            <button
              key={preset}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange({ type: preset })}
              className="shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium transition active:scale-95"
              style={{
                background: active ? 'var(--accent-ui)' : 'var(--bg-fill)',
                color: active ? 'var(--accent-ui-contrast)' : 'var(--text-primary)',
              }}
            >
              {preset}
            </button>
          );
        })}
      </div>

      {row.type === 'Other' && (
        <input
          value={row.customType}
          onChange={(e) => onChange({ customType: e.target.value.slice(0, 40) })}
          placeholder="Workout name"
          maxLength={40}
          className={`${inputCls} mb-3`}
          style={inputStyle}
          aria-label="Custom workout name"
        />
      )}

      <div className="flex flex-col gap-2.5">
        <Stepper
          label="Minutes"
          value={row.duration}
          onChange={(v) => onChange({ duration: Math.max(5, v) })}
          min={5}
          max={600}
          step={5}
          format={(v) => `${v} min`}
        />
        <div>
          <p className="mb-1.5 text-[14px] font-medium" style={{ color: 'var(--text-primary)' }}>
            Intensity
          </p>
          <SegmentedControl
            options={INTENSITY_OPTIONS}
            value={String(row.intensity) as '1' | '2' | '3' | '4' | '5'}
            onChange={(v) => onChange({ intensity: Number(v) })}
            ariaLabel="Intensity"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            value={row.calories}
            onChange={(e) => onChange({ calories: e.target.value.replace(/[^0-9]/g, '') })}
            inputMode="numeric"
            placeholder="Calories (optional)"
            className={inputCls}
            style={inputStyle}
            aria-label="Calories"
          />
          <input
            value={row.note}
            onChange={(e) => onChange({ note: e.target.value.slice(0, 140) })}
            placeholder="Note (optional)"
            maxLength={140}
            className={inputCls}
            style={inputStyle}
            aria-label="Workout note"
          />
        </div>
      </div>
        </>
      )}
    </motion.div>
  );
}
