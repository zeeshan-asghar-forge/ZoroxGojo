import {
  getCurrentWeekStart,
  getKarachiDateString,
} from './dates';
import {
  buildAllWeeklyStandings,
  calculateDailyPoints,
  calculateStreaks,
  getLoggedDateSet,
  hasDailyLogMetrics,
} from './scoring';
import { getPublicServerSupabaseClient } from './supabase/server-public';
import { getFixtureData, isFixtureMode } from './fixtures';
import type {
  ChallengeWinRecord,
  DailyLog,
  DailyPointsBreakdown,
  PersonId,
  Profile,
  WeeklyStanding,
  Workout,
} from './types';

export interface PersonalBests {
  longestStreak: number;
  mostSteps: { value: number; date: string } | null;
  longestWorkout: { value: number; date: string; type: string } | null;
  bestWeek: { total: number; weekStart: string } | null;
}

export interface PersonTodaySnapshot {
  profile: Profile;
  todayLog: DailyLog | null;
  todayWorkouts: Workout[];
  todayBreakdown: DailyPointsBreakdown;
  lastUpdatedAt: string | null;
  latestWeightKg: number | null;
  streaks: { currentStreak: number; bestStreak: number };
  personalBests: PersonalBests;
}

export interface ActivityFeedItem {
  id: string;
  kind: 'workout' | 'daily_log';
  personId: PersonId;
  personName: string;
  personColor: string;
  logDate: string;
  timestamp: string;
  summary: string;
  detail: string | null;
}

export interface FitnessDataset {
  todayStr: string;
  currentWeekStart: string;
  profiles: Record<PersonId, Profile>;
  logs: DailyLog[];
  workouts: Workout[];
  currentWeek: WeeklyStanding;
  allWeeks: WeeklyStanding[];
  snapshots: Record<PersonId, PersonTodaySnapshot>;
  activityFeed: ActivityFeedItem[];
  trophies: Record<PersonId, number> & { draws: number };
}

function toNum(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined) return null;
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : null;
}

export function normalizeProfile(raw: Record<string, unknown>): Profile {
  return {
    id: raw.id as PersonId,
    display_name: String(raw.display_name ?? (raw.id === 'a' ? 'Zeeshan' : 'Friend')),
    color: String(raw.color ?? (raw.id === 'a' ? '#FF9F0A' : '#0A84FF')),
    goal_steps: Number(raw.goal_steps ?? 10000),
    goal_water_l: Number(raw.goal_water_l ?? 3),
    goal_sleep_h: Number(raw.goal_sleep_h ?? 8),
    goal_workout_min: Number(raw.goal_workout_min ?? 45),
    notify_activity:
      raw.notify_activity === undefined ? true : Boolean(raw.notify_activity),
    updated_at: raw.updated_at ? String(raw.updated_at) : undefined,
  };
}

export function normalizeDailyLog(raw: Record<string, unknown>): DailyLog {
  return {
    id: String(raw.id),
    person_id: raw.person_id as PersonId,
    log_date: String(raw.log_date),
    steps: toNum(raw.steps as number | string | null),
    water_liters: toNum(raw.water_liters as number | string | null),
    sleep_hours: toNum(raw.sleep_hours as number | string | null),
    weight_kg: toNum(raw.weight_kg as number | string | null),
    calories_burned: toNum(raw.calories_burned as number | string | null),
    mood: toNum(raw.mood as number | string | null),
    notes: raw.notes ? String(raw.notes) : null,
    created_at: String(raw.created_at),
    updated_at: String(raw.updated_at),
  };
}

export function normalizeWorkout(raw: Record<string, unknown>): Workout {
  return {
    id: String(raw.id),
    person_id: raw.person_id as PersonId,
    log_date: String(raw.log_date),
    type: String(raw.type),
    duration_min: Number(raw.duration_min),
    intensity: Number(raw.intensity),
    calories: toNum(raw.calories as number | string | null),
    note: raw.note ? String(raw.note) : null,
    created_at: String(raw.created_at),
  };
}

function computePersonalBests(
  personId: PersonId,
  logs: readonly DailyLog[],
  workouts: readonly Workout[],
  allWeeks: readonly WeeklyStanding[],
  bestStreak: number
): PersonalBests {
  let mostSteps: PersonalBests['mostSteps'] = null;
  for (const log of logs) {
    if (log.person_id === personId && log.steps !== null && log.steps > 0) {
      if (!mostSteps || log.steps > mostSteps.value) {
        mostSteps = { value: log.steps, date: log.log_date };
      }
    }
  }

  let longestWorkout: PersonalBests['longestWorkout'] = null;
  for (const w of workouts) {
    if (w.person_id === personId) {
      if (!longestWorkout || w.duration_min > longestWorkout.value) {
        longestWorkout = {
          value: w.duration_min,
          date: w.log_date,
          type: w.type,
        };
      }
    }
  }

  let bestWeek: PersonalBests['bestWeek'] = null;
  for (const wk of allWeeks) {
    const score = wk.scores[personId];
    if (score.loggedDays > 0 && (!bestWeek || score.total > bestWeek.total)) {
      bestWeek = { total: score.total, weekStart: wk.weekStart };
    }
  }

  return {
    longestStreak: bestStreak,
    mostSteps,
    longestWorkout,
    bestWeek,
  };
}

function formatDailyLogSummary(name: string, log: DailyLog): {
  summary: string;
  detail: string | null;
} {
  const parts: string[] = [];
  if (log.steps !== null) parts.push(`${log.steps.toLocaleString()} steps`);
  if (log.water_liters !== null) parts.push(`${log.water_liters}L water`);
  if (log.sleep_hours !== null) parts.push(`${log.sleep_hours}h sleep`);
  if (log.weight_kg !== null) parts.push(`${log.weight_kg} kg`);
  if (log.calories_burned !== null) parts.push(`${log.calories_burned} kcal`);

  const summary =
    parts.length > 0
      ? `${name} updated daily stats`
      : `${name} logged a daily check-in`;

  return {
    summary,
    detail: parts.slice(0, 3).join(' · ') || log.notes || null,
  };
}

export function buildFitnessDataset(
  rawProfiles: Profile[],
  logs: DailyLog[],
  workouts: Workout[],
  now: Date = new Date(),
  challengeWins: readonly ChallengeWinRecord[] = []
): FitnessDataset {
  const defaultA: Profile = {
    id: 'a',
    display_name: 'Zeeshan',
    color: '#FF9F0A',
    goal_steps: 10000,
    goal_water_l: 3,
    goal_sleep_h: 8,
    goal_workout_min: 45,
  };
  const defaultB: Profile = {
    id: 'b',
    display_name: 'Friend',
    color: '#0A84FF',
    goal_steps: 10000,
    goal_water_l: 3,
    goal_sleep_h: 8,
    goal_workout_min: 45,
  };

  const profiles: Record<PersonId, Profile> = {
    a: rawProfiles.find((p) => p.id === 'a') ?? defaultA,
    b: rawProfiles.find((p) => p.id === 'b') ?? defaultB,
  };

  const todayStr = getKarachiDateString(now);
  const currentWeekStart = getCurrentWeekStart(now);
  const allWeeks = buildAllWeeklyStandings(logs, workouts, now, 1, challengeWins);
  const currentWeek = allWeeks[0];

  const trophies: Record<PersonId, number> & { draws: number } = {
    a: 0,
    b: 0,
    draws: 0,
  };
  for (const wk of allWeeks) {
    if (!wk.isFinal) continue;
    if (wk.scores.a.loggedDays === 0 && wk.scores.b.loggedDays === 0) continue;
    if (wk.winner === 'a') trophies.a += 1;
    else if (wk.winner === 'b') trophies.b += 1;
    else trophies.draws += 1;
  }

  const buildSnapshot = (personId: PersonId): PersonTodaySnapshot => {
    const personLogs = logs.filter((l) => l.person_id === personId);
    const personWorkouts = workouts.filter((w) => w.person_id === personId);
    const todayLog = personLogs.find((l) => l.log_date === todayStr) ?? null;
    const todayWorkouts = personWorkouts.filter((w) => w.log_date === todayStr);
    const todayBreakdown = calculateDailyPoints(todayLog, todayWorkouts);

    const loggedDates = getLoggedDateSet(personId, logs, workouts);
    const streaks = calculateStreaks(loggedDates, now);
    const personalBests = computePersonalBests(
      personId,
      logs,
      workouts,
      allWeeks,
      streaks.bestStreak
    );

    const timestamps: string[] = [];
    if (todayLog && hasDailyLogMetrics(todayLog)) timestamps.push(todayLog.updated_at);
    for (const w of todayWorkouts) timestamps.push(w.created_at);
    if (timestamps.length === 0) {
      const latestLog = personLogs.find((l) => hasDailyLogMetrics(l));
      if (latestLog) timestamps.push(latestLog.updated_at);
      if (personWorkouts[0]) timestamps.push(personWorkouts[0].created_at);
    }
    timestamps.sort((x, y) => (x > y ? -1 : 1));

    const latestWeightLog = personLogs.find((l) => l.weight_kg !== null);

    return {
      profile: profiles[personId],
      todayLog,
      todayWorkouts,
      todayBreakdown,
      lastUpdatedAt: timestamps[0] ?? null,
      latestWeightKg: latestWeightLog?.weight_kg ?? null,
      streaks,
      personalBests,
    };
  };

  const feedItems: ActivityFeedItem[] = [];

  for (const w of workouts) {
    const profile = profiles[w.person_id];
    feedItems.push({
      id: `workout-${w.id}`,
      kind: 'workout',
      personId: w.person_id,
      personName: profile.display_name,
      personColor: profile.color,
      logDate: w.log_date,
      timestamp: w.created_at,
      summary: `${profile.display_name} logged a ${w.duration_min} min ${w.type.toLowerCase()}`,
      detail: w.note ?? (w.calories ? `${w.calories} kcal · Intensity ${w.intensity}/5` : `Intensity ${w.intensity}/5`),
    });
  }

  for (const l of logs) {
    if (!hasDailyLogMetrics(l)) continue;
    const profile = profiles[l.person_id];
    const { summary, detail } = formatDailyLogSummary(profile.display_name, l);
    feedItems.push({
      id: `log-${l.id}`,
      kind: 'daily_log',
      personId: l.person_id,
      personName: profile.display_name,
      personColor: profile.color,
      logDate: l.log_date,
      timestamp: l.updated_at,
      summary,
      detail,
    });
  }

  feedItems.sort((a, b) => (a.timestamp > b.timestamp ? -1 : 1));

  return {
    todayStr,
    currentWeekStart,
    profiles,
    logs,
    workouts,
    currentWeek,
    allWeeks,
    snapshots: {
      a: buildSnapshot('a'),
      b: buildSnapshot('b'),
    },
    activityFeed: feedItems.slice(0, 15),
    trophies,
  };
}

export async function fetchPublicFitnessDataset(): Promise<FitnessDataset> {
  if (isFixtureMode()) {
    const fx = getFixtureData();
    return buildFitnessDataset(fx.profiles, fx.logs, fx.workouts, new Date(), fx.challengeWins);
  }

  const supabase = getPublicServerSupabaseClient();

  const [profilesRes, logsRes, workoutsRes, winsRes] = await Promise.all([
    supabase.from('profiles').select('*').order('id', { ascending: true }),
    supabase
      .from('daily_logs')
      .select('*')
      .order('log_date', { ascending: false })
      .limit(1000),
    supabase
      .from('workouts')
      .select('*')
      .order('log_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(2000),
    supabase
      .from('challenges')
      .select('winner_id, completed_at')
      .eq('result', 'win')
      .not('completed_at', 'is', null)
      .limit(1000),
  ]);

  if (profilesRes.error) {
    throw new Error(`Failed to load profiles: ${profilesRes.error.message}`);
  }
  if (logsRes.error) {
    throw new Error(`Failed to load daily logs: ${logsRes.error.message}`);
  }
  if (workoutsRes.error) {
    throw new Error(`Failed to load workouts: ${workoutsRes.error.message}`);
  }

  // Challenges table may not exist yet before migration 002 is applied.
  const challengeWins: ChallengeWinRecord[] = winsRes.error
    ? []
    : ((winsRes.data ?? []) as { winner_id: PersonId; completed_at: string }[]).map(
        (r) => ({ winner_id: r.winner_id, completed_at: r.completed_at })
      );

  const profiles = (profilesRes.data ?? []).map((row) =>
    normalizeProfile(row as Record<string, unknown>)
  );
  const logs = (logsRes.data ?? []).map((row) =>
    normalizeDailyLog(row as Record<string, unknown>)
  );
  const workouts = (workoutsRes.data ?? []).map((row) =>
    normalizeWorkout(row as Record<string, unknown>)
  );

  return buildFitnessDataset(profiles, logs, workouts, new Date(), challengeWins);
}
