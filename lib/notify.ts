import { after } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import * as webpush from 'web-push';
import { getServerEnv } from './env';
import type { NotificationType, PersonId } from './types';

export interface NotifyInput {
  personId: PersonId;
  fromPersonId?: PersonId | null;
  type: NotificationType;
  challengeId?: string | null;
  title: string;
  body?: string | null;
  /** In-app path the notification should open (e.g. /challenges/<id>). */
  url?: string;
}

const PUSH_TIMEOUT_MS = 5000;

let vapidWarningLogged = false;

export function pushConfigured(): boolean {
  const env = getServerEnv();
  return Boolean(
    env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT
  );
}

function vapidDetails(): { publicKey: string; privateKey: string; subject: string } | null {
  const env = getServerEnv();
  const publicKey = env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;
  const subject = env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    if (!vapidWarningLogged) {
      vapidWarningLogged = true;
      console.warn(
        '[notify] VAPID keys are not configured (NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT). In-app notifications still work; web push is disabled.'
      );
    }
    return null;
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return { publicKey, privateKey, subject };
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('push_timeout')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Sends a web push to every subscription of `personId`.
 * Deletes subscriptions that return 404/410. Never throws.
 */
export async function sendPushToPerson(
  supabase: SupabaseClient,
  personId: PersonId,
  payload: { title: string; body?: string | null; url?: string }
): Promise<void> {
  try {
    const vapid = vapidDetails();
    if (!vapid) return;

    const { data: subs, error } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('person_id', personId);

    if (error || !subs || subs.length === 0) return;

    const body = JSON.stringify({
      title: payload.title,
      body: payload.body ?? '',
      url: payload.url ?? '/',
      tag: payload.url ?? 'zoroxgojo',
    });

    const results = await Promise.allSettled(
      subs.map((sub) =>
        withTimeout(
          webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            body
          ),
          PUSH_TIMEOUT_MS
        )
      )
    );

    const staleIds: string[] = [];
    results.forEach((res, i) => {
      if (res.status === 'rejected') {
        const statusCode = (res.reason as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(subs[i].id);
        }
      }
    });

    if (staleIds.length > 0) {
      await supabase.from('push_subscriptions').delete().in('id', staleIds);
    }
  } catch (err) {
    console.error('[notify] push send failed:', err);
  }
}

/**
 * Inserts a notification row and schedules a web push after the response.
 * Never fails the caller — notification insert errors are logged only.
 */
export async function notifyPerson(
  supabase: SupabaseClient,
  input: NotifyInput
): Promise<void> {
  try {
    const { error } = await supabase.from('notifications').insert({
      person_id: input.personId,
      from_person_id: input.fromPersonId ?? null,
      type: input.type,
      challenge_id: input.challengeId ?? null,
      title: input.title,
      body: input.body ?? null,
    });
    if (error) {
      console.error('[notify] failed to insert notification:', error.message);
    }
  } catch (err) {
    console.error('[notify] notification insert threw:', err);
  }

  try {
    after(async () => {
      await sendPushToPerson(supabase, input.personId, {
        title: input.title,
        body: input.body,
        url: input.url,
      });
    });
  } catch {
    // after() unavailable outside a request scope — skip push scheduling.
  }
}
