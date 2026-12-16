import { Suspense } from 'react';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { HistoryClient } from '@/components/HistoryClient';
import { fetchPublicFitnessDataset } from '@/lib/data';
import Loading from '../loading';

export const metadata: Metadata = {
  title: 'History',
};

async function HistoryContent() {
  await connection();
  const dataset = await fetchPublicFitnessDataset();
  return <HistoryClient initialData={dataset} />;
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<Loading />}>
      <HistoryContent />
    </Suspense>
  );
}
