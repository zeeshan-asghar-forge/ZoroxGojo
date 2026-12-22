import { NextResponse } from 'next/server';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { notifyPerson } from '@/lib/notify';
import { otherPerson } from '@/lib/challenges';
import { jsonError } from '@/lib/validation';
import type { PersonId } from '@/lib/types';

const NUDGE_COOLDOWN_MS = 60 * 60 * 1000; // one nudge per hour per sender

export async function POST() {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in with your PIN to send a nudge.', 401);
    }

    const supabase = getAdminSupabaseClient();

    // Rate limit: one nudge per sender per hour, tracked via notifications.
    const since = new Date(Date.now() - NUDGE_COOLDOWN_MS).toISOString();
    const { data: recent, error: recentError } = await supabase
      .from('notifications')
      .select('id, created_at')
      .eq('type', 'nudge')
      .eq('from_person_id', personId)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(1);

    if (recentError) {
      return jsonError('INTERNAL_ERROR', recentError.message, 500);
    }
    if (recent && recent.length > 0) {
      const lastAt = new Date((recent[0] as { created_at: string }).created_at);
      const retryAfter = Math.max(
        1,
        Math.ceil((lastAt.getTime() + NUDGE_COOLDOWN_MS - Date.now()) / 1000)
      );
      return jsonError(
        'RATE_LIMITED',
        'You already sent a nudge in the last hour.',
        429,
        { retryAfterSeconds: retryAfter },
        { 'Retry-After': String(retryAfter) }
      );
    }

    // Include the sender name for a friendlier notification body.
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, display_name')
      .in('id', [personId, otherPerson(personId as PersonId)]);
    const name =
      (profiles as { id: string; display_name: string }[] | null)?.find(
        (p) => p.id === personId
      )?.display_name ?? 'Your friend';

    await notifyPerson(supabase, {
      personId: otherPerson(personId as PersonId),
      fromPersonId: personId,
      type: 'nudge',
      title: `${name} sent you a nudge`,
      body: 'Time to log your stats.',
      url: '/',
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to send nudge.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
