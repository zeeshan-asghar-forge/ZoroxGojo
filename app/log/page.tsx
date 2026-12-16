import { Suspense } from 'react';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { LogClient } from '@/components/LogClient';
import { getSessionPersonId } from '@/lib/auth';
import { fetchPublicFitnessDataset } from '@/lib/data';
import Loading from '../loading';

export const metadata: Metadata = {
  title: 'Log Daily Stats',
};

async function LogContent() {
  await connection();
  const [dataset, sessionPersonId] = await Promise.all([
    fetchPublicFitnessDataset(),
    getSessionPersonId(),
  ]);

  return (
    <LogClient initialData={dataset} initialSessionPersonId={sessionPersonId} />
  );
}

export default function LogPage() {
  return (
    <Suspense fallback={<Loading />}>
      <LogContent />
    </Suspense>
  );
}
