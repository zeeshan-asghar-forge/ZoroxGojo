import { NextRequest, NextResponse } from 'next/server';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import {
  jsonError,
  validateEntryDateWindow,
  workoutCreateSchema,
} from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError(
        'UNAUTHORIZED',
        'Please sign in with your PIN to log a workout.',
        401
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    const parsed = workoutCreateSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid workout details.',
        400,
        { fieldErrors: parsed.error.flatten().fieldErrors }
      );
    }

    const windowError = validateEntryDateWindow(parsed.data.logDate);
    if (windowError) {
      return jsonError('DATE_OUT_OF_WINDOW', windowError, 400);
    }

    const supabase = getAdminSupabaseClient();

    const { data: inserted, error } = await supabase
      .from('workouts')
      .insert({
        person_id: personId,
        log_date: parsed.data.logDate,
        type: parsed.data.type,
        duration_min: parsed.data.duration_min,
        intensity: parsed.data.intensity,
        calories: parsed.data.calories ?? null,
        note: parsed.data.note ?? null,
      })
      .select('*')
      .single();

    if (error) {
      return jsonError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json({ ok: true, workout: inserted }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to log workout.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
