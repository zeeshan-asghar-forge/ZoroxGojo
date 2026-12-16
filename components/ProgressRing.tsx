'use client';

import React from 'react';
import { motion } from 'framer-motion';

export function ProgressRing({
  value,
  goal,
  label,
  valueText,
  accentVar,
  size = 86,
  strokeWidth = 7,
}: {
  value: number;
  goal: number;
  label: string;
  valueText: string;
  accentVar: 'a' | 'b';
  size?: number;
  strokeWidth?: number;
}) {
  const safeGoal = goal > 0 ? goal : 1;
  const pct = Math.min(1, Math.max(0, value / safeGoal));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);
  const strokeColor =
    accentVar === 'a' ? 'var(--accent-a-fill)' : 'var(--accent-b-fill)';
  const textColor =
    accentVar === 'a' ? 'var(--accent-a-text)' : 'var(--accent-b-text)';

  return (
    <div className="flex flex-col items-center gap-1.5 text-center">
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={`${label}: ${valueText} (${Math.round(pct * 100)}% of goal)`}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border-glass)"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center px-1">
          <span
            className="tabular-nums text-xs font-bold leading-tight"
            style={{ color: pct >= 1 ? textColor : 'var(--text-primary)' }}
          >
            {Math.round(pct * 100)}%
          </span>
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          {label}
        </p>
        <p className="tabular-nums text-xs font-semibold text-[var(--text-primary)]">
          {valueText}
        </p>
      </div>
    </div>
  );
}
