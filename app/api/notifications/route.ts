import { NextRequest, NextResponse } from 'next/server';
import { getSessionPersonId } from '@/lib/auth';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { getFixtureData, isFixtureMode } from '@/lib/fixtures';
import { jsonError } from '@/lib/validation';

export async function GET(req: NextRequest) {
  try {
    const personId = await getSessionPersonId();
    if (!personId) {
      return jsonError('UNAUTHORIZED', 'Sign in to view notifications.', 401);
    }

    const url = new URL(req.url);
    const unreadOnly = url.searchParams.get('unread') === '1';

    if (isFixtureMode()) {
      const fx = getFixtureData();
      const list = fx.notifications.filter((n) => n.person_id === personId);
      const filtered = unreadOnly ? list.filter((n) => !n.read_at) : list;
      return NextResponse.json({ notifications: filtered });
    }

    const supabase = getAdminSupabaseClient();
    let query = supabase
      .from('notifications')
      .select('*')
      .eq('person_id', personId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (unreadOnly) query = query.is('read_at', null);

    const { data, error } = await query;
    if (error) {
      return jsonError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json({ notifications: data ?? [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load notifications.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
