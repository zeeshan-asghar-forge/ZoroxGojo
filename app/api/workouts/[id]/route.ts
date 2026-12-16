import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { jsonError, validateEntryDateWindow } from '@/lib/validation';

const uuidSchema = z.string().uuid('Invalid workout id.');

export async function DELETE(
  _req: NextRequest,
  ctx: RouteContext<'/api/workouts/[id]'>
) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError(
        'UNAUTHORIZED',
        'Please sign in with your PIN to delete a workout.',
        401
      );
    }

    const { id } = await ctx.params;
    const idCheck = uuidSchema.safeParse(id);
    if (!idCheck.success) {
      return jsonError('VALIDATION_ERROR', 'Invalid workout id.', 400);
    }

    const supabase = getAdminSupabaseClient();
    const { data: workout, error: fetchError } = await supabase
      .from('workouts')
      .select('id, person_id, log_date')
      .eq('id', idCheck.data)
      .maybeSingle();

    if (fetchError) {
      return jsonError('INTERNAL_ERROR', fetchError.message, 500);
    }

    if (!workout) {
      return jsonError('NOT_FOUND', 'Workout not found.', 404);
    }

    if (workout.person_id !== personId) {
      return jsonError(
        'FORBIDDEN',
        'You can only delete your own workouts.',
        403
      );
    }

    const windowError = validateEntryDateWindow(workout.log_date);
    if (windowError) {
      return jsonError(
        'DATE_OUT_OF_WINDOW',
        'Workouts can only be deleted inside the 3-day edit window.',
        400
      );
    }

    const { error: deleteError } = await supabase
      .from('workouts')
      .delete()
      .eq('id', workout.id)
      .eq('person_id', personId);

    if (deleteError) {
      return jsonError('INTERNAL_ERROR', deleteError.message, 500);
    }

    return NextResponse.json({ ok: true, deletedId: workout.id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete workout.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
