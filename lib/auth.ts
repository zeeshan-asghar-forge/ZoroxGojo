import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from './constants';
import { getServerEnv } from './env';
import type { PersonId } from './types';

function getJwtSecretBytes(): Uint8Array {
  const { SESSION_SECRET } = getServerEnv();
  return new TextEncoder().encode(SESSION_SECRET);
}

/**
 * Constant-time PIN verification using SHA-256 digests + crypto.timingSafeEqual
 * so neither content nor length leaks through timing.
 */
export function verifyPersonPin(personId: PersonId, candidatePin: string): boolean {
  const env = getServerEnv();
  const expectedPin = personId === 'a' ? env.PIN_A : env.PIN_B;

  const expectedDigest = crypto.createHash('sha256').update(expectedPin, 'utf8').digest();
  const candidateDigest = crypto.createHash('sha256').update(candidatePin, 'utf8').digest();

  return crypto.timingSafeEqual(expectedDigest, candidateDigest);
}

export async function createSessionToken(personId: PersonId): Promise<string> {
  return new SignJWT({ personId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(personId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(getJwtSecretBytes());
}

export async function verifySessionToken(token: string): Promise<PersonId | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecretBytes(), {
      algorithms: ['HS256'],
    });
    const sub = payload.sub;
    if (sub === 'a' || sub === 'b') {
      return sub;
    }
    return null;
  } catch {
    return null;
  }
}

export async function getSessionPersonId(): Promise<PersonId | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function shouldUseSecureCookie(req?: NextRequest): boolean {
  if (!req) return process.env.NODE_ENV === 'production';
  const proto =
    req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ??
    req.nextUrl.protocol.replace(':', '');
  if (proto === 'https') return true;
  const host = req.nextUrl.hostname;
  const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  return process.env.NODE_ENV === 'production' && !isLocalHost;
}

export function buildSessionCookieConfig(token: string, req?: NextRequest) {
  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export function buildLogoutCookieConfig(req?: NextRequest) {
  return {
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: shouldUseSecureCookie(req),
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 0,
  };
}
