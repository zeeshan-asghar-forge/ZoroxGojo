import { Suspense } from 'react';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { ChallengesClient } from '@/components/ChallengesClient';
import { getSessionPersonId } from '@/lib/auth';
import { fetchPublicFitnessDataset } from '@/lib/data';
import { fetchChallengesDataset } from '@/lib/challenges-data';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { resolveExpired } from '@/lib/challenge-rpc';
import Loading from '../loading';

export const metadata: Metadata = {
  title: 'Challenges',
};

async function ChallengesPageContent() {
  await connection();
  const admin = getAdminSupabaseClient();
  await resolveExpired(admin).catch(() => {});
  const [dataset, challenges, sessionPersonId] = await Promise.all([
    fetchPublicFitnessDataset(),
    fetchChallengesDataset().catch(() => null),
    getSessionPersonId(),
  ]);

  return (
    <ChallengesClient
      initialData={dataset}
      initialChallenges={challenges}
      initialSessionPersonId={sessionPersonId}
    />
  );
}

export default function ChallengesPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ChallengesPageContent />
    </Suspense>
  );
}
