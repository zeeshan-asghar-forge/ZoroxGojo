import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { scheduleChallengePush } from '@/lib/challenge-events';
import { resolveExpired, runChallengeRpc } from '@/lib/challenge-rpc';
import { challengeSetSchema, jsonError } from '@/lib/validation';

const uuidSchema = z.string().uuid('Invalid challenge id.');

type Ctx = RouteContext<'/api/challenges/[id]/sets'>;

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in with your PIN to complete sets.', 401);
    }

    const { id } = await ctx.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return jsonError('VALIDATION_ERROR', 'Invalid challenge id.', 400);
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    const parsed = challengeSetSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid set payload.',
        400,
        { fieldErrors: parsed.error.flatten().fieldErrors }
      );
    }

    const supabase = getAdminSupabaseClient();
    await resolveExpired(supabase);

    const result = await runChallengeRpc(supabase, 'complete_set', {
      p_challenge_id: idCheck.data,
      p_person_id: personId,
      p_exercise_id: parsed.data.exerciseId,
      p_set_number: parsed.data.setNumber,
    });

    if ('error' in result) return result.error;

    const data = result.data as { completed?: boolean } | null;
    if (data?.completed) {
      scheduleChallengePush(supabase, idCheck.data, 'completed');
    }

    return NextResponse.json({ ok: true, ...(data ?? {}) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to complete set.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in with your PIN to undo sets.', 401);
    }

    const { id } = await ctx.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return jsonError('VALIDATION_ERROR', 'Invalid challenge id.', 400);
    }

    const supabase = getAdminSupabaseClient();
    await resolveExpired(supabase);

    const result = await runChallengeRpc(supabase, 'undo_set', {
      p_challenge_id: idCheck.data,
      p_person_id: personId,
    });

    if ('error' in result) return result.error;

    return NextResponse.json({ ok: true, ...(result.data as object) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to undo set.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
