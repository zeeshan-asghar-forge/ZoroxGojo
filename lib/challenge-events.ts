import { after } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { sendPushToPerson } from './notify';
import type { PersonId } from './types';

export type ChallengePushEvent =
  | 'created'
  | 'accepted'
  | 'rejected'
  | 'cancelled'
  | 'completed';

interface ChallengeRow {
  id: string;
  challenger_id: PersonId;
  opponent_id: PersonId;
  title: string;
  status: string;
  winner_id: PersonId | null;
  result: string | null;
}

/**
 * Sends web-push payloads mirroring the notification rows inserted by the
 * challenge SQL functions. Scheduled with after() so it never blocks the response.
 */
export function scheduleChallengePush(
  supabase: SupabaseClient,
  challengeId: string,
  event: ChallengePushEvent
): void {
  try {
    after(async () => {
      try {
        const { data: ch } = await supabase
          .from('challenges')
          .select('id, challenger_id, opponent_id, title, status, winner_id, result')
          .eq('id', challengeId)
          .maybeSingle();
        if (!ch) return;
        const challenge = ch as ChallengeRow;
        const url = `/challenges/${challenge.id}`;
        const other = (p: PersonId): PersonId => (p === 'a' ? 'b' : 'a');

        const sends: Promise<void>[] = [];

        if (event === 'created') {
          sends.push(
            sendPushToPerson(supabase, challenge.opponent_id, {
              title: 'New challenge',
              body: challenge.title,
              url,
            })
          );
        } else if (event === 'accepted') {
          sends.push(
            sendPushToPerson(supabase, challenge.challenger_id, {
              title: 'Challenge accepted',
              body: challenge.title,
              url,
            })
          );
        } else if (event === 'rejected') {
          sends.push(
            sendPushToPerson(supabase, challenge.challenger_id, {
              title: 'Challenge declined',
              body: challenge.title,
              url,
            })
          );
        } else if (event === 'cancelled') {
          sends.push(
            sendPushToPerson(supabase, challenge.opponent_id, {
              title: 'Challenge cancelled',
              body: challenge.title,
              url,
            })
          );
        } else if (event === 'completed') {
          if (challenge.result === 'win' && challenge.winner_id) {
            const loser = other(challenge.winner_id);
            sends.push(
              sendPushToPerson(supabase, challenge.winner_id, {
                title: 'Challenge won',
                body: challenge.title,
                url,
              }),
              sendPushToPerson(supabase, loser, {
                title: 'Challenge lost',
                body: challenge.title,
                url,
              })
            );
          } else {
            sends.push(
              sendPushToPerson(supabase, challenge.challenger_id, {
                title: 'Challenge draw',
                body: challenge.title,
                url,
              }),
              sendPushToPerson(supabase, challenge.opponent_id, {
                title: 'Challenge draw',
                body: challenge.title,
                url,
              })
            );
          }
        }

        await Promise.allSettled(sends);
      } catch (err) {
        console.error('[push] challenge event failed:', err);
      }
    });
  } catch {
    // after() unavailable — skip.
  }
}
