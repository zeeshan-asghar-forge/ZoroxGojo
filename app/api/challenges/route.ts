import { NextRequest, NextResponse } from 'next/server';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { challengeTitle, otherPerson } from '@/lib/challenges';
import { scheduleChallengePush } from '@/lib/challenge-events';
import { resolveExpired, runChallengeRpc } from '@/lib/challenge-rpc';
import { jsonError, challengeCreateSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in with your PIN to challenge your friend.', 401);
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    const parsed = challengeCreateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid challenge.',
        400,
        { fieldErrors: parsed.error.flatten().fieldErrors }
      );
    }

    const supabase = getAdminSupabaseClient();
    await resolveExpired(supabase);

    const opponentId = otherPerson(personId);
    const title = challengeTitle(parsed.data.exercises);

    const result = await runChallengeRpc(supabase, 'create_challenge', {
      p_challenger_id: personId,
      p_opponent_id: opponentId,
      p_title: title,
      p_stake: parsed.data.stake ?? null,
      p_duration_hours: parsed.data.durationHours,
      p_exercises: parsed.data.exercises,
    });

    if ('error' in result) return result.error;

    const data = result.data as { challenge_id?: string } | null;
    if (data?.challenge_id) {
      scheduleChallengePush(supabase, data.challenge_id, 'created');
    }

    return NextResponse.json({ ok: true, challengeId: data?.challenge_id ?? null }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create challenge.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
