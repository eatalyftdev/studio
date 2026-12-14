import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { createDiditSession } from '@/lib/kyc/didit';

export async function POST(req: NextRequest) {
  const auth = await verifyToken(req);
  if (!auth?.uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const kind = body?.kind === 'kyb' ? 'kyb' : 'kyc';
  const session = await createDiditSession(auth.uid, kind);
  return NextResponse.json(session);
}
'@