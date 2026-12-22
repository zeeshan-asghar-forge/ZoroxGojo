'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Minus, Plus } from 'lucide-react';

interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  format?: (v: number) => string;
}

/** Large +/- stepper with 44px+ touch targets. */
export function Stepper({
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  label,
  format,
}: StepperProps) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const btn =
    'flex h-11 w-11 items-center justify-center rounded-full transition active:scale-90 disabled:opacity-30';

  return (
    <div className="flex items-center gap-3">
      {label && (
        <span className="flex-1 text-[15px] font-medium" style={{ color: 'var(--text-primary)' }}>
          {label}
        </span>
      )}
      {!label && <span className="flex-1" />}
      <div className="flex items-center gap-1">
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          aria-label={`Decrease ${label ?? 'value'}`}
          disabled={value <= min}
          onClick={() => onChange(clamp(value - step))}
          className={btn}
          style={{ background: 'var(--bg-fill)', color: 'var(--text-primary)' }}
        >
          <Minus className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
        </motion.button>
        <span
          className="tabular-nums w-16 text-center text-[17px] font-semibold"
          style={{ color: 'var(--text-primary)' }}
          aria-live="polite"
        >
          {format ? format(value) : value}
        </span>
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          aria-label={`Increase ${label ?? 'value'}`}
          disabled={value >= max}
          onClick={() => onChange(clamp(value + step))}
          className={btn}
          style={{ background: 'var(--bg-fill)', color: 'var(--text-primary)' }}
        >
          <Plus className="h-4.5 w-4.5" strokeWidth={1.75} aria-hidden="true" />
        </motion.button>
      </div>
    </div>
  );
}
