import { getPublicServerSupabaseClient } from './supabase/server-public';
import { getFixtureData, isFixtureMode } from './fixtures';
import { computeHeadToHead, computeWinStreaks } from './challenges';
import type {
  Challenge,
  ChallengeDurationHours,
  ChallengeExercise,
  ChallengeProgress,
  ChallengeStatus,
  ChallengeUnit,
  PersonId,
} from './types';
import type { HeadToHead } from './challenges';

export interface ChallengesDataset {
  challenges: Challenge[];
  exercises: ChallengeExercise[];
  progress: ChallengeProgress[];
  headToHead: HeadToHead;
  streaks: { a: number; b: number };
  serverNow: string;
}

export function normalizeChallenge(raw: Record<string, unknown>): Challenge {
  return {
    id: String(raw.id),
    challenger_id: raw.challenger_id as PersonId,
    opponent_id: raw.opponent_id as PersonId,
    title: String(raw.title),
    stake: raw.stake ? String(raw.stake) : null,
    status: raw.status as ChallengeStatus,
    duration_hours: Number(raw.duration_hours) as ChallengeDurationHours,
    created_at: String(raw.created_at),
    pending_expires_at: String(raw.pending_expires_at),
    responded_at: raw.responded_at ? String(raw.responded_at) : null,
    started_at: raw.started_at ? String(raw.started_at) : null,
    deadline_at: raw.deadline_at ? String(raw.deadline_at) : null,
    completed_at: raw.completed_at ? String(raw.completed_at) : null,
    winner_id: (raw.winner_id as PersonId | null) ?? null,
    result: (raw.result as 'win' | 'draw' | null) ?? null,
  };
}

export function normalizeChallengeExercise(
  raw: Record<string, unknown>
): ChallengeExercise {
  return {
    id: String(raw.id),
    challenge_id: String(raw.challenge_id),
    position: Number(raw.position),
    name: String(raw.name),
    unit: raw.unit as ChallengeUnit,
    sets: Number(raw.sets),
    target: Number(raw.target),
  };
}

export function normalizeChallengeProgress(
  raw: Record<string, unknown>
): ChallengeProgress {
  return {
    id: String(raw.id),
    challenge_id: String(raw.challenge_id),
    person_id: raw.person_id as PersonId,
    exercise_id: String(raw.exercise_id),
    set_number: Number(raw.set_number),
    completed_at: String(raw.completed_at),
  };
}

export async function fetchChallengesDataset(): Promise<ChallengesDataset> {
  if (isFixtureMode()) {
    const fx = getFixtureData();
    return {
      challenges: fx.challenges,
      exercises: fx.exercises,
      progress: fx.progress,
      headToHead: computeHeadToHead(fx.challenges),
      streaks: computeWinStreaks(fx.challenges),
      serverNow: new Date().toISOString(),
    };
  }

  const supabase = getPublicServerSupabaseClient();

  const [chRes, exRes, prRes] = await Promise.all([
    supabase
      .from('challenges')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('challenge_exercises')
      .select('*')
      .order('position', { ascending: true })
      .limit(2000),
    supabase
      .from('challenge_progress')
      .select('*')
      .order('completed_at', { ascending: true })
      .limit(10000),
  ]);

  if (chRes.error) throw new Error(`Failed to load challenges: ${chRes.error.message}`);
  if (exRes.error) throw new Error(`Failed to load exercises: ${exRes.error.message}`);
  if (prRes.error) throw new Error(`Failed to load progress: ${prRes.error.message}`);

  const challenges = (chRes.data ?? []).map((r) =>
    normalizeChallenge(r as Record<string, unknown>)
  );
  const exercises = (exRes.data ?? []).map((r) =>
    normalizeChallengeExercise(r as Record<string, unknown>)
  );
  const progress = (prRes.data ?? []).map((r) =>
    normalizeChallengeProgress(r as Record<string, unknown>)
  );

  return {
    challenges,
    exercises,
    progress,
    headToHead: computeHeadToHead(challenges),
    streaks: computeWinStreaks(challenges),
    serverNow: new Date().toISOString(),
  };
}
