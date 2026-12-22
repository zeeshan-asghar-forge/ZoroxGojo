import { NextRequest, NextResponse } from 'next/server';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { jsonError, pushSubscribeSchema, pushUnsubscribeSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in to enable notifications.', 401);
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    const parsed = pushSubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid subscription.',
        400,
        { fieldErrors: parsed.error.flatten().fieldErrors }
      );
    }

    const supabase = getAdminSupabaseClient();
    const { error } = await supabase.from('push_subscriptions').upsert(
      {
        person_id: personId,
        endpoint: parsed.data.endpoint,
        p256dh: parsed.data.keys.p256dh,
        auth: parsed.data.keys.auth,
        user_agent: parsed.data.userAgent ?? null,
      },
      { onConflict: 'endpoint' }
    );

    if (error) {
      return jsonError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save subscription.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in to manage notifications.', 401);
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    const parsed = pushUnsubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError('VALIDATION_ERROR', 'Invalid endpoint.', 400);
    }

    const supabase = getAdminSupabaseClient();
    const { error } = await supabase
      .from('push_subscriptions')
      .delete()
      .eq('endpoint', parsed.data.endpoint)
      .eq('person_id', personId);

    if (error) {
      return jsonError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to remove subscription.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
