import { NextRequest, NextResponse } from 'next/server';
import { buildLogoutCookieConfig } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(buildLogoutCookieConfig(req));
  return response;
}
