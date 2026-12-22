import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  CHALLENGE_MAX_EXERCISES,
  CHALLENGE_MAX_NAME_LENGTH,
  CHALLENGE_MAX_SETS_PER_EXERCISE,
  CHALLENGE_MAX_STAKE_LENGTH,
} from './challenges';
import { isAllowedEntryDate, isValidDateString } from './dates';
import type { DailyLog, PersonId } from './types';

export type ApiErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'RATE_LIMITED'
  | 'VALIDATION_ERROR'
  | 'DATE_OUT_OF_WINDOW'
  | 'NOT_FOUND'
  | 'CONFLICT'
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
  notify: z.boolean().optional(),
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

const challengeExerciseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Exercise name is required.')
    .max(CHALLENGE_MAX_NAME_LENGTH, 'Exercise name is too long.'),
  unit: z.enum(['reps', 'seconds']),
  sets: z
    .number()
    .int('Sets must be a whole number.')
    .min(1, 'At least 1 set is required.')
    .max(CHALLENGE_MAX_SETS_PER_EXERCISE, 'At most 10 sets per exercise.'),
  target: z
    .number()
    .int('Target must be a whole number.')
    .min(1, 'Target must be at least 1.')
    .max(600, 'Target is too large.'),
});

export const challengeCreateSchema = z
  .object({
    exercises: z
      .array(challengeExerciseSchema)
      .min(1, 'Add at least one exercise.')
      .max(CHALLENGE_MAX_EXERCISES, 'A challenge can have at most 6 exercises.'),
    durationHours: z.union([z.literal(6), z.literal(12), z.literal(24), z.literal(48), z.literal(72), z.literal(168)]),
    stake: z
      .string()
      .trim()
      .max(CHALLENGE_MAX_STAKE_LENGTH, 'Stake must be 80 characters or fewer.')
      .optional()
      .nullable()
      .transform((v) => (v && v.length > 0 ? v : null)),
  })
  .superRefine((data, ctx) => {
    data.exercises.forEach((ex, i) => {
      const maxTarget = ex.unit === 'seconds' ? 600 : 200;
      if (ex.target > maxTarget) {
        ctx.addIssue({
          code: 'custom',
          message:
            ex.unit === 'seconds'
              ? 'Timed targets can be at most 600 seconds.'
              : 'Rep targets can be at most 200.',
          path: ['exercises', i, 'target'],
        });
      }
      const minTarget = ex.unit === 'seconds' ? 5 : 1;
      if (ex.target < minTarget) {
        ctx.addIssue({
          code: 'custom',
          message:
            ex.unit === 'seconds'
              ? 'Timed targets must be at least 5 seconds.'
              : 'Rep targets must be at least 1.',
          path: ['exercises', i, 'target'],
        });
      }
    });
  });

export type ChallengeCreateInput = z.infer<typeof challengeCreateSchema>;

export const challengeRespondSchema = z.object({
  action: z.enum(['accept', 'reject']),
});

export const challengeSetSchema = z.object({
  exerciseId: z.string().uuid('Invalid exercise id.'),
  setNumber: z.number().int().min(1).max(10),
});

export const challengeUndoSchema = z.object({}).strict();

export const nudgeSchema = z.object({}).strict();

export const pushSubscribeSchema = z.object({
  endpoint: z.string().url('Invalid push endpoint.').max(2000),
  keys: z.object({
    p256dh: z.string().min(1).max(500),
    auth: z.string().min(1).max(500),
  }),
  userAgent: z.string().max(500).optional().nullable(),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url('Invalid push endpoint.').max(2000),
});

export const profilePreferencesSchema = z.object({
  notify_activity: z.boolean(),
});

export const notificationsReadSchema = z.object({
  ids: z.array(z.string().uuid()).max(200).optional(),
});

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
