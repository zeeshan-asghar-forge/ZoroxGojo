'use client';

import React, { useMemo, useState } from 'react';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { Stepper } from '../ui/Stepper';
import { SegmentedControl } from '../ui/SegmentedControl';
import { useToast } from '../ToastProvider';
import { WORKOUT_PRESETS } from '@/lib/constants';
import { calculateDailyPoints } from '@/lib/scoring';
import { getKarachiDateString } from '@/lib/dates';
import type { Workout } from '@/lib/types';

interface LogWorkoutSheetProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

const INTENSITY_OPTIONS = [
  { value: '1', label: 'Easy' },
  { value: '2', label: 'Light' },
  { value: '3', label: 'Moderate' },
  { value: '4', label: 'Hard' },
  { value: '5', label: 'Max' },
] as const;

export function LogWorkoutSheet({ open, onClose, onSaved }: LogWorkoutSheetProps) {
  const { pushToast } = useToast();
  const [type, setType] = useState<string>('Gym');
  const [customType, setCustomType] = useState('');
  const [duration, setDuration] = useState(30);
  const [intensity, setIntensity] = useState('3');
  const [calories, setCalories] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const effectiveType = type === 'Other' ? customType.trim() : type;

  const previewPoints = useMemo(() => {
    const fakeWorkout: Workout = {
      id: 'preview',
      person_id: 'a',
      log_date: getKarachiDateString(),
      type: effectiveType || 'Workout',
      duration_min: duration,
      intensity: Number(intensity),
      calories: null,
      note: null,
      created_at: new Date().toISOString(),
    };
    return calculateDailyPoints(null, [fakeWorkout]).total;
  }, [duration, effectiveType, intensity]);

  const reset = () => {
    setType('Gym');
    setCustomType('');
    setDuration(30);
    setIntensity('3');
    setCalories('');
    setNote('');
    setSaved(false);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const save = async () => {
    if (!effectiveType || duration < 1 || saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/workouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logDate: getKarachiDateString(),
          type: effectiveType.slice(0, 40),
          duration_min: duration,
          intensity: Number(intensity),
          calories: calories.trim() ? Number(calories) : null,
          note: note.trim() ? note.trim().slice(0, 140) : null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        pushToast({
          variant: 'error',
          title: data.error?.message ?? 'Could not save workout.',
        });
        return;
      }
      setSaved(true);
      pushToast({ variant: 'success', title: 'Workout logged.' });
      onSaved?.();
      setTimeout(() => {
        reset();
        onClose();
      }, 900);
    } catch {
      pushToast({ variant: 'error', title: 'Network error. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-[12px] px-3.5 py-3 text-[17px] outline-none transition';
  const inputStyle: React.CSSProperties = {
    background: 'var(--bg-fill)',
    color: 'var(--text-primary)',
    border: '0.5px solid var(--separator)',
  };

  return (
    <Sheet open={open} onClose={handleClose} title="Log workout">
      <div className="flex flex-col gap-5">
        {/* Preset chips */}
        <div>
          <p className="mb-2 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Activity
          </p>
          <div className="flex flex-wrap gap-2">
            {WORKOUT_PRESETS.map((preset) => {
              const active = type === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setType(preset)}
                  aria-pressed={active}
                  className="min-h-[36px] rounded-full px-3.5 text-[14px] font-medium transition active:scale-95"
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
          {type === 'Other' && (
            <input
              value={customType}
              onChange={(e) => setCustomType(e.target.value)}
              placeholder="Custom activity"
              maxLength={40}
              className={`${inputCls} mt-2`}
              style={inputStyle}
              aria-label="Custom activity name"
            />
          )}
        </div>

        <Stepper
          label="Duration"
          value={duration}
          onChange={setDuration}
          min={1}
          max={600}
          format={(v) => `${v} min`}
        />

        <div>
          <p className="mb-2 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Intensity
          </p>
          <SegmentedControl
            ariaLabel="Intensity"
            options={INTENSITY_OPTIONS}
            value={intensity}
            onChange={setIntensity}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="mb-1.5 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              Calories (optional)
            </p>
            <input
              value={calories}
              onChange={(e) => setCalories(e.target.value.replace(/[^0-9]/g, ''))}
              inputMode="numeric"
              placeholder="kcal"
              className={inputCls}
              style={inputStyle}
              aria-label="Calories burned"
            />
          </div>
          <div>
            <p className="mb-1.5 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              Note (optional)
            </p>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 140))}
              placeholder="How did it go?"
              className={inputCls}
              style={inputStyle}
              aria-label="Workout note"
            />
          </div>
        </div>

        <div
          className="flex items-center justify-between rounded-[14px] px-4 py-3"
          style={{ background: 'var(--bg-fill)' }}
        >
          <span className="text-[15px]" style={{ color: 'var(--text-secondary)' }}>
            Points preview
          </span>
          <span className="tabular-nums text-[17px] font-bold" style={{ color: 'var(--accent-ui)' }}>
            +{previewPoints}
          </span>
        </div>

        <Button
          variant="primary"
          size="lg"
          onClick={save}
          disabled={saving || saved || !effectiveType}
        >
          {saved ? 'Saved' : saving ? 'Saving…' : 'Save workout'}
        </Button>
      </div>
    </Sheet>
  );
}
