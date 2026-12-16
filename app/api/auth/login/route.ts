import { NextRequest, NextResponse } from 'next/server';
import {
  buildSessionCookieConfig,
  createSessionToken,
  verifyPersonPin,
} from '@/lib/auth';
import { PIN_RATE_LIMIT } from '@/lib/constants';
import {
  checkPinRateLimit,
  clearPinAttemptsForIp,
  extractClientIp,
  recordFailedPinAttempt,
} from '@/lib/rate-limit';
import { jsonError, loginSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const ip = extractClientIp(req);
    const rateLimit = await checkPinRateLimit(ip);

    if (rateLimit.blocked) {
      return jsonError(
        'RATE_LIMITED',
        `Too many failed PIN attempts. Try again after ${rateLimit.retryTimeLabel} (in about ${Math.ceil((rateLimit.retryAfterSeconds ?? 60) / 60)} min).`,
        429,
        {
          retryAt: rateLimit.retryAt,
          retryAfterSeconds: rateLimit.retryAfterSeconds,
        },
        {
          'Retry-After': String(rateLimit.retryAfterSeconds ?? 900),
        }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return jsonError('VALIDATION_ERROR', 'Invalid JSON request body.', 400);
    }

    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid login payload.',
        400,
        { fieldErrors: parsed.error.flatten().fieldErrors }
      );
    }

    const { personId, pin } = parsed.data;
    const isValid = verifyPersonPin(personId, pin);

    if (!isValid) {
      await recordFailedPinAttempt(ip);
      const nextCount = rateLimit.failedCount + 1;
      const remaining = Math.max(0, PIN_RATE_LIMIT.maxFailedAttempts - nextCount);

      if (remaining === 0) {
        const updatedLimit = await checkPinRateLimit(ip);
        return jsonError(
          'RATE_LIMITED',
          `Too many failed PIN attempts. Locked out until ${updatedLimit.retryTimeLabel ?? 'later'}.`,
          429,
          {
            retryAt: updatedLimit.retryAt,
            retryAfterSeconds: updatedLimit.retryAfterSeconds,
          },
          {
            'Retry-After': String(updatedLimit.retryAfterSeconds ?? 900),
          }
        );
      }

      return jsonError(
        'UNAUTHORIZED',
        `Incorrect PIN. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before 15-minute lockout.`,
        401
      );
    }

    await clearPinAttemptsForIp(ip);

    const token = await createSessionToken(personId);
    const response = NextResponse.json({ ok: true, personId });
    response.cookies.set(buildSessionCookieConfig(token, req));
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Authentication failed.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
