import { Suspense } from 'react';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { ProgressClient } from '@/components/ProgressClient';
import { getSessionPersonId } from '@/lib/auth';
import { fetchPublicFitnessDataset } from '@/lib/data';
import Loading from '../loading';

export const metadata: Metadata = {
  title: 'Progress',
};

type Tab = 'trends' | 'calendar' | 'entries';

async function ProgressContent({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await connection();
  const { tab } = await searchParams;
  const initialTab: Tab =
    tab === 'calendar' || tab === 'entries' ? tab : 'trends';

  const [dataset, sessionPersonId] = await Promise.all([
    fetchPublicFitnessDataset(),
    getSessionPersonId(),
  ]);

  return (
    <ProgressClient
      initialData={dataset}
      initialSessionPersonId={sessionPersonId}
      initialTab={initialTab}
    />
  );
}

export default function ProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={<Loading />}>
      <ProgressContent searchParams={searchParams} />
    </Suspense>
  );
}
