import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    { ok: true, mode: 'firebase-only', message: 'Platform runs exclusively on Firebase.' },
    { status: 200 },
  );
}

export async function POST() {
  return NextResponse.json(
    { error: 'RETIRED', message: 'Supabase migration endpoints have been retired; Firebase is authoritative.' },
    { status: 410 },
  );
}