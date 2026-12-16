import { Suspense } from 'react';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { TrendsClient } from '@/components/TrendsClient';
import { fetchPublicFitnessDataset } from '@/lib/data';
import Loading from '../loading';

export const metadata: Metadata = {
  title: 'Trends',
};

async function TrendsContent() {
  await connection();
  const dataset = await fetchPublicFitnessDataset();
  return <TrendsClient initialData={dataset} />;
}

export default function TrendsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <TrendsContent />
    </Suspense>
  );
}
