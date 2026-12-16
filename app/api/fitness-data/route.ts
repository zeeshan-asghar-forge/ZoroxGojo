import { NextResponse } from 'next/server';
import { fetchPublicFitnessDataset } from '@/lib/data';
import { jsonError } from '@/lib/validation';

export async function GET() {
  try {
    const dataset = await fetchPublicFitnessDataset();
    return NextResponse.json(dataset, {
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load fitness data.';
    return jsonError('INTERNAL_ERROR', message, 500);
  }
}
