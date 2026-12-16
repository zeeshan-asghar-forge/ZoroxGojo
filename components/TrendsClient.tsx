'use client';

import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, TrendingUp } from 'lucide-react';
import type { FitnessDataset } from '@/lib/data';
import { getRecentDateRange } from '@/lib/dates';
import { calculateDailyPoints } from '@/lib/scoring';
import type { DailyLog, Workout } from '@/lib/types';
import { useLiveDataset } from '@/hooks/useLiveDataset';
import { useTheme } from './ThemeProvider';

type RangeDays = 7 | 30 | 90;

interface TrendPoint {
  date: string;
  label: string;
  weightA: number | null;
  weightB: number | null;
  workoutA: number;
  workoutB: number;
  stepsA: number | null;
  stepsB: number | null;
  sleepA: number | null;
  sleepB: number | null;
  waterA: number;
  waterB: number;
  pointsA: number;
  pointsB: number;
}

function formatAxisDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-');
  return `${Number(m)}/${Number(d)}`;
}

function ChartCard({
  title,
  subtitle,
  hasData,
  children,
}: {
  title: string;
  subtitle: string;
  hasData: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="glass-card rounded-3xl p-5 sm:p-6">
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)]">{title}</h2>
          <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>
        </div>
      </div>

      {!hasData ? (
        <div className="glass-subtle flex h-56 flex-col items-center justify-center rounded-2xl px-4 text-center">
          <TrendingUp className="h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="mt-2 text-xs font-semibold text-[var(--text-secondary)]">
            No data recorded in this window yet.
          </p>
        </div>
      ) : (
        <div className="h-60 w-full min-w-0">{children}</div>
      )}
    </section>
  );
}

export function TrendsClient({ initialData }: { initialData: FitnessDataset }) {
  const { dataset } = useLiveDataset(initialData);
  const { theme } = useTheme();
  const [range, setRange] = useState<RangeDays>(30);

  const colorA = theme === 'dark' ? '#a3e635' : '#65a30d';
  const colorB = theme === 'dark' ? '#a78bfa' : '#7c3aed';
  const gridColor =
    theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const tickColor = theme === 'dark' ? '#8e97a8' : '#475569';

  const tooltipStyle: React.CSSProperties = {
    backgroundColor: theme === 'dark' ? 'rgba(14, 16, 22, 0.94)' : 'rgba(255, 255, 255, 0.96)',
    border: '1px solid var(--border-strong)',
    borderRadius: '14px',
    color: 'var(--text-primary)',
    fontSize: '12px',
    boxShadow: 'var(--shadow-card)',
  };

  const chartData = useMemo<TrendPoint[]>(() => {
    const dates = getRecentDateRange(range, new Date());
    const logMap = new Map<string, DailyLog>();
    for (const l of dataset.logs) {
      logMap.set(`${l.person_id}:${l.log_date}`, l);
    }

    const workoutMap = new Map<string, Workout[]>();
    for (const w of dataset.workouts) {
      const key = `${w.person_id}:${w.log_date}`;
      const list = workoutMap.get(key);
      if (list) list.push(w);
      else workoutMap.set(key, [w]);
    }

    return dates.map((date) => {
      const logA = logMap.get(`a:${date}`);
      const logB = logMap.get(`b:${date}`);
      const wkA = workoutMap.get(`a:${date}`) ?? [];
      const wkB = workoutMap.get(`b:${date}`) ?? [];
      const ptsA = calculateDailyPoints(logA, wkA);
      const ptsB = calculateDailyPoints(logB, wkB);

      return {
        date,
        label: formatAxisDate(date),
        weightA: logA?.weight_kg ?? null,
        weightB: logB?.weight_kg ?? null,
        workoutA: ptsA.workoutMinutes,
        workoutB: ptsB.workoutMinutes,
        stepsA: logA?.steps ?? null,
        stepsB: logB?.steps ?? null,
        sleepA: logA?.sleep_hours ?? null,
        sleepB: logB?.sleep_hours ?? null,
        waterA: logA?.water_liters ?? 0,
        waterB: logB?.water_liters ?? 0,
        pointsA: ptsA.total,
        pointsB: ptsB.total,
      };
    });
  }, [dataset.logs, dataset.workouts, range]);

  const nameA = dataset.profiles.a.display_name;
  const nameB = dataset.profiles.b.display_name;

  const hasPoints = chartData.some((d) => d.pointsA > 0 || d.pointsB > 0);
  const hasWeight = chartData.some((d) => d.weightA !== null || d.weightB !== null);
  const hasWorkout = chartData.some((d) => d.workoutA > 0 || d.workoutB > 0);
  const hasSteps = chartData.some((d) => d.stepsA !== null || d.stepsB !== null);
  const hasSleep = chartData.some((d) => d.sleepA !== null || d.sleepB !== null);
  const hasWater = chartData.some((d) => d.waterA > 0 || d.waterB > 0);

  return (
    <div className="space-y-5">
      <section className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-2xl"
            style={{ background: 'var(--accent-b-soft)', color: 'var(--accent-b-text)' }}
          >
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              Performance Trends
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Head-to-head trajectories in Asia/Karachi calendar days
            </p>
          </div>
        </div>

        <div
          role="group"
          aria-label="Trend time window"
          className="glass-subtle inline-flex rounded-2xl p-1"
        >
          {([7, 30, 90] as const).map((days) => {
            const active = range === days;
            return (
              <button
                key={days}
                type="button"
                onClick={() => setRange(days)}
                aria-pressed={active}
                className={`min-h-[40px] rounded-xl px-4 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'bg-[var(--bg-elevated-strong)] text-[var(--text-primary)] shadow-sm ring-1 ring-[var(--border-strong)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {days}D
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* 1. Daily Points */}
        <ChartCard
          title="Daily Points"
          subtitle="Total score earned per day (max 29)"
          hasData={hasPoints}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} minTickGap={16} />
              <YAxis domain={[0, 29]} tick={{ fill: tickColor, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="monotone"
                dataKey="pointsA"
                name={nameA}
                stroke={colorA}
                strokeWidth={2.5}
                dot={range <= 30 ? { r: 2.5 } : false}
              />
              <Line
                type="monotone"
                dataKey="pointsB"
                name={nameB}
                stroke={colorB}
                strokeWidth={2.5}
                dot={range <= 30 ? { r: 2.5 } : false}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 2. Weight */}
        <ChartCard
          title="Body Weight (kg)"
          subtitle="Connects across weigh-in gaps"
          hasData={hasWeight}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} minTickGap={16} />
              <YAxis domain={['auto', 'auto']} tick={{ fill: tickColor, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="monotone"
                dataKey="weightA"
                name={nameA}
                stroke={colorA}
                strokeWidth={2.5}
                connectNulls
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="weightB"
                name={nameB}
                stroke={colorB}
                strokeWidth={2.5}
                connectNulls
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 3. Workout Minutes */}
        <ChartCard
          title="Workout Minutes"
          subtitle="Sum of daily workout durations"
          hasData={hasWorkout}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} minTickGap={16} />
              <YAxis tick={{ fill: tickColor, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="workoutA" name={nameA} fill={colorA} radius={[4, 4, 0, 0]} />
              <Bar dataKey="workoutB" name={nameB} fill={colorB} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 4. Steps */}
        <ChartCard
          title="Daily Steps"
          subtitle="1 point per 1,000 steps (max 10)"
          hasData={hasSteps}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: -4, bottom: 0 }}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} minTickGap={16} />
              <YAxis tick={{ fill: tickColor, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="monotone"
                dataKey="stepsA"
                name={nameA}
                stroke={colorA}
                strokeWidth={2.5}
                connectNulls
                dot={range <= 30 ? { r: 2.5 } : false}
              />
              <Line
                type="monotone"
                dataKey="stepsB"
                name={nameB}
                stroke={colorB}
                strokeWidth={2.5}
                connectNulls
                dot={range <= 30 ? { r: 2.5 } : false}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 5. Sleep */}
        <ChartCard
          title="Sleep Hours"
          subtitle="7 – 9h shaded target earns 3 points"
          hasData={hasSleep}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
              <ReferenceArea
                y1={7}
                y2={9}
                fill={theme === 'dark' ? 'rgba(163, 230, 53, 0.08)' : 'rgba(101, 163, 13, 0.09)'}
              />
              <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} minTickGap={16} />
              <YAxis domain={[0, 12]} tick={{ fill: tickColor, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="monotone"
                dataKey="sleepA"
                name={nameA}
                stroke={colorA}
                strokeWidth={2.5}
                connectNulls
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="sleepB"
                name={nameB}
                stroke={colorB}
                strokeWidth={2.5}
                connectNulls
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        {/* 6. Water */}
        <ChartCard
          title="Water Intake (L)"
          subtitle="1 point per 0.5 L (max 6)"
          hasData={hasWater}
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 11 }} minTickGap={16} />
              <YAxis tick={{ fill: tickColor, fontSize: 11 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="waterA" name={nameA} fill={colorA} radius={[4, 4, 0, 0]} />
              <Bar dataKey="waterB" name={nameB} fill={colorB} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
}
