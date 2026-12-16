'use client';

import React, { useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import type { Profile } from '@/lib/types';
import { useToast } from './ToastProvider';

export function GoalEditorModal({
  profile,
  onUpdated,
}: {
  profile: Profile;
  onUpdated: (updated: Profile) => void;
}) {
  const { pushToast } = useToast();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [goalSteps, setGoalSteps] = useState(String(profile.goal_steps));
  const [goalWater, setGoalWater] = useState(String(profile.goal_water_l));
  const [goalSleep, setGoalSleep] = useState(String(profile.goal_sleep_h));
  const [goalWorkout, setGoalWorkout] = useState(String(profile.goal_workout_min));

  const openModal = () => {
    setGoalSteps(String(profile.goal_steps));
    setGoalWater(String(profile.goal_water_l));
    setGoalSleep(String(profile.goal_sleep_h));
    setGoalWorkout(String(profile.goal_workout_min));
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/profile/goals', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal_steps: Number(goalSteps),
          goal_water_l: Number(goalWater),
          goal_sleep_h: Number(goalSleep),
          goal_workout_min: Number(goalWorkout),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        pushToast({
          variant: 'error',
          title: 'Could not update goals',
          description: json.error?.message ?? 'Check values and try again.',
        });
        return;
      }
      onUpdated(json.profile as Profile);
      setOpen(false);
      pushToast({
        variant: 'success',
        title: 'Daily goals updated',
        description: `${profile.display_name}'s rings now reflect your new targets.`,
      });
    } catch {
      pushToast({
        variant: 'error',
        title: 'Network error',
        description: 'Failed to save goal settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Edit Goals</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="goal-modal-title"
        >
          <div className="glass-card w-full max-w-md rounded-3xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  id="goal-modal-title"
                  className="text-lg font-bold text-[var(--text-primary)]"
                >
                  {profile.display_name}&apos;s Daily Goals
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Progress rings on the dashboard scale against these targets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close goal settings"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="goal-steps"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Daily Steps Goal (1,000 – 100,000)
                </label>
                <input
                  id="goal-steps"
                  type="number"
                  min={1000}
                  max={100000}
                  step={500}
                  required
                  value={goalSteps}
                  onChange={(e) => setGoalSteps(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="goal-water"
                    className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Water (L)
                  </label>
                  <input
                    id="goal-water"
                    type="number"
                    min={0.5}
                    max={15}
                    step={0.25}
                    required
                    value={goalWater}
                    onChange={(e) => setGoalWater(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="goal-sleep"
                    className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Sleep (h)
                  </label>
                  <input
                    id="goal-sleep"
                    type="number"
                    min={1}
                    max={24}
                    step={0.5}
                    required
                    value={goalSleep}
                    onChange={(e) => setGoalSleep(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="goal-workout"
                    className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    Workout (min)
                  </label>
                  <input
                    id="goal-workout"
                    type="number"
                    min={5}
                    max={600}
                    step={5}
                    required
                    value={goalWorkout}
                    onChange={(e) => setGoalWorkout(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[var(--border-glass)] px-4 py-2 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] rounded-xl px-5 py-2 text-sm font-bold text-slate-950 transition disabled:opacity-60"
                  style={{ background: 'var(--accent-a-fill)' }}
                >
                  {saving ? 'Saving...' : 'Save Goals'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
