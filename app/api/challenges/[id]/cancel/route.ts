import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { scheduleChallengePush } from '@/lib/challenge-events';
import { resolveExpired, runChallengeRpc } from '@/lib/challenge-rpc';
import { jsonError } from '@/lib/validation';

const uuidSchema = z.string().uuid('Invalid challenge id.');

export async function POST(
  _req: NextRequest,
  ctx: RouteContext<'/api/challenges/[id]/cancel'>
) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in with your PIN to cancel a challenge.', 401);
    }

    const { id } = await ctx.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return jsonError('VALIDATION_ERROR', 'Invalid challenge id.', 400);
    }

    const supabase = getAdminSupabaseClient();
    await resolveExpired(supabase);

    const result = await runChallengeRpc(supabase, 'cancel_challenge', {
      p_challenge_id: idCheck.data,
      p_person_id: personId,
    });

    if ('error' in result) return result.error;

    scheduleChallengePush(supabase, idCheck.data, 'cancelled');

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to cancel challenge.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
