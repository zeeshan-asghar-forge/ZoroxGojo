import { NextRequest, NextResponse } from 'next/server';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { jsonError, profilePreferencesSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in to update preferences.', 401);
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    const parsed = profilePreferencesSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError('VALIDATION_ERROR', 'Invalid preferences.', 400);
    }

    const supabase = getAdminSupabaseClient();
    const { data: updated, error } = await supabase
      .from('profiles')
      .update({ notify_activity: parsed.data.notify_activity })
      .eq('id', personId)
      .select('id, notify_activity')
      .single();

    if (error) {
      return jsonError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json({ ok: true, profile: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update preferences.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
