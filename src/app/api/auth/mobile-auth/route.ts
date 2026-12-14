import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { nextSequentialId, prefixForRole } from '@/lib/firebase/counters';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { triggerWelcomeEmailWithPromo } from '@/lib/email/welcome-trigger';
import { signSession } from '@/lib/session-jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const preflight = handleCors(req);
  if (preflight) return preflight;

  const ip = getClientIp(req);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/auth/mobile-auth', 20, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  try {
    const body = await req.json();
    const action = body?.action === 'register' ? 'register' : 'login';
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    const displayName = String(body?.displayName || '').trim();

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '';
    const db = getAdminFirestore();

    if (action === 'register') {
      let fbUser;
      try {
        fbUser = await adminAuth.createUser({
          email,
          password,
          displayName: displayName || email.split('@')[0],
        });
      } catch (err: any) {
        if (err?.code === 'auth/email-already-exists') {
          return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
        }
        throw err;
      }

      const memberId = await nextSequentialId(prefixForRole('customer'));
      if (db) {
        await db.collection('users').doc(fbUser.uid).set({
          uid: fbUser.uid,
          memberId,
          email,
          displayName: displayName || email.split('@')[0],
          role: 'customer',
          kycStatus: 'unverified',
          status: 'active',
          createdAt: new Date().toISOString(),
          lastLoginAt: new Date().toISOString(),
        });
        await db.collection('wallets').doc(fbUser.uid).set(
          { uid: fbUser.uid, memberId, balance: 0, points: 0, currency: 'XAF', status: 'active' },
          { merge: true },
        );
      }

      triggerWelcomeEmailWithPromo({ uid: fbUser.uid, email, displayName: displayName || null }).catch(() => {});

      const customToken = await adminAuth.createCustomToken(fbUser.uid);
      const sessionToken = await signSession({
        uid: fbUser.uid,
        role: 'customer',
        email,
        platform: 'mobile',
        sessionId: randomUUID(),
      });

      return NextResponse.json({
        ok: true,
        uid: fbUser.uid,
        memberId,
        customToken,
        sessionToken,
      });
    }

    // Login via Firebase Identity Toolkit REST on server
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    );
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok || !verifyData?.localId) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const uid = String(verifyData.localId);
    const customToken = await adminAuth.createCustomToken(uid);
    const sessionToken = await signSession({
      uid,
      role: 'customer',
      email,
      platform: 'mobile',
      sessionId: randomUUID(),
    });

    return NextResponse.json({
      ok: true,
      uid,
      customToken,
      sessionToken,
    });
  } catch (err: any) {
    console.error('[mobile-auth] error:', err?.message);
    return NextResponse.json({ error: 'Authentication service unavailable.' }, { status: 500 });
  }
}