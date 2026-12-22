'use client';

import React from 'react';
import { Swords, TrendingUp, Users } from 'lucide-react';
import { Sheet } from '../ui/Sheet';
import { Button } from '../ui/Button';

const STEPS = [
  {
    icon: Users,
    title: 'Two players, one scoreboard',
    body: 'ZoroxGojo is a private fitness duel between two people. Log your day, challenge your friend, and race to the top of the weekly board.',
  },
  {
    icon: TrendingUp,
    title: 'Points for showing up',
    body: 'Steps, water, sleep, workouts, and weight add up to a daily score out of 29. Consistent weeks earn bonuses, and every Sunday the week locks with a winner.',
  },
  {
    icon: Swords,
    title: 'Challenges decide bragging rights',
    body: 'Send a workout prescription — sets, reps, and a time limit. First to finish every set wins. Wins add a challenge bonus to your weekly score.',
  },
] as const;

export function HowItWorksSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="How it works">
      <div className="flex flex-col gap-5">
        {STEPS.map((step, i) => (
          <div key={step.title} className="flex gap-3.5">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
              style={{ background: 'var(--bg-fill)', color: 'var(--accent-ui)' }}
              aria-hidden="true"
            >
              <step.icon className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-tertiary)' }}>
                Step {i + 1}
              </p>
              <p className="text-[16px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {step.title}
              </p>
              <p className="mt-1 text-[14px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                {step.body}
              </p>
            </div>
          </div>
        ))}
        <Button variant="primary" onClick={onClose}>
          Got it
        </Button>
      </div>
    </Sheet>
  );
}
