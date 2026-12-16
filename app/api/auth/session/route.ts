import { NextResponse } from 'next/server';
import { getSessionPersonId } from '@/lib/auth';

export async function GET() {
  try {
    const personId = await getSessionPersonId();
    return NextResponse.json({ personId });
  } catch {
    return NextResponse.json({ personId: null });
  }
}
