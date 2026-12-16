import { Suspense } from 'react';
import { connection } from 'next/server';
import { DashboardClient } from '@/components/DashboardClient';
import { getSessionPersonId } from '@/lib/auth';
import { fetchPublicFitnessDataset } from '@/lib/data';
import Loading from './loading';

async function DashboardContent() {
  await connection();
  const [dataset, sessionPersonId] = await Promise.all([
    fetchPublicFitnessDataset(),
    getSessionPersonId(),
  ]);

  return <DashboardClient initialData={dataset} sessionPersonId={sessionPersonId} />;
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading />}>
      <DashboardContent />
    </Suspense>
  );
}
