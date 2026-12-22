import { describe, expect, it } from 'vitest';
import type { DailyLog } from '@/lib/types';
import {
  buildMergedDailyLogPayload,
  dailyLogUpsertSchema,
  profileGoalsSchema,
  validateEntryDateWindow,
  workoutCreateSchema,
} from '@/lib/validation';

describe('Write rules and Zod validation', () => {
  it('merges partial daily_log updates without overwriting omitted fields with null', () => {
    const existing: DailyLog = {
      id: 'log-1',
      person_id: 'a',
      log_date: '2026-12-16',
      steps: 8500,
      water_liters: 2.5,
      sleep_hours: 7.5,
      weight_kg: 74.2,
      calories_burned: 450,
      mood: 4,
      notes: 'Morning walk',
      created_at: '2026-12-16T05:00:00.000Z',
      updated_at: '2026-12-16T05:00:00.000Z',
    };

    const parsed = dailyLogUpsertSchema.parse({
      logDate: '2026-12-16',
      steps: 10200,
      notes: '', // explicit clear
    });

    const merged = buildMergedDailyLogPayload('a', parsed, existing);
    expect(merged).toEqual({
      person_id: 'a',
      log_date: '2026-12-16',
      steps: 10200,
      water_liters: 2.5,
      sleep_hours: 7.5,
      weight_kg: 74.2,
      calories_burned: 450,
      mood: 4,
      notes: null,
    });
  });

  it('rejects out-of-range metric values and accepts boundary values', () => {
    expect(
      dailyLogUpsertSchema.safeParse({ logDate: '2026-12-16', steps: -1 }).success
    ).toBe(false);
    expect(
      dailyLogUpsertSchema.safeParse({ logDate: '2026-12-16', steps: 100001 }).success
    ).toBe(false);
    expect(
      dailyLogUpsertSchema.safeParse({ logDate: '2026-12-16', water_liters: 15.1 }).success
    ).toBe(false);
    expect(
      dailyLogUpsertSchema.safeParse({ logDate: '2026-12-16', sleep_hours: 24.5 }).success
    ).toBe(false);
    expect(
      dailyLogUpsertSchema.safeParse({ logDate: '2026-12-16', weight_kg: 19.5 }).success
    ).toBe(false);
    expect(
      dailyLogUpsertSchema.safeParse({ logDate: '2026-12-16', mood: 6 }).success
    ).toBe(false);

    const valid = dailyLogUpsertSchema.safeParse({
      logDate: '2026-12-16',
      steps: 100000,
      water_liters: 15,
      sleep_hours: 24,
      weight_kg: 20,
      calories_burned: 10000,
      mood: 5,
      notes: '  Strong finish  ',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.notes).toBe('Strong finish');
    }
  });

  it('rejects entry dates older than 2 days ago', () => {
    const now = new Date('2026-12-16T06:00:00.000Z'); // 11:00 PKT Dec 16
    expect(validateEntryDateWindow('2026-12-16', now)).toBeNull();
    expect(validateEntryDateWindow('2026-12-15', now)).toBeNull();
    expect(validateEntryDateWindow('2026-12-14', now)).toBeNull();
    expect(validateEntryDateWindow('2026-12-13', now)).not.toBeNull();
    expect(validateEntryDateWindow('2026-12-17', now)).not.toBeNull();
  });

  it('validates workout and profile goal schemas', () => {
    expect(
      workoutCreateSchema.safeParse({
        logDate: '2026-12-16',
        type: 'Run',
        duration_min: 601,
        intensity: 3,
      }).success
    ).toBe(false);

    expect(
      workoutCreateSchema.safeParse({
        logDate: '2026-12-16',
        type: '  Cricket ',
        duration_min: 45,
        intensity: 4,
        calories: 320,
        note: '  Evening net session  ',
      }).success
    ).toBe(true);

    expect(profileGoalsSchema.safeParse({}).success).toBe(false);
    expect(profileGoalsSchema.safeParse({ goal_steps: 12000 }).success).toBe(true);
  });

  it('accepts an optional notify flag on workout creation', () => {
    const base = {
      logDate: '2026-12-16',
      type: 'Gym',
      duration_min: 30,
      intensity: 3,
    };
    const silent = workoutCreateSchema.safeParse({ ...base, notify: false });
    expect(silent.success).toBe(true);
    if (silent.success) expect(silent.data.notify).toBe(false);

    const loud = workoutCreateSchema.safeParse({ ...base, notify: true });
    expect(loud.success).toBe(true);

    const absent = workoutCreateSchema.safeParse(base);
    expect(absent.success).toBe(true);
    if (absent.success) expect(absent.data.notify).toBeUndefined();

    expect(workoutCreateSchema.safeParse({ ...base, notify: 'yes' }).success).toBe(false);
  });
});
