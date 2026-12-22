export type PersonId = 'a' | 'b';

export interface Profile {
  id: PersonId;
  display_name: string;
  color: string;
  goal_steps: number;
  goal_water_l: number;
  goal_sleep_h: number;
  goal_workout_min: number;
  notify_activity?: boolean;
  updated_at?: string;
}

export interface DailyLog {
  id: string;
  person_id: PersonId;
  log_date: string; // YYYY-MM-DD in Asia/Karachi
  steps: number | null;
  water_liters: number | null;
  sleep_hours: number | null;
  weight_kg: number | null;
  calories_burned: number | null;
  mood: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Workout {
  id: string;
  person_id: PersonId;
  log_date: string; // YYYY-MM-DD in Asia/Karachi
  type: string;
  duration_min: number;
  intensity: number;
  calories: number | null;
  note: string | null;
  created_at: string;
}

export interface DailyPointsBreakdown {
  workoutPoints: number;
  stepsPoints: number;
  waterPoints: number;
  sleepPoints: number;
  total: number;
  workoutMinutes: number;
  logged: boolean;
}

export interface PersonWeeklyScore {
  personId: PersonId;
  dailyTotal: number;
  consistencyBonus: number;
  challengeBonus: number;
  total: number;
  loggedDays: number;
  dailyBreakdown: Record<string, DailyPointsBreakdown>;
}

export type ChallengeStatus =
  | 'pending'
  | 'active'
  | 'completed'
  | 'rejected'
  | 'cancelled'
  | 'expired';

export type ChallengeUnit = 'reps' | 'seconds';

export type ChallengeDurationHours = 6 | 12 | 24 | 48 | 72 | 168;

export interface ChallengeExercise {
  id: string;
  challenge_id: string;
  position: number;
  name: string;
  unit: ChallengeUnit;
  sets: number;
  target: number;
}

export interface ChallengeProgress {
  id: string;
  challenge_id: string;
  person_id: PersonId;
  exercise_id: string;
  set_number: number;
  completed_at: string;
}

export interface Challenge {
  id: string;
  challenger_id: PersonId;
  opponent_id: PersonId;
  title: string;
  stake: string | null;
  status: ChallengeStatus;
  duration_hours: ChallengeDurationHours;
  created_at: string;
  pending_expires_at: string;
  responded_at: string | null;
  started_at: string | null;
  deadline_at: string | null;
  completed_at: string | null;
  winner_id: PersonId | null;
  result: 'win' | 'draw' | null;
}

/** A completed challenge win used for weekly bonus scoring. */
export interface ChallengeWinRecord {
  winner_id: PersonId;
  completed_at: string; // ISO timestamp
}

export type NotificationType =
  | 'challenge_received'
  | 'challenge_accepted'
  | 'challenge_rejected'
  | 'challenge_cancelled'
  | 'challenge_won'
  | 'challenge_lost'
  | 'challenge_draw'
  | 'challenge_expired'
  | 'nudge'
  | 'friend_logged';

export interface AppNotification {
  id: string;
  person_id: PersonId;
  from_person_id: PersonId | null;
  type: NotificationType;
  challenge_id: string | null;
  title: string;
  body: string | null;
  created_at: string;
  read_at: string | null;
}

export type WeekWinner = PersonId | 'draw';

export interface WeeklyStanding {
  weekStart: string; // Monday YYYY-MM-DD
  weekEnd: string; // Sunday YYYY-MM-DD
  isFinal: boolean;
  daysLeft: number;
  scores: Record<PersonId, PersonWeeklyScore>;
  winner: WeekWinner;
  pointGap: number;
}
