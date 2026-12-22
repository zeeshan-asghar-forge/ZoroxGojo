'use client';

import React from 'react';
import { motion } from 'framer-motion';

interface SegmentedControlProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
}

/** iOS-style segmented control with a sliding indicator. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentedControlProps<T>) {
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="relative flex rounded-[10px] p-[2px]"
      style={{ background: 'var(--bg-fill)' }}
    >
      <motion.div
        className="absolute inset-y-[2px] rounded-[8px]"
        style={{ background: 'var(--bg-card)', boxShadow: 'var(--shadow-card)' }}
        initial={false}
        animate={{
          left: `calc(${(index / options.length) * 100}% + 2px)`,
          width: `calc(${100 / options.length}% - 4px)`,
        }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      />
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className="relative z-10 min-h-[32px] flex-1 rounded-[8px] px-3 text-[13px] font-medium transition-colors"
            style={{ color: active ? 'var(--text-primary)' : 'var(--text-secondary)' }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
