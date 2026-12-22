export const SCORING_CONFIG = {
  workout: {
    minutesPerPoint: 10,
    maxPoints: 10,
  },
  steps: {
    stepsPerPoint: 1000,
    maxPoints: 10,
  },
  water: {
    litersPerPoint: 0.5,
    maxPoints: 6,
  },
  sleep: {
    minHoursInclusive: 7,
    maxHoursInclusive: 9,
    points: 3,
  },
  weeklyBonus: {
    requiredLoggedDays: 7,
    points: 5,
  },
  challengeWin: {
    points: 10,
  },
} as const;

export const CHALLENGE_WIN_POINTS = SCORING_CONFIG.challengeWin.points;

export const MAX_DAILY_POINTS =
  SCORING_CONFIG.workout.maxPoints +
  SCORING_CONFIG.steps.maxPoints +
  SCORING_CONFIG.water.maxPoints +
  SCORING_CONFIG.sleep.points;
