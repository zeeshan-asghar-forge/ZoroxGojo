/**
 * Development-only fixture data for visual QA (screenshots, axe, Lighthouse).
 *
 * Enabled exclusively by DEMO_FIXTURES=1 while NODE_ENV !== 'production'.
 * next.config.ts fails the production build if DEMO_FIXTURES is set, so this
 * code can never ship to production. It only feeds the existing read paths —
 * it does not touch auth, scoring, or the database.
 */
import { addDaysToDateString, getKarachiDateString } from './dates';
import type {
  Challenge,
  ChallengeExercise,
  ChallengeProgress,
  DailyLog,
  PersonId,
  Profile,
  Workout,
} from './types';
import type { AppNotification } from './types';

export function isFixtureMode(): boolean {
  return process.env.DEMO_FIXTURES === '1' && process.env.NODE_ENV !== 'production';
}

/* Deterministic PRNG so screenshots are stable run to run. */
function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20240607);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];

const DAY_MS = 24 * 60 * 60 * 1000;

function isoDaysAgo(now: Date, days: number, hourOffset = 0): string {
  return new Date(now.getTime() - days * DAY_MS + hourOffset * 3_600_000).toISOString();
}

function dateDaysAgo(now: Date, days: number): string {
  return addDaysToDateString(getKarachiDateString(now), -days);
}

let fixtureCache:
  | {
      profiles: Profile[];
      logs: DailyLog[];
      workouts: Workout[];
      challengeWins: { winner_id: PersonId; completed_at: string }[];
      challenges: Challenge[];
      exercises: ChallengeExercise[];
      progress: ChallengeProgress[];
      notifications: AppNotification[];
    }
  | null = null;

export function getFixtureData() {
  if (fixtureCache) return fixtureCache;

  const now = new Date();

  const profiles: Profile[] = [
    {
      id: 'a',
      display_name: 'Zeeshan',
      color: '#FF9F0A',
      goal_steps: 10000,
      goal_water_l: 3,
      goal_sleep_h: 8,
      goal_workout_min: 45,
      notify_activity: true,
      updated_at: isoDaysAgo(now, 0, -2),
    },
    {
      id: 'b',
      display_name: 'Hamza',
      color: '#0A84FF',
      goal_steps: 8000,
      goal_water_l: 2.5,
      goal_sleep_h: 7.5,
      goal_workout_min: 30,
      notify_activity: true,
      updated_at: isoDaysAgo(now, 0, -5),
    },
  ];

  const workoutTypes = ['Run', 'Gym', 'Cycling', 'HIIT', 'Football', 'Yoga', 'Walk'] as const;
  const logs: DailyLog[] = [];
  const workouts: Workout[] = [];
  let seq = 0;
  const uuid = (n: number) =>
    `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

  for (let d = 27; d >= 0; d -= 1) {
    const dateStr = dateDaysAgo(now, d);
    for (const pid of ['a', 'b'] as const) {
      // Skip some days for realism (never skip today for player A).
      const skipChance = pid === 'a' && d === 0 ? 0 : pid === 'b' && d === 0 ? 0.4 : 0.18;
      if (rand() < skipChance && !(pid === 'a' && d <= 1)) continue;

      const isToday = d === 0;
      const baseSteps = pid === 'a' ? 9000 + rand() * 6000 : 6000 + rand() * 5000;
      const steps = Math.round(baseSteps / 100) * 100;
      const water = Math.round((1.5 + rand() * 2.5) * 10) / 10;
      const sleep = Math.round((6 + rand() * 3.5) * 10) / 10;
      const weight = pid === 'a' ? 78 + rand() * 1.5 : 84 + rand() * 2;
      const mood = 1 + Math.floor(rand() * 5);

      logs.push({
        id: uuid(seq++),
        person_id: pid,
        log_date: dateStr,
        steps: isToday && pid === 'b' ? null : steps,
        water_liters: isToday && pid === 'b' ? null : water,
        sleep_hours: isToday ? null : sleep,
        weight_kg: Math.round(weight * 10) / 10,
        calories_burned: Math.round(1800 + rand() * 900),
        mood: isToday && pid === 'b' ? null : mood,
        notes: rand() < 0.15 ? pick(['Felt strong today', 'Long day at work', 'Good sleep']) : null,
        created_at: isoDaysAgo(now, d, -8),
        updated_at: isoDaysAgo(now, d, -1),
      });

      // 0-2 workouts per day
      const workoutCount = rand() < 0.55 ? 1 : rand() < 0.8 ? 2 : 0;
      for (let w = 0; w < workoutCount; w += 1) {
        const type = pick(workoutTypes);
        const duration = Math.round((15 + rand() * 60) / 5) * 5;
        workouts.push({
          id: uuid(seq++),
          person_id: pid,
          log_date: dateStr,
          type,
          duration_min: duration,
          intensity: 1 + Math.floor(rand() * 5),
          calories: rand() < 0.5 ? Math.round(duration * (6 + rand() * 6)) : null,
          note: rand() < 0.2 ? 'Morning session' : null,
          created_at: isoDaysAgo(now, d, -6 + w),
        });
      }
    }
  }

  // ---- Challenges ----
  const challenges: Challenge[] = [];
  const exercises: ChallengeExercise[] = [];
  const progress: ChallengeProgress[] = [];
  let pseq = 0;
  const exId = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;
  const chId = (n: number) => `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`;

  const addChallenge = (
    n: number,
    challenger: PersonId,
    status: Challenge['status'],
    opts: {
      daysAgo: number;
      durationHours: Challenge['duration_hours'];
      stake?: string | null;
      ex: { name: string; unit: 'reps' | 'seconds'; sets: number; target: number }[];
      winner?: PersonId | null;
      result?: 'win' | 'draw' | null;
      progressA?: number; // fraction 0..1 of sets done by a
      progressB?: number;
      activeStartedHoursAgo?: number;
    }
  ) => {
    const id = chId(n);
    const created = isoDaysAgo(now, opts.daysAgo, -3);
    const isPending = status === 'pending';
    const isActive = status === 'active';
    const started = isActive
      ? isoDaysAgo(now, 0, -(opts.activeStartedHoursAgo ?? 5))
      : isPending
        ? null
        : isoDaysAgo(now, Math.max(0, opts.daysAgo - 1), -2);
    const deadline =
      isActive && started
        ? new Date(new Date(started).getTime() + opts.durationHours * 3_600_000).toISOString()
        : null;
    const completedAt =
      status === 'completed' || status === 'expired'
        ? isoDaysAgo(now, Math.max(0, opts.daysAgo - 1), 4)
        : null;

    challenges.push({
      id,
      challenger_id: challenger,
      opponent_id: challenger === 'a' ? 'b' : 'a',
      title: opts.ex.map((e) => `${e.sets} x ${e.target} ${e.name.toLowerCase()}`).join(', '),
      stake: opts.stake ?? null,
      status,
      duration_hours: opts.durationHours,
      created_at: created,
      pending_expires_at: isPending
        ? new Date(new Date(created).getTime() + 24 * 3_600_000).toISOString()
        : new Date(new Date(created).getTime() + 24 * 3_600_000).toISOString(),
      responded_at: isPending ? null : started,
      started_at: started,
      deadline_at: deadline,
      completed_at: completedAt,
      winner_id: opts.winner ?? null,
      result: opts.result ?? null,
    });

    let pos = 0;
    for (const e of opts.ex) {
      const eid = exId(n * 10 + pos);
      pos += 1;
      exercises.push({
        id: eid,
        challenge_id: id,
        position: pos,
        name: e.name,
        unit: e.unit,
        sets: e.sets,
        target: e.target,
      });
      const totalSets = opts.ex.reduce((s, x) => s + x.sets, 0);
      const aDone = Math.round((opts.progressA ?? (status === 'completed' ? 1 : 0)) * totalSets);
      const bDone = Math.round((opts.progressB ?? (status === 'completed' ? 1 : 0)) * totalSets);
      // distribute sets across exercises in order
      const remaining = { a: aDone, b: bDone };
      for (const ex2 of exercises.filter((x) => x.challenge_id === id)) {
        for (let s = 1; s <= ex2.sets; s += 1) {
          for (const pid of ['a', 'b'] as const) {
            if (remaining[pid] > 0) {
              remaining[pid] -= 1;
              progress.push({
                id: `pp-${pseq++}`,
                challenge_id: id,
                person_id: pid,
                exercise_id: ex2.id,
                set_number: s,
                completed_at: isoDaysAgo(now, Math.max(0, opts.daysAgo - 1), -1 + pseq % 5),
              });
            }
          }
        }
      }
    }
  };

  // Pending challenge (incoming to player A)
  addChallenge(1, 'b', 'pending', {
    daysAgo: 0,
    durationHours: 24,
    stake: 'Loser buys lunch',
    ex: [
      { name: 'Push-ups', unit: 'reps', sets: 4, target: 20 },
      { name: 'Squats', unit: 'reps', sets: 3, target: 30 },
    ],
  });

  // Active challenge (A vs B, A slightly ahead)
  addChallenge(2, 'a', 'active', {
    daysAgo: 0,
    durationHours: 24,
    stake: 'Winner picks the movie',
    activeStartedHoursAgo: 5,
    progressA: 0.6,
    progressB: 0.3,
    ex: [
      { name: 'Push-ups', unit: 'reps', sets: 5, target: 15 },
      { name: 'Burpees', unit: 'reps', sets: 3, target: 10 },
      { name: 'Plank', unit: 'seconds', sets: 3, target: 60 },
    ],
  });

  // Completed challenges across past weeks
  addChallenge(3, 'a', 'completed', {
    daysAgo: 9,
    durationHours: 24,
    stake: null,
    winner: 'a',
    result: 'win',
    ex: [
      { name: 'Pull-ups', unit: 'reps', sets: 4, target: 8 },
      { name: 'Sit-ups', unit: 'reps', sets: 3, target: 25 },
    ],
  });
  addChallenge(4, 'b', 'completed', {
    daysAgo: 12,
    durationHours: 48,
    stake: 'Coffee on me',
    winner: 'b',
    result: 'win',
    ex: [
      { name: 'Squats', unit: 'reps', sets: 5, target: 40 },
      { name: 'Lunges', unit: 'reps', sets: 3, target: 20 },
      { name: 'Jumping jacks', unit: 'reps', sets: 2, target: 60 },
    ],
  });
  addChallenge(5, 'a', 'completed', {
    daysAgo: 16,
    durationHours: 24,
    winner: 'a',
    result: 'win',
    ex: [{ name: 'Dips', unit: 'reps', sets: 4, target: 12 }],
  });
  addChallenge(6, 'a', 'completed', {
    daysAgo: 20,
    durationHours: 72,
    stake: 'Loser does laundry',
    winner: null,
    result: 'draw',
    ex: [
      { name: 'Mountain climbers', unit: 'seconds', sets: 4, target: 45 },
      { name: 'Wall sit', unit: 'seconds', sets: 3, target: 90 },
    ],
  });
  addChallenge(7, 'b', 'rejected', {
    daysAgo: 2,
    durationHours: 12,
    ex: [{ name: 'Burpees', unit: 'reps', sets: 5, target: 15 }],
  });
  addChallenge(8, 'a', 'expired', {
    daysAgo: 6,
    durationHours: 6,
    ex: [{ name: 'Jumping jacks', unit: 'reps', sets: 3, target: 50 }],
  });

  // challenge wins for weekly scoring bonus
  const challengeWins = challenges
    .filter((c) => c.result === 'win' && c.winner_id && c.completed_at)
    .map((c) => ({ winner_id: c.winner_id as PersonId, completed_at: c.completed_at as string }));

  const notifications: AppNotification[] = [
    {
      id: 'ntf-1',
      person_id: 'a',
      from_person_id: 'b',
      type: 'challenge_received',
      challenge_id: chId(1),
      title: 'Hamza challenged you',
      body: '4 x 20 push-ups, 3 x 30 squats',
      created_at: isoDaysAgo(now, 0, -1),
      read_at: null,
    },
    {
      id: 'ntf-2',
      person_id: 'a',
      from_person_id: 'b',
      type: 'friend_logged',
      challenge_id: null,
      title: 'Hamza logged a workout',
      body: '45 min Gym',
      created_at: isoDaysAgo(now, 0, -3),
      read_at: null,
    },
    {
      id: 'ntf-3',
      person_id: 'a',
      from_person_id: null,
      type: 'challenge_won',
      challenge_id: chId(5),
      title: 'You won a challenge',
      body: '+10 points this week',
      created_at: isoDaysAgo(now, 16, 5),
      read_at: isoDaysAgo(now, 16, 6),
    },
  ];

  fixtureCache = { profiles, logs, workouts, challengeWins, challenges, exercises, progress, notifications };
  return fixtureCache;
}

export function fixtureDatasetIsStale(): boolean {
  // Cached per process; dev server restarts pick up new "today". Fine for QA.
  return false;
}
