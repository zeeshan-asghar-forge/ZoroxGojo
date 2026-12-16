'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Dumbbell,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { WORKOUT_PRESETS } from '@/lib/constants';
import type { FitnessDataset } from '@/lib/data';
import { formatShortDate, getAllowedEntryDates } from '@/lib/dates';
import { calculateDailyPoints } from '@/lib/scoring';
import { MAX_DAILY_POINTS } from '@/lib/scoring-config';
import type { DailyLog, PersonId, Profile, Workout } from '@/lib/types';
import { useLiveDataset } from '@/hooks/useLiveDataset';
import { useToast } from './ToastProvider';
import { GoalEditorModal } from './GoalEditorModal';

type MetricKey =
  | 'steps'
  | 'water_liters'
  | 'sleep_hours'
  | 'weight_kg'
  | 'calories_burned'
  | 'mood'
  | 'notes';

interface FormValues {
  steps: string;
  water_liters: string;
  sleep_hours: string;
  weight_kg: string;
  calories_burned: string;
  mood: number | null;
  notes: string;
}

function logToFormValues(log: DailyLog | undefined | null): FormValues {
  return {
    steps: log?.steps !== null && log?.steps !== undefined ? String(log.steps) : '',
    water_liters:
      log?.water_liters !== null && log?.water_liters !== undefined
        ? String(log.water_liters)
        : '',
    sleep_hours:
      log?.sleep_hours !== null && log?.sleep_hours !== undefined
        ? String(log.sleep_hours)
        : '',
    weight_kg:
      log?.weight_kg !== null && log?.weight_kg !== undefined
        ? String(log.weight_kg)
        : '',
    calories_burned:
      log?.calories_burned !== null && log?.calories_burned !== undefined
        ? String(log.calories_burned)
        : '',
    mood: log?.mood ?? null,
    notes: log?.notes ?? '',
  };
}

const MOOD_OPTIONS = [
  { value: 1, label: 'Drained', emoji: '😫' },
  { value: 2, label: 'Low', emoji: '😕' },
  { value: 3, label: 'Steady', emoji: '😐' },
  { value: 4, label: 'Strong', emoji: '😄' },
  { value: 5, label: 'Peak', emoji: '🔥' },
] as const;

export function LogClient({
  initialData,
  initialSessionPersonId,
}: {
  initialData: FitnessDataset;
  initialSessionPersonId: PersonId | null;
}) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [sessionPersonId, setSessionPersonId] = useState<PersonId | null>(
    initialSessionPersonId
  );
  const { dataset, setDataset } = useLiveDataset(initialData, sessionPersonId);

  const { profiles, logs, workouts } = dataset;

  // PIN Gate state
  const [loginPerson, setLoginPerson] = useState<PersonId>('a');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Allowed 3-day window in Asia/Karachi
  const allowedDates = useMemo(() => getAllowedEntryDates(new Date()), []);
  const [selectedDate, setSelectedDate] = useState<string>(allowedDates[0]);

  const activeLog = useMemo(() => {
    if (!sessionPersonId) return null;
    return (
      logs.find(
        (l) => l.person_id === sessionPersonId && l.log_date === selectedDate
      ) ?? null
    );
  }, [logs, sessionPersonId, selectedDate]);

  const dayWorkouts = useMemo(() => {
    if (!sessionPersonId) return [];
    return workouts.filter(
      (w) => w.person_id === sessionPersonId && w.log_date === selectedDate
    );
  }, [workouts, sessionPersonId, selectedDate]);

  // Form state & dirty tracking so partial saves never wipe untouched fields
  const [formValues, setFormValues] = useState<FormValues>(() =>
    logToFormValues(activeLog)
  );
  const [dirtyFields, setDirtyFields] = useState<Set<MetricKey>>(new Set());
  const [savingLog, setSavingLog] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  // Workout sub-form
  const [workoutType, setWorkoutType] = useState<string>(WORKOUT_PRESETS[0]);
  const [workoutDuration, setWorkoutDuration] = useState('45');
  const [workoutIntensity, setWorkoutIntensity] = useState(3);
  const [workoutCalories, setWorkoutCalories] = useState('');
  const [workoutNote, setWorkoutNote] = useState('');
  const [addingWorkout, setAddingWorkout] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const selectDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    const nextLog = sessionPersonId
      ? logs.find(
          (l) => l.person_id === sessionPersonId && l.log_date === dateStr
        ) ?? null
      : null;
    setFormValues(logToFormValues(nextLog));
    setDirtyFields(new Set());
    setJustSaved(false);
  };

  const updateField = <K extends MetricKey>(key: K, value: FormValues[K]) => {
    setFormValues((prev) => ({ ...prev, [key]: value }));
    setDirtyFields((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  const clearField = (key: MetricKey) => {
    setFormValues((prev) => ({
      ...prev,
      [key]: key === 'mood' ? null : '',
    }));
    setDirtyFields((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  // Live points preview from current form values + dayWorkouts
  const previewBreakdown = useMemo(() => {
    const parseOpt = (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed) return null;
      const n = Number(trimmed);
      return Number.isFinite(n) ? n : null;
    };

    const syntheticLog: DailyLog = {
      id: activeLog?.id ?? 'preview',
      person_id: sessionPersonId ?? 'a',
      log_date: selectedDate,
      steps: parseOpt(formValues.steps),
      water_liters: parseOpt(formValues.water_liters),
      sleep_hours: parseOpt(formValues.sleep_hours),
      weight_kg: parseOpt(formValues.weight_kg),
      calories_burned: parseOpt(formValues.calories_burned),
      mood: formValues.mood,
      notes: formValues.notes.trim() || null,
      created_at: '',
      updated_at: '',
    };

    return calculateDailyPoints(syntheticLog, dayWorkouts);
  }, [activeLog?.id, dayWorkouts, formValues, selectedDate, sessionPersonId]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personId: loginPerson, pin }),
      });
      const json = await res.json();

      if (!res.ok) {
        const msg = json.error?.message ?? 'Invalid PIN.';
        setLoginError(msg);
        pushToast({
          variant: 'error',
          title: res.status === 429 ? 'Temporarily locked out' : 'Sign-in failed',
          description: msg,
        });
        return;
      }

      const signedInId = json.personId as PersonId;
      const nextLog =
        logs.find(
          (l) => l.person_id === signedInId && l.log_date === selectedDate
        ) ?? null;

      setPin('');
      setSessionPersonId(signedInId);
      setFormValues(logToFormValues(nextLog));
      setDirtyFields(new Set());
      setJustSaved(false);
      window.dispatchEvent(new Event('zxg-auth-changed'));
      pushToast({
        variant: 'success',
        title: `Welcome back, ${profiles[signedInId].display_name}!`,
        description: 'Session active for 30 days.',
      });
      router.refresh();
    } catch {
      setLoginError('Network error while verifying PIN.');
      pushToast({
        variant: 'error',
        title: 'Network error',
        description: 'Could not reach authentication server.',
      });
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setSessionPersonId(null);
      setFormValues(logToFormValues(null));
      setDirtyFields(new Set());
      window.dispatchEvent(new Event('zxg-auth-changed'));
      pushToast({
        variant: 'info',
        title: 'Signed out',
        description: 'PIN lock is active again.',
      });
      router.refresh();
    } catch {
      pushToast({
        variant: 'error',
        title: 'Error signing out',
      });
    }
  };

  const handleSaveDailyLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionPersonId) return;

    if (dirtyFields.size === 0) {
      pushToast({
        variant: 'info',
        title: 'No changes to save',
        description: 'Update any metric or add a workout below.',
      });
      return;
    }

    const payload: Record<string, unknown> = { logDate: selectedDate };

    const parseNumericField = (
      raw: string,
      isInt: boolean
    ): number | null | 'INVALID' => {
      const trimmed = raw.trim();
      if (trimmed === '') return null;
      const n = Number(trimmed);
      if (!Number.isFinite(n)) return 'INVALID';
      return isInt ? Math.round(n) : n;
    };

    if (dirtyFields.has('steps')) {
      const v = parseNumericField(formValues.steps, true);
      if (v === 'INVALID') {
        pushToast({ variant: 'error', title: 'Invalid steps number' });
        return;
      }
      payload.steps = v;
    }
    if (dirtyFields.has('water_liters')) {
      const v = parseNumericField(formValues.water_liters, false);
      if (v === 'INVALID') {
        pushToast({ variant: 'error', title: 'Invalid water amount' });
        return;
      }
      payload.water_liters = v;
    }
    if (dirtyFields.has('sleep_hours')) {
      const v = parseNumericField(formValues.sleep_hours, false);
      if (v === 'INVALID') {
        pushToast({ variant: 'error', title: 'Invalid sleep hours' });
        return;
      }
      payload.sleep_hours = v;
    }
    if (dirtyFields.has('weight_kg')) {
      const v = parseNumericField(formValues.weight_kg, false);
      if (v === 'INVALID') {
        pushToast({ variant: 'error', title: 'Invalid weight' });
        return;
      }
      payload.weight_kg = v;
    }
    if (dirtyFields.has('calories_burned')) {
      const v = parseNumericField(formValues.calories_burned, true);
      if (v === 'INVALID') {
        pushToast({ variant: 'error', title: 'Invalid calories burned' });
        return;
      }
      payload.calories_burned = v;
    }
    if (dirtyFields.has('mood')) {
      payload.mood = formValues.mood;
    }
    if (dirtyFields.has('notes')) {
      const trimmed = formValues.notes.trim();
      payload.notes = trimmed === '' ? null : trimmed;
    }

    const previousSnapshot = dataset;
    const optimisticLog: DailyLog = {
      id: activeLog?.id ?? `temp-${selectedDate}`,
      person_id: sessionPersonId,
      log_date: selectedDate,
      steps:
        'steps' in payload
          ? (payload.steps as number | null)
          : (activeLog?.steps ?? null),
      water_liters:
        'water_liters' in payload
          ? (payload.water_liters as number | null)
          : (activeLog?.water_liters ?? null),
      sleep_hours:
        'sleep_hours' in payload
          ? (payload.sleep_hours as number | null)
          : (activeLog?.sleep_hours ?? null),
      weight_kg:
        'weight_kg' in payload
          ? (payload.weight_kg as number | null)
          : (activeLog?.weight_kg ?? null),
      calories_burned:
        'calories_burned' in payload
          ? (payload.calories_burned as number | null)
          : (activeLog?.calories_burned ?? null),
      mood:
        'mood' in payload
          ? (payload.mood as number | null)
          : (activeLog?.mood ?? null),
      notes:
        'notes' in payload
          ? (payload.notes as string | null)
          : (activeLog?.notes ?? null),
      created_at: activeLog?.created_at ?? new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setSavingLog(true);
    setDataset((prev) => {
      const idx = prev.logs.findIndex(
        (l) => l.person_id === sessionPersonId && l.log_date === selectedDate
      );
      const nextLogs =
        idx === -1
          ? [optimisticLog, ...prev.logs]
          : prev.logs.map((l, i) => (i === idx ? optimisticLog : l));
      return { ...prev, logs: nextLogs };
    });

    try {
      const res = await fetch('/api/daily-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok) {
        setDataset(previousSnapshot);
        pushToast({
          variant: 'error',
          title: 'Could not save daily log',
          description: json.error?.message ?? 'Check values and try again.',
        });
        return;
      }

      const saved = json.log as DailyLog;
      setDataset((prev) => {
        const idx = prev.logs.findIndex(
          (l) => l.person_id === sessionPersonId && l.log_date === selectedDate
        );
        const nextLogs =
          idx === -1
            ? [saved, ...prev.logs]
            : prev.logs.map((l, i) => (i === idx ? saved : l));
        return { ...prev, logs: nextLogs };
      });
      setFormValues(logToFormValues(saved));
      setDirtyFields(new Set());
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2200);
      pushToast({
        variant: 'success',
        title: 'Stats saved',
        description: `${formatShortDate(selectedDate)} updated (${previewBreakdown.total} pts).`,
      });
      router.refresh();
    } catch {
      setDataset(previousSnapshot);
      pushToast({
        variant: 'error',
        title: 'Network error',
        description: 'Could not reach server to save daily log.',
      });
    } finally {
      setSavingLog(false);
    }
  };

  const handleAddWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionPersonId) return;

    const durationNum = Number(workoutDuration);
    if (!Number.isFinite(durationNum) || durationNum < 1 || durationNum > 600) {
      pushToast({
        variant: 'error',
        title: 'Invalid duration',
        description: 'Workout duration must be between 1 and 600 minutes.',
      });
      return;
    }

    const caloriesNum =
      workoutCalories.trim() === '' ? null : Math.round(Number(workoutCalories));
    if (
      caloriesNum !== null &&
      (!Number.isFinite(caloriesNum) || caloriesNum < 0 || caloriesNum > 10000)
    ) {
      pushToast({
        variant: 'error',
        title: 'Invalid calories',
        description: 'Calories must be between 0 and 10,000.',
      });
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const optimisticWorkout: Workout = {
      id: tempId,
      person_id: sessionPersonId,
      log_date: selectedDate,
      type: workoutType,
      duration_min: Math.round(durationNum),
      intensity: workoutIntensity,
      calories: caloriesNum,
      note: workoutNote.trim() || null,
      created_at: new Date().toISOString(),
    };

    const previousSnapshot = dataset;
    setAddingWorkout(true);
    setDataset((prev) => ({
      ...prev,
      workouts: [optimisticWorkout, ...prev.workouts],
    }));

    try {
      const res = await fetch('/api/workouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logDate: selectedDate,
          type: workoutType,
          duration_min: Math.round(durationNum),
          intensity: workoutIntensity,
          calories: caloriesNum,
          note: workoutNote.trim() || null,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setDataset(previousSnapshot);
        pushToast({
          variant: 'error',
          title: 'Could not add workout',
          description: json.error?.message ?? 'Check fields and try again.',
        });
        return;
      }

      const inserted = json.workout as Workout;
      setDataset((prev) => ({
        ...prev,
        workouts: prev.workouts.map((w) => (w.id === tempId ? inserted : w)),
      }));
      setWorkoutCalories('');
      setWorkoutNote('');
      pushToast({
        variant: 'success',
        title: 'Workout logged',
        description: `${inserted.duration_min} min ${inserted.type} added to ${formatShortDate(selectedDate)}.`,
      });
      router.refresh();
    } catch {
      setDataset(previousSnapshot);
      pushToast({
        variant: 'error',
        title: 'Network error',
        description: 'Could not save workout.',
      });
    } finally {
      setAddingWorkout(false);
    }
  };

  const handleDeleteWorkout = async (workout: Workout) => {
    const previousSnapshot = dataset;
    setDeletingId(workout.id);
    setDataset((prev) => ({
      ...prev,
      workouts: prev.workouts.filter((w) => w.id !== workout.id),
    }));

    try {
      const res = await fetch(`/api/workouts/${workout.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) {
        setDataset(previousSnapshot);
        pushToast({
          variant: 'error',
          title: 'Could not delete workout',
          description: json.error?.message ?? 'Delete failed.',
        });
        return;
      }

      pushToast({
        variant: 'info',
        title: 'Workout deleted',
        description: `Removed ${workout.duration_min} min ${workout.type}.`,
      });
      router.refresh();
    } catch {
      setDataset(previousSnapshot);
      pushToast({
        variant: 'error',
        title: 'Network error',
        description: 'Failed to delete workout.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleProfileUpdated = (updated: Profile) => {
    setDataset((prev) => ({
      ...prev,
      profiles: { ...prev.profiles, [updated.id]: updated },
    }));
    router.refresh();
  };

  if (!sessionPersonId) {
    return (
      <div className="mx-auto max-w-md pt-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card rounded-3xl p-6 sm:p-7"
        >
          <div className="flex items-center gap-3">
            <span
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{ background: 'var(--accent-a-soft)', color: 'var(--accent-a-text)' }}
            >
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-[var(--text-primary)]">
                Log Daily Fitness
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Pick your profile and enter your secret PIN.
              </p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-5">
            <fieldset>
              <legend className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Who is logging?
              </legend>
              <div className="grid grid-cols-2 gap-3">
                {(['a', 'b'] as const).map((id) => {
                  const selected = loginPerson === id;
                  const isA = id === 'a';
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLoginPerson(id)}
                      aria-pressed={selected}
                      className="flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold transition"
                      style={
                        selected
                          ? {
                              background: isA ? 'var(--accent-a-soft)' : 'var(--accent-b-soft)',
                              borderColor: isA
                                ? 'var(--accent-a-border)'
                                : 'var(--accent-b-border)',
                              color: isA ? 'var(--accent-a-text)' : 'var(--accent-b-text)',
                            }
                          : {
                              background: 'var(--bg-subtle)',
                              borderColor: 'var(--border-glass)',
                              color: 'var(--text-secondary)',
                            }
                      }
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          background: isA ? 'var(--accent-a-fill)' : 'var(--accent-b-fill)',
                        }}
                      />
                      <span className="truncate">{profiles[id].display_name}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <label
                htmlFor="pin-input"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
              >
                Secret PIN
              </label>
              <div className="relative flex items-center">
                <input
                  id="pin-input"
                  name="pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="current-password"
                  required
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="Enter 6+ digit PIN"
                  aria-invalid={loginError ? 'true' : undefined}
                  aria-describedby={loginError ? 'pin-error' : undefined}
                  className="w-full rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] py-3 pr-12 pl-4 text-base tracking-widest text-[var(--text-primary)] placeholder:tracking-normal placeholder:text-[var(--text-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  aria-pressed={showPin}
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                  className="absolute right-1.5 flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showPin ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {loginError && (
              <div
                id="pin-error"
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-medium text-rose-300"
              >
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-60"
              style={{
                background:
                  loginPerson === 'a' ? 'var(--accent-a-fill)' : 'var(--accent-b-fill)',
              }}
            >
              {loggingIn ? 'Checking PIN...' : `Unlock as ${profiles[loginPerson].display_name}`}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  const activeProfile = profiles[sessionPersonId];
  const isA = sessionPersonId === 'a';
  const accentFill = isA ? 'var(--accent-a-fill)' : 'var(--accent-b-fill)';
  const accentText = isA ? 'var(--accent-a-text)' : 'var(--accent-b-text)';
  const accentSoft = isA ? 'var(--accent-a-soft)' : 'var(--accent-b-soft)';
  const accentBorder = isA ? 'var(--accent-a-border)' : 'var(--accent-b-border)';

  const dateLabels = ['Today', 'Yesterday', '2 days ago'];

  return (
    <div className="space-y-5">
      <section className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-2xl text-sm font-black text-slate-950"
            style={{ background: accentFill }}
          >
            {activeProfile.display_name.slice(0, 2).toUpperCase()}
          </span>
          <div>
            <h1 className="text-lg font-bold text-[var(--text-primary)]">
              Logging as {activeProfile.display_name}
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Allowed edit window: today &amp; past 2 days (Asia/Karachi)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GoalEditorModal profile={activeProfile} onUpdated={handleProfileUpdated} />
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-rose-500/40 hover:text-rose-400"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section
          aria-label="Select date to log"
          className="glass-card rounded-3xl p-4 sm:p-5 lg:col-span-7"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Entry Date
          </p>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {allowedDates.map((dateStr, idx) => {
              const selected = selectedDate === dateStr;
              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => selectDate(dateStr)}
                  aria-pressed={selected}
                  className="flex min-h-[54px] flex-col items-center justify-center rounded-2xl border px-2 py-2 text-center transition"
                  style={
                    selected
                      ? {
                          background: accentSoft,
                          borderColor: accentBorder,
                          color: accentText,
                        }
                      : {
                          background: 'var(--bg-subtle)',
                          borderColor: 'var(--border-glass)',
                          color: 'var(--text-secondary)',
                        }
                  }
                >
                  <span className="text-xs font-bold">{dateLabels[idx]}</span>
                  <span className="mt-0.5 text-[11px] opacity-85">
                    {formatShortDate(dateStr)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section
          aria-label="Live daily points preview"
          className="glass-card rounded-3xl p-4 sm:p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" style={{ color: accentText }} aria-hidden="true" />
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Day Points Preview
              </p>
            </div>
            <p className="tabular-nums text-xl font-black" style={{ color: accentText }}>
              {previewBreakdown.total}{' '}
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                / {MAX_DAILY_POINTS}
              </span>
            </p>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-2 text-center">
            <div className="glass-subtle rounded-xl px-2 py-1.5">
              <p className="text-[10px] uppercase text-[var(--text-muted)]">Workout</p>
              <p className="tabular-nums text-sm font-bold text-[var(--text-primary)]">
                {previewBreakdown.workoutPoints}/10
              </p>
            </div>
            <div className="glass-subtle rounded-xl px-2 py-1.5">
              <p className="text-[10px] uppercase text-[var(--text-muted)]">Steps</p>
              <p className="tabular-nums text-sm font-bold text-[var(--text-primary)]">
                {previewBreakdown.stepsPoints}/10
              </p>
            </div>
            <div className="glass-subtle rounded-xl px-2 py-1.5">
              <p className="text-[10px] uppercase text-[var(--text-muted)]">Water</p>
              <p className="tabular-nums text-sm font-bold text-[var(--text-primary)]">
                {previewBreakdown.waterPoints}/6
              </p>
            </div>
            <div className="glass-subtle rounded-xl px-2 py-1.5">
              <p className="text-[10px] uppercase text-[var(--text-muted)]">Sleep</p>
              <p className="tabular-nums text-sm font-bold text-[var(--text-primary)]">
                {previewBreakdown.sleepPoints}/3
              </p>
            </div>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="glass-card rounded-3xl p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Daily Metrics
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                All fields are optional. Only modified fields are updated.
              </p>
            </div>
            {dirtyFields.size > 0 && (
              <span
                className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  background: accentSoft,
                  borderColor: accentBorder,
                  color: accentText,
                }}
              >
                {dirtyFields.size} edited
              </span>
            )}
          </div>

          <form onSubmit={handleSaveDailyLog} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="metric-steps" className="text-xs font-semibold text-[var(--text-secondary)]">
                    Steps (0 – 100,000)
                  </label>
                  {formValues.steps !== '' && (
                    <button
                      type="button"
                      onClick={() => clearField('steps')}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="metric-steps"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100000}
                  placeholder="e.g. 8500"
                  value={formValues.steps}
                  onChange={(e) => updateField('steps', e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="metric-water" className="text-xs font-semibold text-[var(--text-secondary)]">
                    Water (Liters, 0 – 15)
                  </label>
                  {formValues.water_liters !== '' && (
                    <button
                      type="button"
                      onClick={() => clearField('water_liters')}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="metric-water"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={15}
                  step={0.25}
                  placeholder="e.g. 2.5"
                  value={formValues.water_liters}
                  onChange={(e) => updateField('water_liters', e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="metric-sleep" className="text-xs font-semibold text-[var(--text-secondary)]">
                    Sleep (Hours, 0 – 24)
                  </label>
                  {formValues.sleep_hours !== '' && (
                    <button
                      type="button"
                      onClick={() => clearField('sleep_hours')}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="metric-sleep"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={24}
                  step={0.25}
                  placeholder="7 – 9h earns 3 pts"
                  value={formValues.sleep_hours}
                  onChange={(e) => updateField('sleep_hours', e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="metric-weight" className="text-xs font-semibold text-[var(--text-secondary)]">
                    Weight (kg, 20 – 300)
                  </label>
                  {formValues.weight_kg !== '' && (
                    <button
                      type="button"
                      onClick={() => clearField('weight_kg')}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="metric-weight"
                  type="number"
                  inputMode="decimal"
                  min={20}
                  max={300}
                  step={0.1}
                  placeholder="e.g. 74.5"
                  value={formValues.weight_kg}
                  onChange={(e) => updateField('weight_kg', e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="metric-calories" className="text-xs font-semibold text-[var(--text-secondary)]">
                    Active Calories (0 – 10,000)
                  </label>
                  {formValues.calories_burned !== '' && (
                    <button
                      type="button"
                      onClick={() => clearField('calories_burned')}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
                <input
                  id="metric-calories"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={10000}
                  placeholder="e.g. 420"
                  value={formValues.calories_burned}
                  onChange={(e) => updateField('calories_burned', e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Mood (1 – 5)
                  </span>
                  {formValues.mood !== null && (
                    <button
                      type="button"
                      onClick={() => clearField('mood')}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {MOOD_OPTIONS.map((m) => {
                    const active = formValues.mood === m.value;
                    return (
                      <button
                        key={m.value}
                        type="button"
                        onClick={() => updateField('mood', m.value)}
                        aria-pressed={active}
                        title={m.label}
                        className="flex min-h-[44px] flex-col items-center justify-center rounded-xl border text-base transition"
                        style={
                          active
                            ? {
                                background: accentSoft,
                                borderColor: accentBorder,
                                color: accentText,
                              }
                            : {
                                background: 'var(--bg-subtle)',
                                borderColor: 'var(--border-glass)',
                              }
                        }
                      >
                        <span>{m.emoji}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="metric-notes" className="text-xs font-semibold text-[var(--text-secondary)]">
                  Notes (optional, max 280 chars)
                </label>
                <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                  {formValues.notes.length}/280
                </span>
              </div>
              <textarea
                id="metric-notes"
                rows={2}
                maxLength={280}
                placeholder="How did today feel?"
                value={formValues.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
              />
            </div>

            <button
              type="submit"
              disabled={savingLog}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-extrabold text-slate-950 transition hover:brightness-110 disabled:opacity-60"
              style={{ background: accentFill }}
            >
              <AnimatePresence mode="wait" initial={false}>
                {justSaved ? (
                  <motion.span
                    key="saved"
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="inline-flex items-center gap-2"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Saved for {formatShortDate(selectedDate)}!
                  </motion.span>
                ) : (
                  <motion.span
                    key="save"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                  >
                    {savingLog
                      ? 'Saving daily metrics...'
                      : `Save ${formatShortDate(selectedDate)} Metrics`}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </form>
        </section>

        <div className="space-y-5 lg:col-span-5">
          <section className="glass-card rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Dumbbell className="h-5 w-5" style={{ color: accentText }} aria-hidden="true" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Add Workout
              </h2>
            </div>

            <form onSubmit={handleAddWorkout} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="workout-type"
                    className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Activity Type
                  </label>
                  <select
                    id="workout-type"
                    value={workoutType}
                    onChange={(e) => setWorkoutType(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-elevated-strong)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
                  >
                    {WORKOUT_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="workout-duration"
                    className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Duration (min)
                  </label>
                  <input
                    id="workout-duration"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={600}
                    required
                    value={workoutDuration}
                    onChange={(e) => setWorkoutDuration(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <span className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]">
                    Intensity (1 – 5)
                  </span>
                  <div className="grid grid-cols-5 gap-1">
                    {[1, 2, 3, 4, 5].map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setWorkoutIntensity(lvl)}
                        aria-pressed={workoutIntensity === lvl}
                        className="min-h-[44px] rounded-xl border text-xs font-bold transition"
                        style={
                          workoutIntensity === lvl
                            ? {
                                background: accentSoft,
                                borderColor: accentBorder,
                                color: accentText,
                              }
                            : {
                                background: 'var(--bg-subtle)',
                                borderColor: 'var(--border-glass)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        {lvl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="workout-calories"
                    className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Calories (optional)
                  </label>
                  <input
                    id="workout-calories"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={10000}
                    placeholder="e.g. 320"
                    value={workoutCalories}
                    onChange={(e) => setWorkoutCalories(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="workout-note"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Workout Note (optional, max 140 chars)
                </label>
                <input
                  id="workout-note"
                  type="text"
                  maxLength={140}
                  placeholder="5km tempo run at park"
                  value={workoutNote}
                  onChange={(e) => setWorkoutNote(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>

              <button
                type="submit"
                disabled={addingWorkout}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-bold transition hover:brightness-110 disabled:opacity-60"
                style={{
                  background: accentSoft,
                  borderColor: accentBorder,
                  color: accentText,
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{addingWorkout ? 'Adding...' : 'Add Workout'}</span>
              </button>
            </form>
          </section>

          <section className="glass-card rounded-3xl p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Workouts on {formatShortDate(selectedDate)}
              </h2>
              <span className="tabular-nums text-xs font-semibold text-[var(--text-muted)]">
                {previewBreakdown.workoutMinutes} min total
              </span>
            </div>

            {dayWorkouts.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                No workouts logged for this date yet.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {dayWorkouts.map((w) => (
                  <li
                    key={w.id}
                    className="glass-subtle flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        {w.type} ·{' '}
                        <span className="tabular-nums" style={{ color: accentText }}>
                          {w.duration_min} min
                        </span>
                      </p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">
                        Intensity {w.intensity}/5
                        {w.calories ? ` · ${w.calories} kcal` : ''}
                        {w.note ? ` · ${w.note}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={deletingId === w.id || w.id.startsWith('temp-')}
                      onClick={() => handleDeleteWorkout(w)}
                      aria-label={`Delete ${w.duration_min} min ${w.type}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-rose-500/15 hover:text-rose-400 disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
