import { NextRequest, NextResponse } from 'next/server';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import type { DailyLog } from '@/lib/types';
import {
  buildMergedDailyLogPayload,
  dailyLogUpsertSchema,
  jsonError,
  validateEntryDateWindow,
} from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError(
        'UNAUTHORIZED',
        'Please sign in with your PIN to log daily stats.',
        401
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    const parsed = dailyLogUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid daily log values.',
        400,
        { fieldErrors: parsed.error.flatten().fieldErrors }
      );
    }

    const windowError = validateEntryDateWindow(parsed.data.logDate);
    if (windowError) {
      return jsonError('DATE_OUT_OF_WINDOW', windowError, 400);
    }

    const supabase = getAdminSupabaseClient();

    const { data: existingRow, error: fetchError } = await supabase
      .from('daily_logs')
      .select('*')
      .eq('person_id', personId)
      .eq('log_date', parsed.data.logDate)
      .maybeSingle();

    if (fetchError) {
      return jsonError('INTERNAL_ERROR', fetchError.message, 500);
    }

    const payload = buildMergedDailyLogPayload(
      personId,
      parsed.data,
      (existingRow as DailyLog | null) ?? null
    );

    const { data: savedRow, error: upsertError } = await supabase
      .from('daily_logs')
      .upsert(payload, { onConflict: 'person_id,log_date' })
      .select('*')
      .single();

    if (upsertError) {
      return jsonError('INTERNAL_ERROR', upsertError.message, 500);
    }

    return NextResponse.json({ ok: true, log: savedRow });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save daily log.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
