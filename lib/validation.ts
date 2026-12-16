import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isAllowedEntryDate, isValidDateString } from './dates';
import type { DailyLog, PersonId } from './types';

export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'RATE_LIMITED'
  | 'VALIDATION_ERROR'
  | 'DATE_OUT_OF_WINDOW'
  | 'NOT_FOUND'
  | 'INTERNAL_ERROR';

export interface ApiErrorPayload {
  error: {
    code: ApiErrorCode;
    message: string;
    fieldErrors?: Record<string, string[]>;
    retryAt?: string;
    retryAfterSeconds?: number;
  };
}

export function jsonError(
  code: ApiErrorCode,
  message: string,
  status: number,
  extra?: Omit<ApiErrorPayload['error'], 'code' | 'message'>,
  headers?: HeadersInit
): NextResponse<ApiErrorPayload> {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...extra,
      },
    },
    { status, headers }
  );
}

const dateStringSchema = z
  .string()
  .trim()
  .refine(isValidDateString, 'Invalid calendar date (expected YYYY-MM-DD).');

const nullableTrimmedText = (maxLen: number) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed.slice(0, maxLen);
    });

export const loginSchema = z.object({
  personId: z.enum(['a', 'b'], {
    message: 'Select a valid profile.',
  }),
  pin: z
    .string()
    .trim()
    .min(1, 'Enter your PIN.')
    .max(64, 'PIN is too long.'),
});

export const dailyLogUpsertSchema = z.object({
  logDate: dateStringSchema,
  steps: z.number().int().min(0).max(100000).nullable().optional(),
  water_liters: z.number().min(0).max(15).nullable().optional(),
  sleep_hours: z.number().min(0).max(24).nullable().optional(),
  weight_kg: z.number().min(20).max(300).nullable().optional(),
  calories_burned: z.number().int().min(0).max(10000).nullable().optional(),
  mood: z.number().int().min(1).max(5).nullable().optional(),
  notes: nullableTrimmedText(280),
});

export type DailyLogUpsertInput = z.infer<typeof dailyLogUpsertSchema>;

export const workoutCreateSchema = z.object({
  logDate: dateStringSchema,
  type: z
    .string()
    .trim()
    .min(1, 'Workout type is required.')
    .max(40, 'Workout type must be 40 characters or fewer.'),
  duration_min: z
    .number()
    .int('Duration must be a whole number of minutes.')
    .min(1, 'Duration must be at least 1 minute.')
    .max(600, 'Duration cannot exceed 600 minutes.'),
  intensity: z.number().int().min(1).max(5),
  calories: z.number().int().min(0).max(10000).nullable().optional(),
  note: nullableTrimmedText(140),
});

export const profileGoalsSchema = z
  .object({
    goal_steps: z.number().int().min(1000).max(100000).optional(),
    goal_water_l: z.number().min(0.5).max(15).optional(),
    goal_sleep_h: z.number().min(1).max(24).optional(),
    goal_workout_min: z.number().int().min(5).max(600).optional(),
  })
  .refine(
    (d) =>
      d.goal_steps !== undefined ||
      d.goal_water_l !== undefined ||
      d.goal_sleep_h !== undefined ||
      d.goal_workout_min !== undefined,
    { message: 'Provide at least one goal to update.' }
  );

export function validateEntryDateWindow(
  dateStr: string,
  now: Date = new Date()
): string | null {
  if (!isAllowedEntryDate(dateStr, now)) {
    return 'Entries can only be logged or modified for today and the previous 2 days (Asia/Karachi time).';
  }
  return null;
}

/**
 * Merges provided fields onto an existing daily_logs row without overwriting omitted fields with null.
 * Only keys explicitly set to null in `input` clear existing values.
 */
export function buildMergedDailyLogPayload(
  personId: PersonId,
  input: DailyLogUpsertInput,
  existing: DailyLog | null
) {
  return {
    person_id: personId,
    log_date: input.logDate,
    steps: input.steps !== undefined ? input.steps : (existing?.steps ?? null),
    water_liters:
      input.water_liters !== undefined
        ? input.water_liters
        : (existing?.water_liters ?? null),
    sleep_hours:
      input.sleep_hours !== undefined
        ? input.sleep_hours
        : (existing?.sleep_hours ?? null),
    weight_kg:
      input.weight_kg !== undefined
        ? input.weight_kg
        : (existing?.weight_kg ?? null),
    calories_burned:
      input.calories_burned !== undefined
        ? input.calories_burned
        : (existing?.calories_burned ?? null),
    mood: input.mood !== undefined ? input.mood : (existing?.mood ?? null),
    notes: input.notes !== undefined ? input.notes : (existing?.notes ?? null),
  };
}
