import { describe, expect, it } from 'vitest';
import { getWeekDays } from '@/lib/dates';
import {
  calculateDailyPoints,
  calculatePersonWeeklyScore,
  calculateStreaks,
  calculateWeeklyStanding,
  determineWeekWinner,
  getLoggedDateSet,
} from '@/lib/scoring';
import type { DailyLog, PersonId, Workout } from '@/lib/types';

function makeLog(
  person_id: PersonId,
  log_date: string,
  overrides: Partial<DailyLog> = {}
): DailyLog {
  return {
    id: `log-${person_id}-${log_date}`,
    person_id,
    log_date,
    steps: null,
    water_liters: null,
    sleep_hours: null,
    weight_kg: null,
    calories_burned: null,
    mood: null,
    notes: null,
    created_at: `${log_date}T10:00:00.000Z`,
    updated_at: `${log_date}T10:00:00.000Z`,
    ...overrides,
  };
}

function makeWorkout(
  person_id: PersonId,
  log_date: string,
  duration_min: number,
  idx = 1
): Workout {
  return {
    id: `w-${person_id}-${log_date}-${idx}`,
    person_id,
    log_date,
    type: 'Run',
    duration_min,
    intensity: 4,
    calories: null,
    note: null,
    created_at: `${log_date}T12:00:00.000Z`,
  };
}

describe('Daily scoring rules and caps', () => {
  it('scores zero and logged=false when row has only null metrics and no workouts', () => {
    const emptyRow = makeLog('a', '2026-12-16', { notes: 'just a note' });
    const res = calculateDailyPoints(emptyRow, []);
    expect(res).toEqual({
      workoutPoints: 0,
      stepsPoints: 0,
      waterPoints: 0,
      sleepPoints: 0,
      total: 0,
      workoutMinutes: 0,
      logged: false,
    });
  });

  it('handles partial logs accurately', () => {
    const partial = makeLog('a', '2026-12-16', {
      steps: 4999, // 4 pts
      water_liters: 1.5, // 3 pts
      sleep_hours: null,
    });
    const res = calculateDailyPoints(partial, [makeWorkout('a', '2026-12-16', 25)]);
    expect(res.workoutPoints).toBe(2);
    expect(res.stepsPoints).toBe(4);
    expect(res.waterPoints).toBe(3);
    expect(res.sleepPoints).toBe(0);
    expect(res.total).toBe(9);
    expect(res.logged).toBe(true);
  });

  it('applies caps across workout, steps, water, and inclusive sleep bounds', () => {
    const maxed = makeLog('a', '2026-12-16', {
      steps: 25000, // cap 10
      water_liters: 6.5, // cap 6
      sleep_hours: 9, // inclusive 7..9 -> 3
    });
    const workouts = [
      makeWorkout('a', '2026-12-16', 75, 1),
      makeWorkout('a', '2026-12-16', 65, 2), // 140 min -> cap 10
    ];
    const res = calculateDailyPoints(maxed, workouts);
    expect(res.workoutMinutes).toBe(140);
    expect(res.workoutPoints).toBe(10);
    expect(res.stepsPoints).toBe(10);
    expect(res.waterPoints).toBe(6);
    expect(res.sleepPoints).toBe(3);
    expect(res.total).toBe(29);

    expect(
      calculateDailyPoints(makeLog('a', '2026-12-16', { sleep_hours: 7 }), []).sleepPoints
    ).toBe(3);
    expect(
      calculateDailyPoints(makeLog('a', '2026-12-16', { sleep_hours: 6.99 }), []).sleepPoints
    ).toBe(0);
    expect(
      calculateDailyPoints(makeLog('a', '2026-12-16', { sleep_hours: 9.01 }), []).sleepPoints
    ).toBe(0);
  });

  it('counts a day as logged when only a workout or weight is recorded', () => {
    const workoutOnly = calculateDailyPoints(undefined, [makeWorkout('b', '2026-12-16', 5)]);
    expect(workoutOnly.logged).toBe(true);
    expect(workoutOnly.total).toBe(0);

    const weightOnly = calculateDailyPoints(
      makeLog('b', '2026-12-16', { weight_kg: 72.4 }),
      []
    );
    expect(weightOnly.logged).toBe(true);
    expect(weightOnly.total).toBe(0);
  });
});

describe('Weekly bonus, tie-breakers, and rollover', () => {
  const weekStart = '2026-12-14';
  const days = getWeekDays(weekStart);

  it('awards +5 consistency bonus only when all 7 days of the week are logged', () => {
    const logs6 = days.slice(0, 6).map((d) => makeLog('a', d, { steps: 1000 }));
    const score6 = calculatePersonWeeklyScore('a', weekStart, logs6, []);
    expect(score6.loggedDays).toBe(6);
    expect(score6.consistencyBonus).toBe(0);
    expect(score6.total).toBe(6);

    const logs7 = days.map((d) => makeLog('a', d, { steps: 1000 }));
    const score7 = calculatePersonWeeklyScore('a', weekStart, logs7, []);
    expect(score7.loggedDays).toBe(7);
    expect(score7.consistencyBonus).toBe(5);
    expect(score7.total).toBe(12);
  });

  it('breaks ties by more logged days, otherwise returns Draw', () => {
    // Person A: 20 pts across 2 days (10 pts/day)
    const logsA = [
      makeLog('a', '2026-12-14', { steps: 10000 }),
      makeLog('a', '2026-12-15', { steps: 10000 }),
    ];
    // Person B: 20 pts across 4 days (5 pts/day)
    const logsB = [
      makeLog('b', '2026-12-14', { steps: 5000 }),
      makeLog('b', '2026-12-15', { steps: 5000 }),
      makeLog('b', '2026-12-16', { steps: 5000 }),
      makeLog('b', '2026-12-17', { steps: 5000 }),
    ];

    const standingTieDays = calculateWeeklyStanding(
      weekStart,
      [...logsA, ...logsB],
      [],
      new Date('2026-12-18T10:00:00.000Z')
    );
    expect(standingTieDays.scores.a.total).toBe(20);
    expect(standingTieDays.scores.b.total).toBe(20);
    expect(standingTieDays.winner).toBe('b');
    expect(standingTieDays.pointGap).toBe(0);
    expect(standingTieDays.isFinal).toBe(false);

    // Exact draw when both points and loggedDays match
    const logsBDraw = [
      makeLog('b', '2026-12-14', { steps: 10000 }),
      makeLog('b', '2026-12-15', { steps: 10000 }),
    ];
    const scoreA = calculatePersonWeeklyScore('a', weekStart, logsA, []);
    const scoreB = calculatePersonWeeklyScore('b', weekStart, logsBDraw, []);
    expect(determineWeekWinner(scoreA, scoreB)).toEqual({ winner: 'draw', pointGap: 0 });
  });

  it('marks week as final only after Sunday 23:59 Karachi time', () => {
    const logs = [makeLog('a', '2026-12-14', { steps: 3000 })];
    const beforeRollover = new Date('2026-12-20T18:59:59.000Z'); // Sun 23:59:59 PKT
    const afterRollover = new Date('2026-12-20T19:00:00.000Z'); // Mon 00:00:00 PKT

    expect(calculateWeeklyStanding(weekStart, logs, [], beforeRollover).isFinal).toBe(false);
    expect(calculateWeeklyStanding(weekStart, logs, [], afterRollover).isFinal).toBe(true);
  });
});

describe('Streak calculation', () => {
  it('preserves streak ending yesterday if today is not logged yet', () => {
    const now = new Date('2026-12-16T05:00:00.000Z'); // Today is 2026-12-16 PKT
    const logs = [
      makeLog('a', '2026-12-13', { steps: 2000 }),
      makeLog('a', '2026-12-14', { steps: 2000 }),
      makeLog('a', '2026-12-15', { steps: 2000 }),
    ];
    const dateSet = getLoggedDateSet('a', logs, []);
    expect(calculateStreaks(dateSet, now)).toEqual({
      currentStreak: 3,
      bestStreak: 3,
    });
  });

  it('resets current streak if neither today nor yesterday is logged, keeping bestStreak', () => {
    const now = new Date('2026-12-16T05:00:00.000Z');
    const logs = [
      makeLog('a', '2026-12-01', { steps: 1000 }),
      makeLog('a', '2026-12-02', { steps: 1000 }),
      makeLog('a', '2026-12-03', { steps: 1000 }),
      makeLog('a', '2026-12-04', { steps: 1000 }),
      makeLog('a', '2026-12-14', { steps: 1000 }),
    ];
    const dateSet = getLoggedDateSet('a', logs, []);
    expect(calculateStreaks(dateSet, now)).toEqual({
      currentStreak: 0,
      bestStreak: 4,
    });
  });
});
