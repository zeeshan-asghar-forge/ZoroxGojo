import { NextRequest, NextResponse } from 'next/server';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { jsonError, profileGoalsSchema } from '@/lib/validation';

export async function PATCH(req: NextRequest) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError(
        'UNAUTHORIZED',
        'Please sign in with your PIN to update your goals.',
        401
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    const parsed = profileGoalsSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid goal values.',
        400,
        { fieldErrors: parsed.error.flatten().fieldErrors }
      );
    }

    const supabase = getAdminSupabaseClient();
    const { data: updated, error } = await supabase
      .from('profiles')
      .update(parsed.data)
      .eq('id', personId)
      .select('*')
      .single();

    if (error) {
      return jsonError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json({ ok: true, profile: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update goals.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
