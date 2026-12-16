export type PersonId = 'a' | 'b';

export interface Profile {
  id: PersonId;
  display_name: string;
  color: string;
  goal_steps: number;
  goal_water_l: number;
  goal_sleep_h: number;
  goal_workout_min: number;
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
  total: number;
  loggedDays: number;
  dailyBreakdown: Record<string, DailyPointsBreakdown>;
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
