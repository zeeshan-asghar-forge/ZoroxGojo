import { NextRequest, NextResponse } from 'next/server';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { isFixtureMode } from '@/lib/fixtures';
import { jsonError, notificationsReadSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in to update notifications.', 401);
    }

    let body: unknown = {};
    try {
      const text = await req.text();
      if (text.trim().length > 0) body = JSON.parse(text);
    } catch {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    const parsed = notificationsReadSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError('VALIDATION_ERROR', 'Invalid payload.', 400);
    }

    if (isFixtureMode()) {
      return NextResponse.json({ ok: true });
    }

    const supabase = getAdminSupabaseClient();
    let query = supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('person_id', personId)
      .is('read_at', null);

    if (parsed.data.ids && parsed.data.ids.length > 0) {
      query = query.in('id', parsed.data.ids);
    }

    const { error } = await query;
    if (error) {
      return jsonError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to mark notifications read.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
