'use client';

import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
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

const COLOR_A = '#FF9F0A';
const COLOR_B = '#0A84FF';

function LegendChip({ color, name }: { color: string; name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
      <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden="true" />
      {name}
    </span>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  names,
  unit,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number | null; color?: string; dataKey?: string | number }[];
  label?: string;
  names: Record<string, string>;
  unit?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const seen = new Set<string>();
  const rows = payload.filter((p) => {
    const key = String(p.dataKey ?? p.name);
    if (p.value === null || p.value === undefined || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (rows.length === 0) return null;
  return (
    <div
      className="rounded-[12px] px-3 py-2"
      style={{
        background: 'var(--bg-raised)',
        border: '0.5px solid var(--separator)',
        boxShadow: 'var(--shadow-raised)',
        minWidth: '140px',
      }}
    >
      <p className="mb-1 text-[11px] font-semibold" style={{ color: 'var(--text-tertiary)' }}>
        {label}
      </p>
      {rows.map((p) => (
        <p key={String(p.dataKey ?? p.name)} className="flex items-center justify-between gap-4 text-[13px] font-medium tabular-nums">
          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <span className="h-2 w-2 rounded-full" style={{ background: p.color ?? 'var(--accent-ui)' }} aria-hidden="true" />
            {names[String(p.dataKey ?? p.name)] ?? p.name}
          </span>
          <span style={{ color: 'var(--text-primary)' }}>
            {p.value}
            {unit ? ` ${unit}` : ''}
          </span>
        </p>
      ))}
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  hasData,
  legendA,
  legendB,
  children,
}: {
  title: string;
  subtitle: string;
  hasData: boolean;
  legendA: string;
  legendB: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className="rounded-[var(--radius-card)] p-4 sm:p-5"
      style={{ background: 'var(--bg-card)', border: '0.5px solid var(--separator)', boxShadow: 'var(--shadow-card)' }}
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>{title}</h2>
          <p className="text-[12px]" style={{ color: 'var(--text-tertiary)' }}>{subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          <LegendChip color={COLOR_A} name={legendA} />
          <LegendChip color={COLOR_B} name={legendB} />
        </div>
      </div>

      {!hasData ? (
        <div
          className="flex h-52 flex-col items-center justify-center rounded-[var(--radius-input)] px-4 text-center"
          style={{ background: 'var(--bg-fill)' }}
        >
          <TrendingUp className="h-6 w-6" style={{ color: 'var(--text-tertiary)' }} aria-hidden="true" />
          <p className="mt-2 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            No data recorded in this window yet.
          </p>
        </div>
      ) : (
        <div className="h-56 w-full min-w-0">{children}</div>
      )}
    </section>
  );
}

function AreaSeries({
  dataKey,
  name,
  color,
  connectNulls = false,
  showDot = false,
}: {
  dataKey: string;
  name: string;
  color: string;
  connectNulls?: boolean;
  showDot?: boolean;
}) {
  return (
    <Area
      type="monotone"
      dataKey={dataKey}
      name={name}
      stroke={color}
      strokeWidth={2}
      fill={color}
      fillOpacity={0.1}
      connectNulls={connectNulls}
      dot={showDot ? { r: 2.5, fill: color, strokeWidth: 0 } : false}
      activeDot={{ r: 4, fill: color, strokeWidth: 0 }}
    />
  );
}

export function TrendsClient({ initialData }: { initialData: FitnessDataset }) {
  const { dataset } = useLiveDataset(initialData);
  const { resolved: theme } = useTheme();
  const [range, setRange] = useState<RangeDays>(30);

  const gridColor = theme === 'dark' ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)';
  const tickColor = 'var(--text-tertiary)';
  const axisTick = { fill: tickColor, fontSize: 11 };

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
  const names = { pointsA: nameA, pointsB: nameB, weightA: nameA, weightB: nameB, workoutA: nameA, workoutB: nameB, stepsA: nameA, stepsB: nameB, sleepA: nameA, sleepB: nameB, waterA: nameA, waterB: nameB };

  const hasPoints = chartData.some((d) => d.pointsA > 0 || d.pointsB > 0);
  const hasWeight = chartData.some((d) => d.weightA !== null || d.weightB !== null);
  const hasWorkout = chartData.some((d) => d.workoutA > 0 || d.workoutB > 0);
  const hasSteps = chartData.some((d) => d.stepsA !== null || d.stepsB !== null);
  const hasSleep = chartData.some((d) => d.sleepA !== null || d.sleepB !== null);
  const hasWater = chartData.some((d) => d.waterA > 0 || d.waterB > 0);

  const areaMargin = { top: 8, right: 8, left: -12, bottom: 0 };
  const barMargin = { top: 8, right: 8, left: -12, bottom: 0 };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-end">
        <div
          role="group"
          aria-label="Trend time window"
          className="inline-flex rounded-[var(--radius-button)] p-1"
          style={{ background: 'var(--bg-fill)' }}
        >
          {([7, 30, 90] as const).map((days) => {
            const active = range === days;
            return (
              <button
                key={days}
                type="button"
                onClick={() => setRange(days)}
                aria-pressed={active}
                className="min-h-[32px] rounded-[10px] px-3.5 py-1 text-[13px] font-semibold transition"
                style={{
                  background: active ? 'var(--bg-card)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  boxShadow: active ? 'var(--shadow-card)' : 'none',
                }}
              >
                {days}D
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Daily points" subtitle="Total score per day (max 29)" hasData={hasPoints} legendA={nameA} legendB={nameB}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={chartData} margin={areaMargin}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={axisTick} minTickGap={16} tickLine={false} axisLine={false} />
              <YAxis domain={[0, 29]} tick={axisTick} tickLine={false} axisLine={false} width={36} />
              <Tooltip content={<ChartTooltip names={names} />} cursor={{ stroke: 'var(--separator)' }} />
              <AreaSeries dataKey="pointsA" name={nameA} color={COLOR_A} showDot={range <= 30} />
              <AreaSeries dataKey="pointsB" name={nameB} color={COLOR_B} showDot={range <= 30} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Body weight" subtitle="Connects across weigh-in gaps (kg)" hasData={hasWeight} legendA={nameA} legendB={nameB}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={chartData} margin={areaMargin}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={axisTick} minTickGap={16} tickLine={false} axisLine={false} />
              <YAxis domain={['auto', 'auto']} tick={axisTick} tickLine={false} axisLine={false} width={40} />
              <Tooltip content={<ChartTooltip names={names} unit="kg" />} cursor={{ stroke: 'var(--separator)' }} />
              <AreaSeries dataKey="weightA" name={nameA} color={COLOR_A} connectNulls showDot />
              <AreaSeries dataKey="weightB" name={nameB} color={COLOR_B} connectNulls showDot />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Workout minutes" subtitle="Sum of daily workout durations" hasData={hasWorkout} legendA={nameA} legendB={nameB}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={chartData} margin={barMargin} barGap={2}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={axisTick} minTickGap={16} tickLine={false} axisLine={false} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} width={32} />
              <Tooltip content={<ChartTooltip names={names} unit="min" />} cursor={{ fill: 'var(--bg-fill)' }} />
              <Bar dataKey="workoutA" name={nameA} fill={COLOR_A} fillOpacity={0.85} radius={[5, 5, 2, 2]} maxBarSize={14} />
              <Bar dataKey="workoutB" name={nameB} fill={COLOR_B} fillOpacity={0.85} radius={[5, 5, 2, 2]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Daily steps" subtitle="1 point per 1,000 steps (max 10)" hasData={hasSteps} legendA={nameA} legendB={nameB}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={chartData} margin={areaMargin}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={axisTick} minTickGap={16} tickLine={false} axisLine={false} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
              <Tooltip content={<ChartTooltip names={names} />} cursor={{ stroke: 'var(--separator)' }} />
              <AreaSeries dataKey="stepsA" name={nameA} color={COLOR_A} connectNulls showDot={range <= 30} />
              <AreaSeries dataKey="stepsB" name={nameB} color={COLOR_B} connectNulls showDot={range <= 30} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Sleep hours" subtitle="7–9h target earns 3 points" hasData={hasSleep} legendA={nameA} legendB={nameB}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={chartData} margin={areaMargin}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
              <ReferenceArea y1={7} y2={9} fill={theme === 'dark' ? 'rgba(255,159,10,0.07)' : 'rgba(255,159,10,0.09)'} />
              <XAxis dataKey="label" tick={axisTick} minTickGap={16} tickLine={false} axisLine={false} />
              <YAxis domain={[0, 12]} tick={axisTick} tickLine={false} axisLine={false} width={28} />
              <Tooltip content={<ChartTooltip names={names} unit="h" />} cursor={{ stroke: 'var(--separator)' }} />
              <AreaSeries dataKey="sleepA" name={nameA} color={COLOR_A} connectNulls showDot />
              <AreaSeries dataKey="sleepB" name={nameB} color={COLOR_B} connectNulls showDot />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Water intake" subtitle="1 point per 0.5 L (max 6)" hasData={hasWater} legendA={nameA} legendB={nameB}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={chartData} margin={barMargin} barGap={2}>
              <CartesianGrid stroke={gridColor} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={axisTick} minTickGap={16} tickLine={false} axisLine={false} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} width={32} />
              <Tooltip content={<ChartTooltip names={names} unit="L" />} cursor={{ fill: 'var(--bg-fill)' }} />
              <Bar dataKey="waterA" name={nameA} fill={COLOR_A} fillOpacity={0.85} radius={[5, 5, 2, 2]} maxBarSize={14} />
              <Bar dataKey="waterB" name={nameB} fill={COLOR_B} fillOpacity={0.85} radius={[5, 5, 2, 2]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </div>
  );
}
