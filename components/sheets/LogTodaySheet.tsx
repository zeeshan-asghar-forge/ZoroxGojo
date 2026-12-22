'use client';

import React, { useMemo, useState } from 'react';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { Stepper } from '../ui/Stepper';
import { useToast } from '../ToastProvider';
import { calculateDailyPoints } from '@/lib/scoring';
import { getKarachiDateString } from '@/lib/dates';
import type { DailyLog } from '@/lib/types';

interface LogTodaySheetProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
  /** Prefill values from an existing log for today. */
  existingLog?: DailyLog | null;
}

function MoodFace({ value, active, onSelect }: { value: number; active: boolean; onSelect: () => void }) {
  // Simple SVG faces, 1 = very sad .. 5 = very happy. No emoji.
  const mouthPath = [
    'M14 30 Q20 24 26 30', // sad
    'M14 29 Q20 25 26 29',
    'M15 28 H25', // neutral
    'M14 27 Q20 31 26 27',
    'M14 25 Q20 33 26 25', // happy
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

export function LogTodaySheet(props: LogTodaySheetProps) {
  return (
    <Sheet open={props.open} onClose={props.onClose} title="Log today">
      <TodayForm
        existingLog={props.existingLog}
        onClose={props.onClose}
        onSaved={props.onSaved}
      />
    </Sheet>
  );
}

function TodayForm({
  onClose,
  onSaved,
  existingLog,
}: {
  onClose: () => void;
  onSaved?: () => void;
  existingLog?: DailyLog | null;
}) {
  const { pushToast } = useToast();
  const [steps, setSteps] = useState<number | null>(existingLog?.steps ?? null);
  const [water, setWater] = useState<number | null>(existingLog?.water_liters ?? null);
  const [sleep, setSleep] = useState<number | null>(existingLog?.sleep_hours ?? null);
  const [weight, setWeight] = useState<string>(
    existingLog?.weight_kg != null ? String(existingLog.weight_kg) : ''
  );
  const [mood, setMood] = useState<number | null>(existingLog?.mood ?? null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const previewPoints = useMemo(() => {
    const fake: DailyLog = {
      id: 'preview',
      person_id: 'a',
      log_date: getKarachiDateString(),
      steps,
      water_liters: water,
      sleep_hours: sleep,
      weight_kg: null,
      calories_burned: null,
      mood,
      notes: null,
      created_at: '',
      updated_at: '',
    };
    return calculateDailyPoints(fake, []).total;
  }, [steps, water, sleep, mood]);

  const save = async () => {
    if (saving || saved) return;
    const weightNum = weight.trim() ? Number(weight) : null;
    if (weightNum !== null && (Number.isNaN(weightNum) || weightNum < 20 || weightNum > 300)) {
      pushToast({ variant: 'error', title: 'Weight must be between 20 and 300 kg.' });
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/daily-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logDate: getKarachiDateString(),
          steps,
          water_liters: water,
          sleep_hours: sleep,
          weight_kg: weightNum,
          mood,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        pushToast({
          variant: 'error',
          title: data.error?.message ?? 'Could not save daily log.',
        });
        return;
      }
      setSaved(true);
      pushToast({ variant: 'success', title: 'Daily stats saved.' });
      onSaved?.();
      setTimeout(onClose, 900);
    } catch {
      pushToast({ variant: 'error', title: 'Network error. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-[12px] px-3.5 py-3 text-[17px] outline-none tabular-nums';
  const inputStyle: React.CSSProperties = {
    background: 'var(--bg-fill)',
    color: 'var(--text-primary)',
    border: '0.5px solid var(--separator)',
  };

  return (
    <div className="flex flex-col gap-4">
        <Stepper
          label="Steps"
          value={steps ?? 0}
          onChange={(v) => setSteps(v === 0 ? null : v)}
          min={0}
          max={100000}
          step={500}
          format={(v) => (v === 0 ? '—' : v.toLocaleString())}
        />
        <Stepper
          label="Water"
          value={water ?? 0}
          onChange={(v) => setWater(v === 0 ? null : v)}
          min={0}
          max={15}
          step={0.25}
          format={(v) => (v === 0 ? '—' : `${v} L`)}
        />
        <Stepper
          label="Sleep"
          value={sleep ?? 0}
          onChange={(v) => setSleep(v === 0 ? null : v)}
          min={0}
          max={24}
          step={0.5}
          format={(v) => (v === 0 ? '—' : `${v} h`)}
        />

        <div>
          <p className="mb-1.5 text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>
            Weight (kg, optional)
          </p>
          <input
            value={weight}
            onChange={(e) => setWeight(e.target.value.replace(/[^0-9.]/g, ''))}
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
              <MoodFace key={v} value={v} active={mood === v} onSelect={() => setMood(mood === v ? null : v)} />
            ))}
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

        <Button variant="primary" size="lg" onClick={save} disabled={saving || saved}>
          {saved ? 'Saved' : saving ? 'Saving…' : 'Save today'}
        </Button>
    </div>
  );
}
