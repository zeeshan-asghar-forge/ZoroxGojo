import { describe, expect, it } from 'vitest';
import {
  allowedChallengeActions,
  CHALLENGE_EXERCISE_PRESETS,
  challengeTargetStep,
  challengeTitle,
  clampChallengeTarget,
  checkSetTiming,
  computeHeadToHead,
  computeWinStreaks,
  decideChallengeOutcome,
  minSecondsBetweenSets,
  summarizeExercises,
  totalChallengeSets,
} from '@/lib/challenges';
import { getWeekStartDateString } from '@/lib/dates';
import { CHALLENGE_WIN_POINTS } from '@/lib/scoring-config';
import {
  calculatePersonWeeklyScore,
  calculateWeeklyStanding,
  karachiWeekStartForTimestamp,
} from '@/lib/scoring';
import type {
  Challenge,
  ChallengeExercise,
  ChallengeProgress,
  Workout,
} from '@/lib/types';
import {
  challengeCreateSchema,
  challengeRespondSchema,
  challengeSetSchema,
} from '@/lib/validation';

function makeExercise(
  overrides: Partial<ChallengeExercise> & { name: string }
): ChallengeExercise {
  return {
    id: overrides.id ?? `ex-${overrides.name}`,
    challenge_id: 'ch-1',
    position: 1,
    unit: 'reps',
    sets: 1,
    target: 10,
    ...overrides,
  };
}

function makeChallenge(overrides: Partial<Challenge> = {}): Challenge {
  return {
    id: 'ch-1',
    challenger_id: 'a',
    opponent_id: 'b',
    title: 'Test challenge',
    stake: null,
    status: 'pending',
    duration_hours: 24,
    created_at: '2026-12-20T00:00:00.000Z',
    pending_expires_at: '2026-12-21T00:00:00.000Z',
    responded_at: null,
    started_at: null,
    deadline_at: null,
    completed_at: null,
    winner_id: null,
    result: null,
    ...overrides,
  };
}

function makeProgress(
  person_id: 'a' | 'b',
  exercise_id: string,
  set_number: number,
  completed_at = '2026-12-21T10:00:00.000Z'
): ChallengeProgress {
  return {
    id: `p-${person_id}-${exercise_id}-${set_number}`,
    challenge_id: 'ch-1',
    person_id,
    exercise_id,
    set_number,
    completed_at,
  };
}

describe('Challenge zod validation', () => {
  const validExercise = { name: 'Push-ups', unit: 'reps', sets: 3, target: 20 };

  it('accepts a valid prescription', () => {
    const res = challengeCreateSchema.safeParse({
      exercises: [validExercise, { name: 'Plank', unit: 'seconds', sets: 2, target: 60 }],
      durationHours: 24,
      stake: 'Loser buys lunch',
    });
    expect(res.success).toBe(true);
  });

  it('rejects empty exercise list and too many exercises', () => {
    expect(
      challengeCreateSchema.safeParse({ exercises: [], durationHours: 24 }).success
    ).toBe(false);
    const six = Array.from({ length: 7 }, (_, i) => ({
      ...validExercise,
      name: `Ex ${i}`,
    }));
    expect(
      challengeCreateSchema.safeParse({ exercises: six, durationHours: 24 }).success
    ).toBe(false);
  });

  it('enforces per-unit target bounds', () => {
    expect(
      challengeCreateSchema.safeParse({
        exercises: [{ ...validExercise, target: 201 }],
        durationHours: 24,
      }).success
    ).toBe(false);
    expect(
      challengeCreateSchema.safeParse({
        exercises: [{ name: 'Plank', unit: 'seconds', sets: 1, target: 4 }],
        durationHours: 24,
      }).success
    ).toBe(false);
    expect(
      challengeCreateSchema.safeParse({
        exercises: [{ name: 'Plank', unit: 'seconds', sets: 1, target: 601 }],
        durationHours: 24,
      }).success
    ).toBe(false);
  });

  it('rejects invalid durations, long stakes, and long names', () => {
    expect(
      challengeCreateSchema.safeParse({
        exercises: [validExercise],
        durationHours: 5,
      }).success
    ).toBe(false);
    expect(
      challengeCreateSchema.safeParse({
        exercises: [validExercise],
        durationHours: 24,
        stake: 'x'.repeat(81),
      }).success
    ).toBe(false);
    expect(
      challengeCreateSchema.safeParse({
        exercises: [{ ...validExercise, name: 'x'.repeat(31) }],
        durationHours: 24,
      }).success
    ).toBe(false);
  });

  it('validates respond and set payloads', () => {
    expect(challengeRespondSchema.safeParse({ action: 'accept' }).success).toBe(true);
    expect(challengeRespondSchema.safeParse({ action: 'maybe' }).success).toBe(false);
    expect(
      challengeSetSchema.safeParse({
        exerciseId: '123e4567-e89b-42d3-a456-426614174000',
        setNumber: 2,
      }).success
    ).toBe(true);
    expect(
      challengeSetSchema.safeParse({
        exerciseId: 'not-a-uuid',
        setNumber: 2,
      }).success
    ).toBe(false);
  });
});

describe('Anti-cheat timing rule', () => {
  it('uses 0.75s per rep and full seconds for timed sets', () => {
    expect(minSecondsBetweenSets('reps', 20)).toBe(15);
    expect(minSecondsBetweenSets('reps', 10)).toBe(7.5);
    expect(minSecondsBetweenSets('seconds', 60)).toBe(60);
  });

  it('rejects a first set completed before the minimum from challenge start', () => {
    const res = checkSetTiming({
      unit: 'reps',
      target: 20, // needs 15s
      previousCompletedAt: null,
      startedAt: '2026-12-21T10:00:00.000Z',
      now: new Date('2026-12-21T10:00:10.000Z'),
    });
    expect(res.allowed).toBe(false);
    expect(res.waitSeconds).toBeCloseTo(5);
  });

  it('allows a set once enough time has passed since the previous set', () => {
    const res = checkSetTiming({
      unit: 'seconds',
      target: 30,
      previousCompletedAt: '2026-12-21T10:00:00.000Z',
      startedAt: '2026-12-21T09:00:00.000Z',
      now: new Date('2026-12-21T10:00:31.000Z'),
    });
    expect(res.allowed).toBe(true);
  });
});

describe('Winner and draw logic', () => {
  const exercises = [makeExercise({ name: 'Push-ups', sets: 2, target: 10 })];

  it('declares a winner when one player completes every set', () => {
    const progress = [
      makeProgress('a', 'ex-Push-ups', 1),
      makeProgress('a', 'ex-Push-ups', 2),
      makeProgress('b', 'ex-Push-ups', 1),
    ];
    const res = decideChallengeOutcome({ exercises, progress });
    expect(res.winnerId).toBe('a');
    expect(res.completedCountA).toBe(2);
    expect(res.completedCountB).toBe(1);
  });

  it('returns no winner before anyone finishes (draw on expiry)', () => {
    const progress = [makeProgress('a', 'ex-Push-ups', 1)];
    const res = decideChallengeOutcome({ exercises, progress });
    expect(res.winnerId).toBeNull();
  });

  it('counts total sets across multiple exercises', () => {
    const multi = [
      makeExercise({ name: 'Push-ups', sets: 3 }),
      makeExercise({ name: 'Squats', sets: 2 }),
    ];
    expect(totalChallengeSets(multi)).toBe(5);
    const progress = [
      ...[1, 2, 3].map((n) => makeProgress('b', 'ex-Push-ups', n)),
      ...[1, 2].map((n) => makeProgress('b', 'ex-Squats', n)),
    ];
    expect(decideChallengeOutcome({ exercises: multi, progress }).winnerId).toBe('b');
  });
});

describe('State transition rules', () => {
  const now = new Date('2026-12-21T12:00:00.000Z');
  const pending = makeChallenge({
    status: 'pending',
    pending_expires_at: '2026-12-22T00:00:00.000Z',
  });

  it('opponent can accept/reject a live pending challenge; challenger can cancel', () => {
    expect(allowedChallengeActions(pending, 'b', now)).toEqual(['accept', 'reject']);
    expect(allowedChallengeActions(pending, 'a', now)).toEqual(['cancel']);
  });

  it('expired pending challenges allow no actions', () => {
    const expired = makeChallenge({
      status: 'pending',
      pending_expires_at: '2026-12-21T11:00:00.000Z',
    });
    expect(allowedChallengeActions(expired, 'b', now)).toEqual([]);
    expect(allowedChallengeActions(expired, 'a', now)).toEqual(['cancel']);
  });

  it('active challenges allow set completion until the deadline', () => {
    const active = makeChallenge({
      status: 'active',
      started_at: '2026-12-21T10:00:00.000Z',
      deadline_at: '2026-12-22T10:00:00.000Z',
    });
    expect(allowedChallengeActions(active, 'a', now)).toEqual([
      'complete_set',
      'undo_set',
    ]);
    const pastDeadline = makeChallenge({
      status: 'active',
      deadline_at: '2026-12-21T11:00:00.000Z',
    });
    expect(allowedChallengeActions(pastDeadline, 'a', now)).toEqual([]);
  });

  it('finished challenges allow no mutations', () => {
    for (const status of ['completed', 'rejected', 'cancelled', 'expired'] as const) {
      const ch = makeChallenge({ status });
      expect(allowedChallengeActions(ch, 'a', now)).toEqual([]);
      expect(allowedChallengeActions(ch, 'b', now)).toEqual([]);
    }
  });

  it('pending delete is challenger-only and pending-only', () => {
    const pending = makeChallenge({ status: 'pending' });
    // Sender can delete (cancel) a pending challenge.
    expect(allowedChallengeActions(pending, 'a', now)).toContain('cancel');
    // Recipient cannot delete the sender's pending challenge.
    expect(allowedChallengeActions(pending, 'b', now)).not.toContain('cancel');
    // Accepted/active/completed challenges cannot be deleted by anyone.
    for (const status of ['active', 'completed', 'rejected', 'cancelled', 'expired'] as const) {
      const ch = makeChallenge({ status });
      expect(allowedChallengeActions(ch, 'a', now)).not.toContain('cancel');
      expect(allowedChallengeActions(ch, 'b', now)).not.toContain('cancel');
    }
  });
});

describe('Challenge builder exercise helpers', () => {
  it('includes Triceps and Biceps presets', () => {
    const names = CHALLENGE_EXERCISE_PRESETS.map((p) => p.name);
    expect(names).toContain('Triceps');
    expect(names).toContain('Biceps');
  });

  it('steps reps by 1 and seconds by 5', () => {
    expect(challengeTargetStep('reps')).toBe(1);
    expect(challengeTargetStep('seconds')).toBe(5);
  });

  it('clamps targets to per-unit bounds', () => {
    expect(clampChallengeTarget('reps', 0)).toBe(1);
    expect(clampChallengeTarget('reps', 250)).toBe(200);
    expect(clampChallengeTarget('seconds', 3)).toBe(5);
    expect(clampChallengeTarget('seconds', 700)).toBe(600);
    expect(clampChallengeTarget('seconds', 30)).toBe(30);
  });
});

describe('Head-to-head record and streaks', () => {
  it('counts wins, losses and draws per player', () => {
    const challenges = [
      makeChallenge({ id: '1', status: 'completed', winner_id: 'a', result: 'win', completed_at: '2026-12-10T10:00:00.000Z' }),
      makeChallenge({ id: '2', status: 'completed', winner_id: 'b', result: 'win', completed_at: '2026-12-11T10:00:00.000Z' }),
      makeChallenge({ id: '3', status: 'expired', result: 'draw', completed_at: '2026-12-12T10:00:00.000Z' }),
      makeChallenge({ id: '4', status: 'pending' }), // ignored
    ];
    const h2h = computeHeadToHead(challenges);
    expect(h2h.a).toEqual({ wins: 1, losses: 1, draws: 1 });
    expect(h2h.b).toEqual({ wins: 1, losses: 1, draws: 1 });
  });

  it('computes current win streaks most-recent-first', () => {
    const challenges = [
      makeChallenge({ id: '1', status: 'completed', winner_id: 'a', result: 'win', completed_at: '2026-12-08T10:00:00.000Z' }),
      makeChallenge({ id: '2', status: 'completed', winner_id: 'a', result: 'win', completed_at: '2026-12-09T10:00:00.000Z' }),
      makeChallenge({ id: '3', status: 'completed', winner_id: 'b', result: 'win', completed_at: '2026-12-10T10:00:00.000Z' }),
    ];
    expect(computeWinStreaks(challenges)).toEqual({ a: 0, b: 1 });
  });
});

describe('Challenge summaries', () => {
  it('formats the prescription summary', () => {
    const exercises = [
      makeExercise({ name: 'Push-ups', sets: 4, target: 20 }),
      makeExercise({ name: 'Squats', sets: 3, target: 30 }),
    ];
    expect(summarizeExercises(exercises)).toBe('4 x 20 push-ups, 3 x 30 squats');
    expect(challengeTitle(exercises)).toBe('4 x 20 push-ups, 3 x 30 squats');
  });
});

describe('Challenge bonus in weekly scoring', () => {
  it('adds CHALLENGE_WIN_POINTS in the Karachi week of completion', () => {
    const weekStart = '2026-12-14';
    const wins = [
      { winner_id: 'a' as const, completed_at: '2026-12-16T10:00:00.000Z' }, // Wed same week
      { winner_id: 'a' as const, completed_at: '2026-12-21T05:00:00.000Z' }, // next Mon 10:00 PKT
    ];
    const score = calculatePersonWeeklyScore('a', weekStart, [], [], wins);
    expect(score.challengeBonus).toBe(CHALLENGE_WIN_POINTS);
    expect(score.total).toBe(CHALLENGE_WIN_POINTS);
  });

  it('attributes a Sunday 23:59 vs Monday 00:00 Karachi completion to the right week', () => {
    // 2026-12-20T18:30:00Z = Sunday 23:30 PKT -> week of Dec 14
    // 2026-12-20T19:30:00Z = Monday 00:30 PKT -> week of Dec 21
    const sundayWin = {
      winner_id: 'b' as const,
      completed_at: '2026-12-20T18:30:00.000Z',
    };
    const mondayWin = {
      winner_id: 'b' as const,
      completed_at: '2026-12-20T19:30:00.000Z',
    };

    expect(karachiWeekStartForTimestamp(sundayWin.completed_at)).toBe('2026-12-14');
    expect(karachiWeekStartForTimestamp(mondayWin.completed_at)).toBe('2026-12-21');

    const prevWeek = calculateWeeklyStanding(
      '2026-12-14',
      [],
      [] as Workout[],
      new Date('2026-12-21T00:00:00.000Z'),
      [sundayWin, mondayWin]
    );
    const nextWeek = calculateWeeklyStanding(
      '2026-12-21',
      [],
      [] as Workout[],
      new Date('2026-12-21T00:00:00.000Z'),
      [sundayWin, mondayWin]
    );

    expect(prevWeek.scores.b.challengeBonus).toBe(CHALLENGE_WIN_POINTS);
    expect(nextWeek.scores.b.challengeBonus).toBe(CHALLENGE_WIN_POINTS);
    expect(prevWeek.scores.a.challengeBonus).toBe(0);
    expect(getWeekStartDateString('2026-12-20')).toBe('2026-12-14');
  });
});
