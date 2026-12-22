import {
  addDaysToDateString,
  getDaysLeftInWeek,
  getKarachiDateString,
  getWeekDays,
  getWeekEndDateString,
  getWeekStartDateString,
  isWeekFinal,
} from './dates';
import { CHALLENGE_WIN_POINTS, SCORING_CONFIG } from './scoring-config';
import type {
  ChallengeWinRecord,
  DailyLog,
  DailyPointsBreakdown,
  PersonId,
  PersonWeeklyScore,
  WeeklyStanding,
  WeekWinner,
  Workout,
} from './types';

/** Karachi week start (YYYY-MM-DD) containing an ISO timestamp. */
export function karachiWeekStartForTimestamp(isoTimestamp: string): string {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return '';
  return getWeekStartDateString(getKarachiDateString(dt));
}

export function hasDailyLogMetrics(log: DailyLog | undefined | null): boolean {
  if (!log) return false;
  return (
    log.steps !== null ||
    log.water_liters !== null ||
    log.sleep_hours !== null ||
    log.weight_kg !== null ||
    log.calories_burned !== null ||
    log.mood !== null
  );
}

/**
 * Pure daily points calculation for a single person on a single calendar day.
 */
export function calculateDailyPoints(
  log: DailyLog | undefined | null,
  workouts: readonly Workout[]
): DailyPointsBreakdown {
  const workoutMinutes = workouts.reduce((sum, w) => sum + (w.duration_min || 0), 0);

  const workoutPoints = Math.min(
    SCORING_CONFIG.workout.maxPoints,
    Math.floor(workoutMinutes / SCORING_CONFIG.workout.minutesPerPoint)
  );

  const steps = log?.steps ?? 0;
  const stepsPoints = Math.min(
    SCORING_CONFIG.steps.maxPoints,
    Math.floor(Math.max(0, steps) / SCORING_CONFIG.steps.stepsPerPoint)
  );

  const water = log?.water_liters ?? 0;
  const waterPoints = Math.min(
    SCORING_CONFIG.water.maxPoints,
    Math.floor((Math.max(0, water) + 1e-9) / SCORING_CONFIG.water.litersPerPoint)
  );

  const sleep = log?.sleep_hours ?? null;
  const sleepPoints =
    sleep !== null &&
    sleep >= SCORING_CONFIG.sleep.minHoursInclusive &&
    sleep <= SCORING_CONFIG.sleep.maxHoursInclusive
      ? SCORING_CONFIG.sleep.points
      : 0;

  const logged = hasDailyLogMetrics(log) || workouts.length > 0;
  const total = workoutPoints + stepsPoints + waterPoints + sleepPoints;

  return {
    workoutPoints,
    stepsPoints,
    waterPoints,
    sleepPoints,
    total,
    workoutMinutes,
    logged,
  };
}

/**
 * Computes weekly score for a single person for a Monday..Sunday week.
 */
export function calculatePersonWeeklyScore(
  personId: PersonId,
  weekStartStr: string,
  logs: readonly DailyLog[],
  workouts: readonly Workout[],
  challengeWins: readonly ChallengeWinRecord[] = []
): PersonWeeklyScore {
  const days = getWeekDays(weekStartStr);
  const logByDate = new Map<string, DailyLog>();
  for (const log of logs) {
    if (log.person_id === personId) {
      logByDate.set(log.log_date, log);
    }
  }

  const workoutsByDate = new Map<string, Workout[]>();
  for (const w of workouts) {
    if (w.person_id === personId) {
      const list = workoutsByDate.get(w.log_date);
      if (list) list.push(w);
      else workoutsByDate.set(w.log_date, [w]);
    }
  }

  const dailyBreakdown: Record<string, DailyPointsBreakdown> = {};
  let dailyTotal = 0;
  let loggedDays = 0;

  for (const day of days) {
    const breakdown = calculateDailyPoints(
      logByDate.get(day),
      workoutsByDate.get(day) ?? []
    );
    dailyBreakdown[day] = breakdown;
    dailyTotal += breakdown.total;
    if (breakdown.logged) {
      loggedDays += 1;
    }
  }

  const consistencyBonus =
    loggedDays >= SCORING_CONFIG.weeklyBonus.requiredLoggedDays
      ? SCORING_CONFIG.weeklyBonus.points
      : 0;

  // Challenge wins count in the Karachi week of completion.
  const challengeBonus = challengeWins.filter(
    (w) =>
      w.winner_id === personId &&
      karachiWeekStartForTimestamp(w.completed_at) === weekStartStr
  ).length * CHALLENGE_WIN_POINTS;

  return {
    personId,
    dailyTotal,
    consistencyBonus,
    challengeBonus,
    total: dailyTotal + consistencyBonus + challengeBonus,
    loggedDays,
    dailyBreakdown,
  };
}

/**
 * Determines winner and tie-break between person 'a' and person 'b'.
 */
export function determineWeekWinner(
  scoreA: PersonWeeklyScore,
  scoreB: PersonWeeklyScore
): { winner: WeekWinner; pointGap: number } {
  const pointGap = Math.abs(scoreA.total - scoreB.total);
  if (scoreA.total > scoreB.total) return { winner: 'a', pointGap };
  if (scoreB.total > scoreA.total) return { winner: 'b', pointGap };
  if (scoreA.loggedDays > scoreB.loggedDays) return { winner: 'a', pointGap: 0 };
  if (scoreB.loggedDays > scoreA.loggedDays) return { winner: 'b', pointGap: 0 };
  return { winner: 'draw', pointGap: 0 };
}

/**
 * Full weekly standing for a Monday weekStartStr.
 */
export function calculateWeeklyStanding(
  weekStartStr: string,
  logs: readonly DailyLog[],
  workouts: readonly Workout[],
  now: Date = new Date(),
  challengeWins: readonly ChallengeWinRecord[] = []
): WeeklyStanding {
  const scoreA = calculatePersonWeeklyScore('a', weekStartStr, logs, workouts, challengeWins);
  const scoreB = calculatePersonWeeklyScore('b', weekStartStr, logs, workouts, challengeWins);
  const { winner, pointGap } = determineWeekWinner(scoreA, scoreB);

  return {
    weekStart: weekStartStr,
    weekEnd: getWeekEndDateString(weekStartStr),
    isFinal: isWeekFinal(weekStartStr, now),
    daysLeft: getDaysLeftInWeek(weekStartStr, now),
    scores: {
      a: scoreA,
      b: scoreB,
    },
    winner,
    pointGap,
  };
}

/**
 * Collects all logged YYYY-MM-DD dates for a person.
 */
export function getLoggedDateSet(
  personId: PersonId,
  logs: readonly DailyLog[],
  workouts: readonly Workout[]
): Set<string> {
  const dates = new Set<string>();
  for (const log of logs) {
    if (log.person_id === personId && hasDailyLogMetrics(log)) {
      dates.add(log.log_date);
    }
  }
  for (const w of workouts) {
    if (w.person_id === personId) {
      dates.add(w.log_date);
    }
  }
  return dates;
}

/**
 * Current streak: consecutive logged days ending today, OR ending yesterday if today is not logged yet.
 * Best streak: longest consecutive run across all logged dates.
 */
export function calculateStreaks(
  loggedDates: ReadonlySet<string>,
  now: Date = new Date()
): { currentStreak: number; bestStreak: number } {
  const todayStr = getKarachiDateString(now);
  const yesterdayStr = addDaysToDateString(todayStr, -1);

  let currentStreak = 0;
  let cursor = loggedDates.has(todayStr)
    ? todayStr
    : loggedDates.has(yesterdayStr)
      ? yesterdayStr
      : null;

  while (cursor && loggedDates.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysToDateString(cursor, -1);
  }

  if (loggedDates.size === 0) {
    return { currentStreak: 0, bestStreak: 0 };
  }

  const sorted = Array.from(loggedDates).sort();
  let bestStreak = 0;
  let run = 0;
  let prev: string | null = null;

  for (const dateStr of sorted) {
    if (prev !== null && addDaysToDateString(prev, 1) === dateStr) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prev = dateStr;
  }

  return { currentStreak, bestStreak };
}

/**
 * Builds weekly standings from the current week back to the earliest logged week (or at least minWeeks).
 */
export function buildAllWeeklyStandings(
  logs: readonly DailyLog[],
  workouts: readonly Workout[],
  now: Date = new Date(),
  minWeeks = 1,
  challengeWins: readonly ChallengeWinRecord[] = []
): WeeklyStanding[] {
  const currentWeekStart = getWeekStartDateString(getKarachiDateString(now));

  let earliestDate: string | null = null;
  for (const log of logs) {
    if (hasDailyLogMetrics(log) && (!earliestDate || log.log_date < earliestDate)) {
      earliestDate = log.log_date;
    }
  }
  for (const w of workouts) {
    if (!earliestDate || w.log_date < earliestDate) {
      earliestDate = w.log_date;
    }
  }

  const earliestWeekStart = earliestDate
    ? getWeekStartDateString(earliestDate)
    : currentWeekStart;

  const standings: WeeklyStanding[] = [];
  let cursor = currentWeekStart;

  while (cursor >= earliestWeekStart || standings.length < minWeeks) {
    standings.push(calculateWeeklyStanding(cursor, logs, workouts, now, challengeWins));
    cursor = addDaysToDateString(cursor, -7);
    if (standings.length > 260) break; // Safety guard (5 years)
  }

  return standings;
}
