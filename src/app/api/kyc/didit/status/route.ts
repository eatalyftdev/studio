import { NextRequest, NextResponse } from 'next/server';
import { verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';

export async function GET(req: NextRequest) {
  const auth = await verifyToken(req);
  if (!auth?.uid) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const sessionId = req.nextUrl.searchParams.get('sessionId');
  if (!sessionId) return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 });
  const db = getAdminFirestore();
  const doc = await db.collection('kyc_sessions').doc(sessionId).get();
  if (!doc.exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(doc.data());
}
'@