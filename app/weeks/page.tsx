import { Suspense } from 'react';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { WeeksClient } from '@/components/WeeksClient';
import { fetchPublicFitnessDataset } from '@/lib/data';
import { fetchChallengesDataset } from '@/lib/challenges-data';
import { getAdminSupabaseClient } from '@/lib/supabase/admin';
import { resolveExpired } from '@/lib/challenge-rpc';
import Loading from '../loading';

export const metadata: Metadata = {
  title: 'Weeks',
};

async function WeeksContent() {
  await connection();
  const admin = getAdminSupabaseClient();
  await resolveExpired(admin).catch(() => {});
  const [dataset, challenges] = await Promise.all([
    fetchPublicFitnessDataset(),
    fetchChallengesDataset().catch(() => null),
  ]);
  return <WeeksClient initialData={dataset} initialChallenges={challenges} />;
}

export default function WeeksPage() {
  return (
    <Suspense fallback={<Loading />}>
      <WeeksContent />
    </Suspense>
  );
}
