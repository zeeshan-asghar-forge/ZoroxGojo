import { describe, expect, it } from 'vitest';
import { APP_TIMEZONE } from '@/lib/constants';
import {
  addDaysToDateString,
  getAllowedEntryDates,
  getCurrentWeekStart,
  getDaysLeftInWeek,
  getKarachiDateString,
  getWeekDays,
  getWeekEndDateString,
  getWeekStartDateString,
  isAllowedEntryDate,
  isWeekFinal,
} from '@/lib/dates';

describe('Karachi timezone and week boundaries', () => {
  it('uses Asia/Karachi as the single timezone constant', () => {
    expect(APP_TIMEZONE).toBe('Asia/Karachi');
  });

  it('converts UTC instants accurately across midnight UTC+5', () => {
    // 2026-12-20T18:59:59Z = 2026-12-20 23:59:59 PKT (Sunday)
    const sundayLastSecond = new Date('2026-12-20T18:59:59.000Z');
    // 2026-12-20T19:00:00Z = 2026-12-21 00:00:00 PKT (Monday)
    const mondayFirstSecond = new Date('2026-12-20T19:00:00.000Z');

    expect(getKarachiDateString(sundayLastSecond)).toBe('2026-12-20');
    expect(getKarachiDateString(mondayFirstSecond)).toBe('2026-12-21');
  });

  it('rolls over the week from Sunday night to Monday 00:00 Karachi time', () => {
    const sundayNight = new Date('2026-12-20T18:59:59.999Z'); // Sun 23:59:59.999 PKT
    const mondayMidnight = new Date('2026-12-20T19:00:00.000Z'); // Mon 00:00:00.000 PKT

    expect(getCurrentWeekStart(sundayNight)).toBe('2026-12-14');
    expect(getWeekEndDateString('2026-12-14')).toBe('2026-12-20');
    expect(isWeekFinal('2026-12-14', sundayNight)).toBe(false);
    expect(getDaysLeftInWeek('2026-12-14', sundayNight)).toBe(1);

    expect(getCurrentWeekStart(mondayMidnight)).toBe('2026-12-21');
    expect(isWeekFinal('2026-12-14', mondayMidnight)).toBe(true);
    expect(getDaysLeftInWeek('2026-12-14', mondayMidnight)).toBe(0);
    expect(getDaysLeftInWeek('2026-12-21', mondayMidnight)).toBe(7);
  });

  it('computes Monday..Sunday for any day of the week', () => {
    // 2026-12-16 is Wednesday
    expect(getWeekStartDateString('2026-12-14')).toBe('2026-12-14');
    expect(getWeekStartDateString('2026-12-16')).toBe('2026-12-14');
    expect(getWeekStartDateString('2026-12-20')).toBe('2026-12-14');
    expect(getWeekDays('2026-12-14')).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
  });

  it('allows only today and the previous 2 calendar days in Karachi', () => {
    const now = new Date('2026-12-16T05:50:00.000Z'); // 2026-12-16 10:50 PKT
    expect(getAllowedEntryDates(now)).toEqual([
      '2026-12-16',
      '2026-12-15',
      '2026-12-14',
    ]);

    expect(isAllowedEntryDate('2026-12-16', now)).toBe(true);
    expect(isAllowedEntryDate('2026-12-15', now)).toBe(true);
    expect(isAllowedEntryDate('2026-12-14', now)).toBe(true);
    expect(isAllowedEntryDate('2026-12-13', now)).toBe(false); // 3 days ago
    expect(isAllowedEntryDate('2026-12-17', now)).toBe(false); // tomorrow
    expect(isAllowedEntryDate('2026-02-30', now)).toBe(false); // invalid date
    expect(isAllowedEntryDate('not-a-date', now)).toBe(false);
  });

  it('performs pure calendar arithmetic across month/year boundaries', () => {
    expect(addDaysToDateString('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToDateString('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDaysToDateString('2024-02-28', 1)).toBe('2024-02-29'); // leap year
  });
});
