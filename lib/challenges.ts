import type {
  Challenge,
  ChallengeDurationHours,
  ChallengeExercise,
  ChallengeProgress,
  ChallengeUnit,
  ChallengeWinRecord,
  PersonId,
} from './types';

/**
 * Pure challenge-domain logic shared by the API routes, the SQL rules mirror,
 * and the UI. Keep this file free of server-only imports.
 */

export const CHALLENGE_TIMING_REPS_FACTOR = 0.75;

export const CHALLENGE_MAX_EXERCISES = 6;
export const CHALLENGE_MAX_SETS_PER_EXERCISE = 10;
export const CHALLENGE_MAX_NAME_LENGTH = 30;
export const CHALLENGE_MAX_STAKE_LENGTH = 80;
export const CHALLENGE_PENDING_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface ChallengeExercisePreset {
  name: string;
  unit: ChallengeUnit;
}

export const CHALLENGE_EXERCISE_PRESETS: readonly ChallengeExercisePreset[] = [
  { name: 'Push-ups', unit: 'reps' },
  { name: 'Pull-ups', unit: 'reps' },
  { name: 'Squats', unit: 'reps' },
  { name: 'Sit-ups', unit: 'reps' },
  { name: 'Lunges', unit: 'reps' },
  { name: 'Dips', unit: 'reps' },
  { name: 'Triceps', unit: 'reps' },
  { name: 'Biceps', unit: 'reps' },
  { name: 'Burpees', unit: 'reps' },
  { name: 'Mountain climbers', unit: 'reps' },
  { name: 'Jumping jacks', unit: 'reps' },
  { name: 'Plank', unit: 'seconds' },
  { name: 'Wall sit', unit: 'seconds' },
];

export const CHALLENGE_DURATIONS: readonly {
  hours: ChallengeDurationHours;
  label: string;
}[] = [
  { hours: 6, label: '6 hours' },
  { hours: 12, label: '12 hours' },
  { hours: 24, label: '24 hours' },
  { hours: 48, label: '48 hours' },
  { hours: 72, label: '3 days' },
  { hours: 168, label: '7 days' },
];

export function otherPerson(personId: PersonId): PersonId {
  return personId === 'a' ? 'b' : 'a';
}

/** Total sets in a prescription. */
export function totalChallengeSets(
  exercises: readonly Pick<ChallengeExercise, 'sets'>[]
): number {
  return exercises.reduce((sum, e) => sum + e.sets, 0);
}

/**
 * Anti-cheat timing rule, mirrored by complete_set() in supabase/002_challenges.sql.
 * Returns the minimum seconds that must elapse between this player's consecutive
 * set completions (or between challenge start and their first set).
 */
export function minSecondsBetweenSets(
  unit: ChallengeUnit,
  target: number
): number {
  return unit === 'seconds' ? target : target * CHALLENGE_TIMING_REPS_FACTOR;
}

export interface SetTimingCheck {
  allowed: boolean;
  requiredSeconds: number;
  elapsedSeconds: number;
  waitSeconds: number;
}

/**
 * Pure check mirroring the SQL timing gate.
 * `previousCompletedAt` is the player's last set completion in this challenge
 * (or null for their first set); `startedAt` is when the challenge went active.
 */
export function checkSetTiming(input: {
  unit: ChallengeUnit;
  target: number;
  previousCompletedAt: string | null;
  startedAt: string;
  now: Date;
}): SetTimingCheck {
  const requiredSeconds = minSecondsBetweenSets(input.unit, input.target);
  const baseline = input.previousCompletedAt ?? input.startedAt;
  const baselineMs = new Date(baseline).getTime();
  const elapsedSeconds = Math.max(0, (input.now.getTime() - baselineMs) / 1000);
  const waitSeconds = Math.max(0, requiredSeconds - elapsedSeconds);
  return {
    allowed: elapsedSeconds >= requiredSeconds,
    requiredSeconds,
    elapsedSeconds,
    waitSeconds,
  };
}

/** Sets completed per person, keyed "exerciseId:setNumber". */
export function completedSetKeys(
  progress: readonly ChallengeProgress[],
  personId: PersonId
): Set<string> {
  const keys = new Set<string>();
  for (const p of progress) {
    if (p.person_id === personId) {
      keys.add(`${p.exercise_id}:${p.set_number}`);
    }
  }
  return keys;
}

export function personSetCount(
  progress: readonly ChallengeProgress[],
  personId: PersonId
): number {
  let count = 0;
  const seen = new Set<string>();
  for (const p of progress) {
    if (p.person_id === personId) {
      const key = `${p.exercise_id}:${p.set_number}`;
      if (!seen.has(key)) {
        seen.add(key);
        count += 1;
      }
    }
  }
  return count;
}

/** The player's most recently completed set (for undo affordances). */
export function latestProgressFor(
  progress: readonly ChallengeProgress[],
  personId: PersonId
): ChallengeProgress | null {
  let latest: ChallengeProgress | null = null;
  for (const p of progress) {
    if (p.person_id !== personId) continue;
    if (
      !latest ||
      p.completed_at > latest.completed_at ||
      (p.completed_at === latest.completed_at && p.id > latest.id)
    ) {
      latest = p;
    }
  }
  return latest;
}

/**
 * Pure mirror of the winner/draw decision in complete_set():
 * the first player whose completed set count reaches the prescription total wins.
 */
export function decideChallengeOutcome(input: {
  exercises: readonly Pick<ChallengeExercise, 'sets'>[];
  progress: readonly ChallengeProgress[];
}): { winnerId: PersonId | null; completedCountA: number; completedCountB: number } {
  const total = totalChallengeSets(input.exercises);
  const doneA = personSetCount(input.progress, 'a');
  const doneB = personSetCount(input.progress, 'b');
  const winnerId =
    doneA >= total && doneA > 0 ? 'a' : doneB >= total && doneB > 0 ? 'b' : null;
  return { winnerId, completedCountA: doneA, completedCountB: doneB };
}

/** Head-to-head record across finished challenges (win/loss/draw per player). */
export interface HeadToHead {
  a: { wins: number; losses: number; draws: number };
  b: { wins: number; losses: number; draws: number };
}

export function emptyHeadToHead(): HeadToHead {
  return {
    a: { wins: 0, losses: 0, draws: 0 },
    b: { wins: 0, losses: 0, draws: 0 },
  };
}

export function computeHeadToHead(challenges: readonly Challenge[]): HeadToHead {
  const h2h = emptyHeadToHead();
  for (const ch of challenges) {
    if (ch.status !== 'completed' && ch.status !== 'expired') continue;
    if (ch.status === 'expired' || ch.result === 'draw' || ch.winner_id === null) {
      h2h.a.draws += 1;
      h2h.b.draws += 1;
      continue;
    }
    if (ch.winner_id === 'a') {
      h2h.a.wins += 1;
      h2h.b.losses += 1;
    } else {
      h2h.b.wins += 1;
      h2h.a.losses += 1;
    }
  }
  return h2h;
}

/** Current win streak per player (consecutive wins, most recent first). */
export function computeWinStreaks(challenges: readonly Challenge[]): {
  a: number;
  b: number;
} {
  const finished = challenges
    .filter(
      (c) =>
        (c.status === 'completed' || c.status === 'expired') &&
        (c.completed_at !== null || c.status === 'expired')
    )
    .sort((x, y) => {
      const tx = x.completed_at ?? x.deadline_at ?? x.created_at;
      const ty = y.completed_at ?? y.deadline_at ?? y.created_at;
      return tx < ty ? 1 : tx > ty ? -1 : 0;
    });

  const streak = { a: 0, b: 0 };
  const decisive = finished.filter((c) => c.result === 'win' && c.winner_id !== null);
  if (decisive.length > 0) {
    const leader = decisive[0].winner_id as PersonId;
    let count = 0;
    for (const ch of decisive) {
      if (ch.winner_id === leader) count += 1;
      else break;
    }
    streak[leader] = count;
  }
  return streak;
}

export type ChallengeAction =
  | 'accept'
  | 'reject'
  | 'cancel'
  | 'complete_set'
  | 'undo_set';

/**
 * Pure mirror of the state machine enforced by the SQL RPCs.
 * Returns which actions `personId` may currently perform on `challenge`.
 */
export function allowedChallengeActions(
  challenge: Pick<
    Challenge,
    'status' | 'challenger_id' | 'opponent_id' | 'pending_expires_at' | 'deadline_at'
  >,
  personId: PersonId,
  now: Date = new Date()
): ChallengeAction[] {
  const actions: ChallengeAction[] = [];
  const isChallenger = challenge.challenger_id === personId;
  const isOpponent = challenge.opponent_id === personId;
  if (!isChallenger && !isOpponent) return actions;

  if (challenge.status === 'pending') {
    if (isOpponent && new Date(challenge.pending_expires_at).getTime() > now.getTime()) {
      actions.push('accept', 'reject');
    }
    if (isChallenger) actions.push('cancel');
    return actions;
  }

  if (challenge.status === 'active') {
    const deadlineOk =
      !challenge.deadline_at || new Date(challenge.deadline_at).getTime() > now.getTime();
    if (deadlineOk) {
      actions.push('complete_set', 'undo_set');
    }
  }

  return actions;
}

/** Step size for target steppers: reps move by 1, timed sets by 5 seconds. */
export function challengeTargetStep(unit: ChallengeUnit): number {
  return unit === 'seconds' ? 5 : 1;
}

/** Clamp a target value into the valid range for its unit. */
export function clampChallengeTarget(unit: ChallengeUnit, value: number): number {
  const min = unit === 'seconds' ? 5 : 1;
  const max = unit === 'seconds' ? 600 : 200;
  return Math.min(max, Math.max(min, value));
}

/** Human summary like "4 x 20 push-ups, 3 x 30 squats". */
export function summarizeExercises(
  exercises: readonly Pick<ChallengeExercise, 'name' | 'unit' | 'sets' | 'target'>[]
): string {
  return exercises
    .map((e) => `${e.sets} x ${e.target} ${e.name.toLowerCase()}`)
    .join(', ');
}

export function challengeTitle(
  exercises: readonly Pick<ChallengeExercise, 'name' | 'unit' | 'sets' | 'target'>[]
): string {
  const summary = summarizeExercises(exercises);
  return summary.length > 110 ? `${summary.slice(0, 107)}...` : summary;
}

export function durationLabel(hours: number): string {
  const found = CHALLENGE_DURATIONS.find((d) => d.hours === hours);
  return found ? found.label : `${hours} hours`;
}

/** Weekly challenge-win bonus records for a Karachi week start (YYYY-MM-DD). */
export function challengeWinsForWeek(
  wins: readonly ChallengeWinRecord[],
  weekStartStr: string,
  toWeekStart: (isoTimestamp: string) => string
): ChallengeWinRecord[] {
  return wins.filter((w) => toWeekStart(w.completed_at) === weekStartStr);
}
