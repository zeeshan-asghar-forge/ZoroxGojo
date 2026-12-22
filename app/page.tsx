import { Suspense } from 'react';
import { connection } from 'next/server';
import { HomeClient } from '@/components/HomeClient';
import { getSessionPersonId } from '@/lib/auth';
import { fetchPublicFitnessDataset } from '@/lib/data';
import { fetchChallengesDataset } from '@/lib/challenges-data';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { resolveExpired } from '@/lib/challenge-rpc';
import Loading from './loading';

async function HomeContent() {
  await connection();
  const admin = getAdminSupabaseClient();
  await resolveExpired(admin).catch(() => {});
  const [dataset, challenges, sessionPersonId] = await Promise.all([
    fetchPublicFitnessDataset(),
    fetchChallengesDataset().catch(() => null),
    getSessionPersonId(),
  ]);

  return (
    <HomeClient
      initialData={dataset}
      initialChallenges={challenges}
      initialSessionPersonId={sessionPersonId}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <HomeContent />
    </Suspense>
  );
}
