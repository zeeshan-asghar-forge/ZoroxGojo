export const APP_TIMEZONE = 'Asia/Karachi' as const;

export const APP_NAME = 'ZoroxGojo' as const;

export const SESSION_COOKIE_NAME = 'zxg_session' as const;

export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60; // 30 days

export const ALLOWED_PAST_DAYS = 2 as const; // Today and previous 2 days

export const WORKOUT_PRESETS = [
  'Run',
  'Walk',
  'Gym',
  'Cycling',
  'Swimming',
  'Yoga',
  'Football',
  'Cricket',
  'HIIT',
  'Other',
] as const;

export type WorkoutPreset = (typeof WORKOUT_PRESETS)[number];

export const PIN_RATE_LIMIT = {
  maxFailedAttempts: 5,
  windowMinutes: 15,
  cleanupHours: 24,
} as const;
