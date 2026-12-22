import type { SupabaseClient } from '@supabase/supabase-js';
import { jsonError } from './validation';
import type { NextResponse } from 'next/server';

/**
 * Maps the exception messages raised by the challenge RPC functions in
 * supabase/002_challenges.sql to typed API errors.
 */
const RPC_ERROR_MAP: Record<
  string,
  { code: Parameters<typeof jsonError>[0]; message: string; status: number }
> = {
  not_found: { code: 'NOT_FOUND', message: 'Challenge not found.', status: 404 },
  invalid_challenger: { code: 'VALIDATION_ERROR', message: 'Invalid challenger.', status: 400 },
  invalid_opponent: { code: 'VALIDATION_ERROR', message: 'Invalid opponent.', status: 400 },
  invalid_duration: { code: 'VALIDATION_ERROR', message: 'Invalid time limit.', status: 400 },
  invalid_title: { code: 'VALIDATION_ERROR', message: 'Invalid challenge title.', status: 400 },
  invalid_stake: { code: 'VALIDATION_ERROR', message: 'Stake is too long.', status: 400 },
  invalid_exercises: { code: 'VALIDATION_ERROR', message: 'Invalid exercises.', status: 400 },
  invalid_exercise_count: { code: 'VALIDATION_ERROR', message: 'A challenge needs 1 to 6 exercises.', status: 400 },
  invalid_action: { code: 'VALIDATION_ERROR', message: 'Invalid action.', status: 400 },
  invalid_set_number: { code: 'VALIDATION_ERROR', message: 'Invalid set number.', status: 400 },
  challenge_in_progress: {
    code: 'CONFLICT',
    message: 'There is already a pending or active challenge between you two.',
    status: 409,
  },
  not_pending: { code: 'CONFLICT', message: 'This challenge is no longer pending.', status: 409 },
  not_active: { code: 'CONFLICT', message: 'This challenge is not active.', status: 409 },
  pending_expired: { code: 'CONFLICT', message: 'This challenge expired before it was answered.', status: 409 },
  deadline_passed: { code: 'CONFLICT', message: 'The challenge deadline has passed.', status: 409 },
  not_opponent: { code: 'FORBIDDEN', message: 'Only the challenged player can respond.', status: 403 },
  not_challenger: { code: 'FORBIDDEN', message: 'Only the challenger can cancel.', status: 403 },
  not_participant: { code: 'FORBIDDEN', message: 'You are not part of this challenge.', status: 403 },
  exercise_not_found: { code: 'NOT_FOUND', message: 'Exercise not found in this challenge.', status: 404 },
  set_already_done: { code: 'CONFLICT', message: 'That set is already completed.', status: 409 },
  too_early: {
    code: 'CONFLICT',
    message: 'Too soon — wait for the minimum time between sets before tapping again.',
    status: 409,
  },
  nothing_to_undo: { code: 'NOT_FOUND', message: 'There is no set to undo.', status: 404 },
};

/**
 * Runs a challenge RPC and returns either the data or a ready-to-return error response.
 */
export async function runChallengeRpc(
  supabase: SupabaseClient,
  fn: string,
  args: Record<string, unknown>
): Promise<{ data: unknown } | { error: NextResponse }> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const key = (error.message ?? '').trim();
    const mapped = RPC_ERROR_MAP[key];
    if (mapped) {
      return { error: jsonError(mapped.code, mapped.message, mapped.status) };
    }
    // Postgres may prefix the message; try a contains match.
    const partial = Object.entries(RPC_ERROR_MAP).find(([k]) => key.includes(k));
    if (partial) {
      const [, m] = partial;
      return { error: jsonError(m.code, m.message, m.status) };
    }
    return {
      error: jsonError('INTERNAL_ERROR', `Challenge action failed: ${key || 'unknown error'}`, 500),
    };
  }
  return { data };
}

/** Lazily resolves expired challenges; safe to call on every challenge read/write. */
export async function resolveExpired(supabase: SupabaseClient): Promise<void> {
  try {
    await supabase.rpc('resolve_expired_challenges');
  } catch {
    // Non-fatal: expiry is also enforced inside the mutation RPCs.
  }
}
