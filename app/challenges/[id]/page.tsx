import { Suspense } from 'react';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChallengeDetailClient } from '@/components/ChallengeDetailClient';
import { getSessionPersonId } from '@/lib/auth';
import { fetchPublicFitnessDataset } from '@/lib/data';
import { fetchChallengesDataset } from '@/lib/challenges-data';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { resolveExpired } from '@/lib/challenge-rpc';
import Loading from '../../loading';

export const metadata: Metadata = {
  title: 'Challenge',
};

async function ChallengeDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;

  const admin = getAdminSupabaseClient();
  await resolveExpired(admin).catch(() => {});
  const [dataset, challenges, sessionPersonId] = await Promise.all([
    fetchPublicFitnessDataset(),
    fetchChallengesDataset().catch(() => null),
    getSessionPersonId(),
  ]);

  const exists = challenges?.challenges.some((c) => c.id === id) ?? false;
  if (!exists) notFound();

  return (
    <ChallengeDetailClient
      challengeId={id}
      initialChallenges={challenges}
      dataset={dataset}
      initialSessionPersonId={sessionPersonId}
    />
  );
}

export default function ChallengeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <ChallengeDetailContent params={params} />
    </Suspense>
  );
}
