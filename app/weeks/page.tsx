import { Suspense } from 'react';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { WeeksClient } from '@/components/WeeksClient';
import { fetchPublicFitnessDataset } from '@/lib/data';
import Loading from '../loading';

export const metadata: Metadata = {
  title: 'Weekly Winners',
};

async function WeeksContent() {
  await connection();
  const dataset = await fetchPublicFitnessDataset();
  return <WeeksClient initialData={dataset} />;
}

export default function WeeksPage() {
  return (
    <Suspense fallback={<Loading />}>
      <WeeksContent />
    </Suspense>
  );
}
