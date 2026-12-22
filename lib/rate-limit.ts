import { formatInTimeZone } from 'date-fns-tz';
import { APP_TIMEZONE, PIN_RATE_LIMIT } from './constants';
import { getAdminSupabaseClient } from './supabase/admin';
import { isFixtureMode } from './fixtures';

export interface RateLimitCheckResult {
  blocked: boolean;
  failedCount: number;
  retryAt?: string;
  retryAfterSeconds?: number;
  retryTimeLabel?: string;
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

export async function cleanupOldPinAttempts(now: Date = new Date()): Promise<void> {
  if (isFixtureMode()) return;
  const supabase = getAdminSupabaseClient();
  const cutoff = new Date(
    now.getTime() - PIN_RATE_LIMIT.cleanupHours * 60 * 60 * 1000
  ).toISOString();

  await supabase.from('pin_attempts').delete().lt('attempted_at', cutoff);
}

export async function checkPinRateLimit(
  ip: string,
  now: Date = new Date()
): Promise<RateLimitCheckResult> {
  if (isFixtureMode()) {
    return { blocked: false, failedCount: 0 };
  }
  const supabase = getAdminSupabaseClient();

  await cleanupOldPinAttempts(now);

  const windowStart = new Date(
    now.getTime() - PIN_RATE_LIMIT.windowMinutes * 60 * 1000
  ).toISOString();

  const { data, error } = await supabase
    .from('pin_attempts')
    .select('attempted_at')
    .eq('ip', ip)
    .gte('attempted_at', windowStart)
    .order('attempted_at', { ascending: true });

  if (error) {
    throw new Error(`Failed to check PIN rate limit: ${error.message}`);
  }

  const attempts = data ?? [];
  if (attempts.length >= PIN_RATE_LIMIT.maxFailedAttempts) {
    const oldestRelevant =
      attempts[attempts.length - PIN_RATE_LIMIT.maxFailedAttempts];
    const retryAtDate = new Date(
      new Date(oldestRelevant.attempted_at).getTime() +
        PIN_RATE_LIMIT.windowMinutes * 60 * 1000
    );
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((retryAtDate.getTime() - now.getTime()) / 1000)
    );
    const retryTimeLabel = `${formatInTimeZone(
      retryAtDate,
      APP_TIMEZONE,
      'h:mm a'
    )} PKT`;

    return {
      blocked: true,
      failedCount: attempts.length,
      retryAt: retryAtDate.toISOString(),
      retryAfterSeconds,
      retryTimeLabel,
    };
  }

  return {
    blocked: false,
    failedCount: attempts.length,
  };
}

export async function recordFailedPinAttempt(
  ip: string,
  now: Date = new Date()
): Promise<void> {
  if (isFixtureMode()) return;
  const supabase = getAdminSupabaseClient();
  const { error } = await supabase
    .from('pin_attempts')
    .insert({ ip, attempted_at: now.toISOString() });

  if (error) {
    throw new Error(`Failed to record PIN attempt: ${error.message}`);
  }
}

export async function clearPinAttemptsForIp(ip: string): Promise<void> {
  if (isFixtureMode()) return;
  const supabase = getAdminSupabaseClient();
  await supabase.from('pin_attempts').delete().eq('ip', ip);
}
