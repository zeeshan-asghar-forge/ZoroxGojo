import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { scheduleChallengePush } from '@/lib/challenge-events';
import { resolveExpired, runChallengeRpc } from '@/lib/challenge-rpc';
import { jsonError, challengeRespondSchema } from '@/lib/validation';

const uuidSchema = z.string().uuid('Invalid challenge id.');

export async function POST(
  req: NextRequest,
  ctx: RouteContext<'/api/challenges/[id]/respond'>
) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in with your PIN to respond to challenges.', 401);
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

    const parsed = challengeRespondSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError('VALIDATION_ERROR', 'Action must be accept or reject.', 400);
    }

    const supabase = getAdminSupabaseClient();
    await resolveExpired(supabase);

    const result = await runChallengeRpc(supabase, 'respond_to_challenge', {
      p_challenge_id: idCheck.data,
      p_person_id: personId,
      p_action: parsed.data.action,
    });

    if ('error' in result) return result.error;

    scheduleChallengePush(
      supabase,
      idCheck.data,
      parsed.data.action === 'accept' ? 'accepted' : 'rejected'
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to respond.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
