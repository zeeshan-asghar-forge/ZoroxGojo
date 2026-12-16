import { addDays, formatDistanceToNowStrict } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { ALLOWED_PAST_DAYS, APP_TIMEZONE } from './constants';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateString(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Returns the calendar date string (YYYY-MM-DD) in Asia/Karachi timezone.
 */
export function getKarachiDateString(date: Date = new Date()): string {
  return formatInTimeZone(date, APP_TIMEZONE, 'yyyy-MM-dd');
}

/**
 * Returns the UTC instant for the start of a Karachi calendar date (00:00:00.000 +05:00).
 */
export function parseKarachiDateStart(dateStr: string): Date {
  return fromZonedTime(`${dateStr}T00:00:00.000`, APP_TIMEZONE);
}

/**
 * Returns the UTC instant for the end of a Karachi calendar date (23:59:59.999 +05:00).
 */
export function parseKarachiDateEnd(dateStr: string): Date {
  return fromZonedTime(`${dateStr}T23:59:59.999`, APP_TIMEZONE);
}

/**
 * Pure calendar-day arithmetic on YYYY-MM-DD strings without host-timezone drift.
 */
export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d + days));
  const year = utcDate.getUTCFullYear();
  const month = String(utcDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(utcDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Signed difference in calendar days: a - b.
 */
export function diffCalendarDays(aDateStr: string, bDateStr: string): number {
  const [ay, am, ad] = aDateStr.split('-').map(Number);
  const [by, bm, bd] = bDateStr.split('-').map(Number);
  const aUtc = Date.UTC(ay, am - 1, ad);
  const bUtc = Date.UTC(by, bm - 1, bd);
  return Math.round((aUtc - bUtc) / 86_400_000);
}

/**
 * Returns ISO day of week (1 = Monday .. 7 = Sunday) for a YYYY-MM-DD date string.
 */
export function getIsoDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return utcDay === 0 ? 7 : utcDay;
}

/**
 * Returns Monday YYYY-MM-DD of the week containing the given YYYY-MM-DD date.
 * Weeks run Monday 00:00 to Sunday 23:59 in Asia/Karachi.
 */
export function getWeekStartDateString(dateStr: string): string {
  const isoDow = getIsoDayOfWeek(dateStr);
  return addDaysToDateString(dateStr, -(isoDow - 1));
}

/**
 * Returns Sunday YYYY-MM-DD for a given Monday weekStart.
 */
export function getWeekEndDateString(weekStartStr: string): string {
  return addDaysToDateString(weekStartStr, 6);
}

/**
 * Returns the 7 YYYY-MM-DD dates (Monday..Sunday) for a week starting on weekStartStr.
 */
export function getWeekDays(weekStartStr: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysToDateString(weekStartStr, i));
}

/**
 * Returns the current week's Monday YYYY-MM-DD in Asia/Karachi.
 */
export function getCurrentWeekStart(now: Date = new Date()): string {
  return getWeekStartDateString(getKarachiDateString(now));
}

/**
 * A week is final only after Sunday 23:59:59.999 Karachi time.
 */
export function isWeekFinal(weekStartStr: string, now: Date = new Date()): boolean {
  const weekEndStr = getWeekEndDateString(weekStartStr);
  const sundayEndUtc = parseKarachiDateEnd(weekEndStr);
  return now.getTime() > sundayEndUtc.getTime();
}

/**
 * Days remaining in the week including today (7 on Monday .. 1 on Sunday, 0 once final).
 */
export function getDaysLeftInWeek(weekStartStr: string, now: Date = new Date()): number {
  if (isWeekFinal(weekStartStr, now)) return 0;
  const todayStr = getKarachiDateString(now);
  if (todayStr < weekStartStr) return 7;
  const weekEndStr = getWeekEndDateString(weekStartStr);
  return Math.max(1, diffCalendarDays(weekEndStr, todayStr) + 1);
}

/**
 * Allowed entry dates: today and the previous 2 days in Asia/Karachi.
 */
export function getAllowedEntryDates(now: Date = new Date()): string[] {
  const todayStr = getKarachiDateString(now);
  return Array.from({ length: ALLOWED_PAST_DAYS + 1 }, (_, i) =>
    addDaysToDateString(todayStr, -i)
  );
}

export function isAllowedEntryDate(dateStr: string, now: Date = new Date()): boolean {
  if (!isValidDateString(dateStr)) return false;
  return getAllowedEntryDates(now).includes(dateStr);
}

/**
 * Returns a list of N recent calendar dates in Asia/Karachi ending today (oldest first).
 */
export function getRecentDateRange(days: number, now: Date = new Date()): string[] {
  const todayStr = getKarachiDateString(now);
  return Array.from({ length: days }, (_, i) =>
    addDaysToDateString(todayStr, -(days - 1 - i))
  );
}

/**
 * Formats a YYYY-MM-DD week range nicely, e.g. "Dec 14 – Dec 20, 2026".
 */
export function formatWeekRange(weekStartStr: string): string {
  const weekEndStr = getWeekEndDateString(weekStartStr);
  const startUtc = parseKarachiDateStart(weekStartStr);
  const endUtc = parseKarachiDateStart(weekEndStr);
  const startLabel = formatInTimeZone(startUtc, APP_TIMEZONE, 'MMM d');
  const endLabel = formatInTimeZone(endUtc, APP_TIMEZONE, 'MMM d, yyyy');
  return `${startLabel} – ${endLabel}`;
}

export function formatShortDate(dateStr: string): string {
  const dt = parseKarachiDateStart(dateStr);
  return formatInTimeZone(dt, APP_TIMEZONE, 'EEE, MMM d');
}

export function formatRelativeTime(isoDate: string, now: Date = new Date()): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return 'recently';
  const diffMs = now.getTime() - dt.getTime();
  if (diffMs < 45_000) return 'just now';
  return formatDistanceToNowStrict(dt, { addSuffix: true });
}

export function addDaysUtc(date: Date, days: number): Date {
  return addDays(date, days);
}
