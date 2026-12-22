'use client';

import React, { useMemo, useState } from 'react';
import { CalendarDays, Download, Filter, Search } from 'lucide-react';
import type { FitnessDataset } from '@/lib/data';
import { addDaysToDateString, formatShortDate, getWeekDays } from '@/lib/dates';
import { calculateDailyPoints } from '@/lib/scoring';
import type { DailyLog, PersonId, Workout } from '@/lib/types';
import { useLiveDataset } from '@/hooks/useLiveDataset';

interface HistoryRow {
  id: string;
  date: string;
  personId: PersonId;
  personName: string;
  entryType: 'Daily Log' | 'Workout';
  points: number | null;
  steps: number | null;
  water_liters: number | null;
  sleep_hours: number | null;
  weight_kg: number | null;
  calories: number | null;
  mood: number | null;
  workoutType: string | null;
  workoutDuration: number | null;
  workoutIntensity: number | null;
  note: string | null;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function PersonHeatmap({
  personId,
  name,
  currentWeekStart,
  todayStr,
  logs,
  workouts,
}: {
  personId: PersonId;
  name: string;
  currentWeekStart: string;
  todayStr: string;
  logs: readonly DailyLog[];
  workouts: readonly Workout[];
}) {
  const [selectedCell, setSelectedCell] = useState<{
    date: string;
    points: number;
    logged: boolean;
  } | null>(null);

  const isA = personId === 'a';
  const baseColor = isA ? '255, 159, 10' : '10, 132, 255';
  const accentText = isA ? 'var(--accent-a-text)' : 'var(--accent-b-text)';

  const weeks = useMemo(() => {
    const logMap = new Map<string, DailyLog>();
    for (const l of logs) {
      if (l.person_id === personId) logMap.set(l.log_date, l);
    }
    const workoutMap = new Map<string, Workout[]>();
    for (const w of workouts) {
      if (w.person_id === personId) {
        const list = workoutMap.get(w.log_date);
        if (list) list.push(w);
        else workoutMap.set(w.log_date, [w]);
      }
    }

    const startMonday = addDaysToDateString(currentWeekStart, -11 * 7);
    return Array.from({ length: 12 }, (_, weekIdx) => {
      const wkStart = addDaysToDateString(startMonday, weekIdx * 7);
      return getWeekDays(wkStart).map((date) => {
        const breakdown = calculateDailyPoints(
          logMap.get(date),
          workoutMap.get(date) ?? []
        );
        return {
          date,
          points: breakdown.total,
          logged: breakdown.logged,
          future: date > todayStr,
        };
      });
    });
  }, [currentWeekStart, logs, personId, todayStr, workouts]);

  const getCellStyle = (points: number, logged: boolean, future: boolean) => {
    if (future) {
      return {
        background: 'transparent',
        border: '1px dashed var(--border-glass)',
      };
    }
    if (!logged) {
      return {
        background: 'var(--bg-subtle)',
        border: '1px solid var(--border-glass)',
      };
    }
    if (points === 0) {
      return {
        background: `rgba(${baseColor}, 0.2)`,
        border: `1px solid rgba(${baseColor}, 0.35)`,
      };
    }
    const alpha =
      points >= 22 ? 0.95 : points >= 15 ? 0.72 : points >= 8 ? 0.5 : 0.32;
    return {
      background: `rgba(${baseColor}, ${alpha})`,
      border: `1px solid rgba(${baseColor}, 0.55)`,
    };
  };

  const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  return (
    <section className="glass-card rounded-[20px] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-full"
            style={{ background: isA ? 'var(--accent-a-fill)' : 'var(--accent-b-fill)' }}
          />
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            {name} — Last 12 Weeks
          </h2>
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <span>Less</span>
          {[0.18, 0.35, 0.55, 0.78, 0.95].map((a) => (
            <span
              key={a}
              className="h-3 w-3 rounded-[4px]"
              style={{ background: `rgba(${baseColor}, ${a})` }}
            />
          ))}
          <span>More</span>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto pb-1">
        <div className="inline-flex gap-1.5">
          <div className="grid grid-rows-7 gap-1.5 pr-1 text-[10px] font-semibold text-[var(--text-muted)]">
            {dayLabels.map((lbl, idx) => (
              <span key={idx} className="flex h-4 w-3 items-center justify-center sm:h-5">
                {idx % 2 === 0 ? lbl : ''}
              </span>
            ))}
          </div>

          <div className="grid grid-flow-col gap-1.5">
            {weeks.map((wk, wIdx) => (
              <div key={wIdx} className="grid grid-rows-7 gap-1.5">
                {wk.map((cell) => (
                  <button
                    key={cell.date}
                    type="button"
                    disabled={cell.future}
                    onClick={() =>
                      setSelectedCell({
                        date: cell.date,
                        points: cell.points,
                        logged: cell.logged,
                      })
                    }
                    onMouseEnter={() =>
                      setSelectedCell({
                        date: cell.date,
                        points: cell.points,
                        logged: cell.logged,
                      })
                    }
                    aria-label={`${formatShortDate(cell.date)}: ${
                      cell.future
                        ? 'upcoming'
                        : cell.logged
                          ? `${cell.points} points`
                          : 'not logged'
                    }`}
                    className="h-4 w-4 rounded-[5px] transition hover:scale-110 disabled:opacity-40 sm:h-5 sm:w-5"
                    style={getCellStyle(cell.points, cell.logged, cell.future)}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="mt-3 min-h-[18px] text-xs text-[var(--text-secondary)]">
        {selectedCell ? (
          <>
            <strong className="text-[var(--text-primary)]">
              {formatShortDate(selectedCell.date)}:
            </strong>{' '}
            {selectedCell.logged ? (
              <span className="tabular-nums font-bold" style={{ color: accentText }}>
                {selectedCell.points} pts
              </span>
            ) : (
              'Not logged'
            )}
          </>
        ) : (
          'Tap or hover any square to inspect that day’s points.'
        )}
      </p>
    </section>
  );
}

export function HistoryClient({ initialData }: { initialData: FitnessDataset }) {
  const { dataset } = useLiveDataset(initialData);
  const { profiles, logs, workouts, currentWeekStart, todayStr } = dataset;

  const [personFilter, setPersonFilter] = useState<'all' | PersonId>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'Daily Log' | 'Workout'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [query, setQuery] = useState('');

  const allRows = useMemo<HistoryRow[]>(() => {
    const workoutMap = new Map<string, Workout[]>();
    for (const w of workouts) {
      const key = `${w.person_id}:${w.log_date}`;
      const list = workoutMap.get(key);
      if (list) list.push(w);
      else workoutMap.set(key, [w]);
    }

    const rows: HistoryRow[] = [];

    for (const l of logs) {
      const dayWorkouts = workoutMap.get(`${l.person_id}:${l.log_date}`) ?? [];
      const breakdown = calculateDailyPoints(l, dayWorkouts);
      if (!breakdown.logged && !l.notes) continue;

      rows.push({
        id: `log-${l.id}`,
        date: l.log_date,
        personId: l.person_id,
        personName: profiles[l.person_id].display_name,
        entryType: 'Daily Log',
        points: breakdown.total,
        steps: l.steps,
        water_liters: l.water_liters,
        sleep_hours: l.sleep_hours,
        weight_kg: l.weight_kg,
        calories: l.calories_burned,
        mood: l.mood,
        workoutType: null,
        workoutDuration: null,
        workoutIntensity: null,
        note: l.notes,
      });
    }

    for (const w of workouts) {
      rows.push({
        id: `workout-${w.id}`,
        date: w.log_date,
        personId: w.person_id,
        personName: profiles[w.person_id].display_name,
        entryType: 'Workout',
        points: null,
        steps: null,
        water_liters: null,
        sleep_hours: null,
        weight_kg: null,
        calories: w.calories,
        mood: null,
        workoutType: w.type,
        workoutDuration: w.duration_min,
        workoutIntensity: w.intensity,
        note: w.note,
      });
    }

    rows.sort((a, b) => {
      if (a.date !== b.date) return a.date > b.date ? -1 : 1;
      return a.entryType === 'Workout' && b.entryType === 'Daily Log' ? -1 : 1;
    });

    return rows;
  }, [logs, profiles, workouts]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows.filter((row) => {
      if (personFilter !== 'all' && row.personId !== personFilter) return false;
      if (typeFilter !== 'all' && row.entryType !== typeFilter) return false;
      if (startDate && row.date < startDate) return false;
      if (endDate && row.date > endDate) return false;
      if (q) {
        const hay = `${row.personName} ${row.entryType} ${row.workoutType ?? ''} ${row.note ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRows, endDate, personFilter, query, startDate, typeFilter]);

  const handleExportCsv = () => {
    const headers = [
      'date',
      'person',
      'entry_type',
      'daily_points',
      'steps',
      'water_liters',
      'sleep_hours',
      'weight_kg',
      'calories',
      'mood',
      'workout_type',
      'workout_duration_min',
      'workout_intensity',
      'note',
    ];

    const lines = [
      headers.join(','),
      ...filteredRows.map((r) =>
        [
          r.date,
          r.personName,
          r.entryType,
          r.points,
          r.steps,
          r.water_liters,
          r.sleep_hours,
          r.weight_kg,
          r.calories,
          r.mood,
          r.workoutType,
          r.workoutDuration,
          r.workoutIntensity,
          r.note,
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `zoroxgojo-history-${todayStr}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <section className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
        <div className="flex items-center gap-3">
          <span
            className="flex h-10 w-10 items-center justify-center rounded-2xl"
            style={{ background: 'var(--accent-a-soft)', color: 'var(--accent-a-text)' }}
          >
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              Activity History
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              12-week consistency heatmaps and exportable logbook
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredRows.length === 0}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
          style={{ background: 'var(--accent-a-fill)' }}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Export CSV ({filteredRows.length})</span>
        </button>
      </section>

      {/* 12-week Heatmaps */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <PersonHeatmap
          personId="a"
          name={profiles.a.display_name}
          currentWeekStart={currentWeekStart}
          todayStr={todayStr}
          logs={logs}
          workouts={workouts}
        />
        <PersonHeatmap
          personId="b"
          name={profiles.b.display_name}
          currentWeekStart={currentWeekStart}
          todayStr={todayStr}
          logs={logs}
          workouts={workouts}
        />
      </div>

      {/* Filters & Table */}
      <section className="glass-card rounded-[20px] p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 id="history-table-heading" className="text-base font-bold text-[var(--text-primary)]">
            All Entries ({filteredRows.length})
          </h2>
        </div>

        <search className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="filter-person" className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Person
            </label>
            <select
              id="filter-person"
              value={personFilter}
              onChange={(e) => setPersonFilter(e.target.value as 'all' | PersonId)}
              className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-elevated-strong)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="all">Both Players</option>
              <option value="a">{profiles.a.display_name}</option>
              <option value="b">{profiles.b.display_name}</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-type" className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Entry Type
            </label>
            <select
              id="filter-type"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as 'all' | 'Daily Log' | 'Workout')
              }
              className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-elevated-strong)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              <option value="all">All Entries</option>
              <option value="Daily Log">Daily Logs</option>
              <option value="Workout">Workouts</option>
            </select>
          </div>

          <div>
            <label htmlFor="filter-start" className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              From Date
            </label>
            <input
              id="filter-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label htmlFor="filter-end" className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              To Date
            </label>
            <input
              id="filter-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label htmlFor="filter-query" className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              Search
            </label>
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
              <input
                id="filter-query"
                type="search"
                placeholder="Workout or note..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-glass)] bg-[var(--bg-subtle)] py-2 pr-3 pl-9 text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>
        </search>

        {filteredRows.length === 0 ? (
          <div className="glass-subtle mt-5 rounded-2xl p-8 text-center">
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              No matching entries
            </p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Try widening your date range or clearing filters.
            </p>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="history-table-heading"
            className="table-scroll-region mt-5 max-h-[540px]"
          >
            <table className="responsive-data-table w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-[var(--bg-elevated-strong)] text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <tr className="border-b border-[var(--border-glass)]">
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Player</th>
                  <th className="px-3 py-3">Type</th>
                  <th className="px-3 py-3">Summary</th>
                  <th className="px-3 py-3 text-right">Day Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-glass)]">
                {filteredRows.map((row) => {
                  const isA = row.personId === 'a';
                  const summaryParts: string[] = [];
                  if (row.entryType === 'Workout') {
                    summaryParts.push(
                      `${row.workoutType} · ${row.workoutDuration} min · Int ${row.workoutIntensity}/5`
                    );
                    if (row.calories) summaryParts.push(`${row.calories} kcal`);
                  } else {
                    if (row.steps !== null) summaryParts.push(`${row.steps.toLocaleString()} steps`);
                    if (row.water_liters !== null) summaryParts.push(`${row.water_liters}L water`);
                    if (row.sleep_hours !== null) summaryParts.push(`${row.sleep_hours}h sleep`);
                    if (row.weight_kg !== null) summaryParts.push(`${row.weight_kg} kg`);
                    if (row.calories !== null) summaryParts.push(`${row.calories} kcal`);
                  }
                  if (row.note) summaryParts.push(`“${row.note}”`);

                  return (
                    <tr key={row.id} className="hover:bg-[var(--bg-subtle)]">
                      <td data-label="Date" className="px-3 py-3 font-medium whitespace-nowrap tabular-nums">
                        {row.date}
                      </td>
                      <td data-label="Player" className="px-3 py-3 font-bold whitespace-nowrap">
                        <span
                          style={{
                            color: isA ? 'var(--accent-a-text)' : 'var(--accent-b-text)',
                          }}
                        >
                          {row.personName}
                        </span>
                      </td>
                      <td data-label="Type" className="px-3 py-3 whitespace-nowrap text-xs text-[var(--text-secondary)]">
                        {row.entryType}
                      </td>
                      <td data-label="Summary" className="px-3 py-3 text-xs text-[var(--text-secondary)]">
                        {summaryParts.join(' · ') || '—'}
                      </td>
                      <td data-label="Day Pts" className="px-3 py-3 text-right font-bold tabular-nums">
                        {row.points !== null ? `${row.points} pts` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
