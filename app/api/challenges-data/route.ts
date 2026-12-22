import { NextResponse } from 'next/server';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { fetchChallengesDataset } from '@/lib/challenges-data';
import { resolveExpired } from '@/lib/challenge-rpc';
import { isFixtureMode } from '@/lib/fixtures';
import { jsonError } from '@/lib/validation';

export async function GET() {
  try {
    if (!isFixtureMode()) {
      const admin = getAdminSupabaseClient();
      await resolveExpired(admin);
    }
    const dataset = await fetchChallengesDataset();
    return NextResponse.json(dataset, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load challenges.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
