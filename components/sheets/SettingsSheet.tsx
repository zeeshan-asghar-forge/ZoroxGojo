'use client';

import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { Stepper } from '../ui/Stepper';
import { PushSettings } from '../PushSettings';
import { useTheme } from '../ThemeProvider';
import { useSession } from '../SessionContext';
import { useToast } from '../ToastProvider';
import type { PersonId, Profile } from '@/lib/types';

interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  personId: PersonId | null;
  profile?: Profile;
}

const THEME_OPTIONS = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
] as const;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span className="text-[15px]" style={{ color: 'var(--text-primary)' }}>
        {label}
      </span>
      {children}
    </div>
  );
}

export function SettingsSheet({ open, onClose, personId, profile }: SettingsSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Settings">
      <SettingsForm personId={personId} profile={profile} onClose={onClose} />
    </Sheet>
  );
}

function SettingsForm({
  personId,
  profile,
  onClose,
}: {
  personId: PersonId | null;
  profile?: Profile;
  onClose: () => void;
}) {
  const { preference, setPreference } = useTheme();
  const { setPersonId } = useSession();
  const { pushToast } = useToast();

  const [steps, setSteps] = useState(profile?.goal_steps ?? 10000);
  const [water, setWater] = useState(profile?.goal_water_l ?? 3);
  const [sleep, setSleep] = useState(profile?.goal_sleep_h ?? 8);
  const [workout, setWorkout] = useState(profile?.goal_workout_min ?? 45);
  const [notifyActivity, setNotifyActivity] = useState(profile?.notify_activity !== false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const dirty =
    profile &&
    (steps !== profile.goal_steps ||
      water !== profile.goal_water_l ||
      sleep !== profile.goal_sleep_h ||
      workout !== profile.goal_workout_min ||
      notifyActivity !== (profile.notify_activity !== false));

  const save = async () => {
    if (!personId || saving) return;
    setSaving(true);
    try {
      const goalsRes = await fetch('/api/profile/goals', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal_steps: steps,
          goal_water_l: water,
          goal_sleep_h: sleep,
          goal_workout_min: workout,
        }),
      });
      if (!goalsRes.ok) {
        const d = (await goalsRes.json().catch(() => ({}))) as { error?: { message?: string } };
        pushToast({ variant: 'error', title: d.error?.message ?? 'Could not save goals.' });
        return;
      }
      const prefRes = await fetch('/api/profile/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notify_activity: notifyActivity }),
      });
      if (!prefRes.ok) {
        pushToast({ variant: 'error', title: 'Goals saved, but notification preference failed.' });
        return;
      }
      setSavedAt(Date.now());
      pushToast({ variant: 'success', title: 'Settings saved.' });
      window.dispatchEvent(new Event('zxg-auth-changed'));
    } catch {
      pushToast({ variant: 'error', title: 'Network error. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setPersonId(null);
    window.dispatchEvent(new Event('zxg-auth-changed'));
    pushToast({ variant: 'info', title: 'Signed out.' });
    onClose();
  };

  return (
    <div className="flex flex-col gap-4">
      {!personId ? (
        <p className="py-6 text-center text-[15px]" style={{ color: 'var(--text-secondary)' }}>
          Sign in with your PIN to change goals and preferences.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {/* Appearance */}
          <section>
            <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
              Appearance
            </h3>
            <SegmentedControl
              ariaLabel="Theme"
              options={THEME_OPTIONS}
              value={preference}
              onChange={setPreference}
            />
          </section>

          {/* Goals */}
          <section>
            <h3 className="mb-1 text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
              Daily goals
            </h3>
            <div className="divide-y" style={{ borderColor: 'var(--separator)' }}>
              <Row label="Steps">
                <Stepper value={steps} onChange={setSteps} min={1000} max={100000} step={500} format={(v) => v.toLocaleString()} />
              </Row>
              <Row label="Water">
                <Stepper value={water} onChange={setWater} min={0.5} max={15} step={0.25} format={(v) => `${v} L`} />
              </Row>
              <Row label="Sleep">
                <Stepper value={sleep} onChange={setSleep} min={1} max={24} step={0.5} format={(v) => `${v} h`} />
              </Row>
              <Row label="Workout">
                <Stepper value={workout} onChange={setWorkout} min={5} max={600} step={5} format={(v) => `${v} min`} />
              </Row>
            </div>
          </section>

          {/* Notifications */}
          <section>
            <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
              Notifications
            </h3>
            <div className="mb-3">
              <Row label="Notify when friend logs">
                <button
                  type="button"
                  role="switch"
                  aria-checked={notifyActivity}
                  onClick={() => setNotifyActivity((v) => !v)}
                  className="relative h-[31px] w-[51px] rounded-full transition-colors"
                  style={{ background: notifyActivity ? 'var(--accent-ui)' : 'var(--bg-fill-strong)' }}
                >
                  <span
                    className="absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow transition-all"
                    style={{ left: notifyActivity ? 22 : 2 }}
                  />
                </button>
              </Row>
            </div>
            <PushSettings />
          </section>

          <Button variant="primary" onClick={save} disabled={saving || !dirty}>
            {saving ? 'Saving…' : savedAt ? 'Saved' : 'Save settings'}
          </Button>

          <Button variant="destructive" onClick={signOut}>
            <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Sign out
          </Button>
        </div>
      )}

      {/* Help */}
      <section>
        <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
          Help
        </h3>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('zxg-open-howto'))}
          className="flex min-h-[44px] w-full items-center justify-between rounded-[var(--radius-input)] px-3 text-[15px] font-medium transition active:scale-[0.99]"
          style={{ background: 'var(--bg-fill)', color: 'var(--text-primary)' }}
        >
          How it works
          <span aria-hidden="true" style={{ color: 'var(--text-tertiary)' }}>›</span>
        </button>
      </section>
    </div>
  );
}
