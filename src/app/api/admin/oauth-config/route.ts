import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { SESSION_COOKIE, verifySession } from '@/lib/session-jwt';
import { encryptSecret, getOAuthProviderConfig } from '@/lib/security/oauth-vault';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function requireAdmin(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySession(token);
  if (!session || !['superadmin', 'admin'].includes(session.role)) {
    return null;
  }
  return session;
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const google = await getOAuthProviderConfig('google');
  const facebook = await getOAuthProviderConfig('facebook');

  return NextResponse.json({
    google: {
      enabled: google.enabled,
      clientId: google.clientId,
      hasSecret: Boolean(google.clientSecret),
      callbackUrl: google.callbackUrl,
      mobileRedirectUri: google.mobileRedirectUri,
    },
    facebook: {
      enabled: facebook.enabled,
      clientId: facebook.clientId,
      hasSecret: Boolean(facebook.clientSecret),
      callbackUrl: facebook.callbackUrl,
      mobileRedirectUri: facebook.mobileRedirectUri,
    },
  });
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'Firestore unavailable' }, { status: 503 });

  const body = await req.json();
  const provider = body?.provider === 'facebook' ? 'facebook' : 'google';
  const existing = await getOAuthProviderConfig(provider);

  const clientId = String(body?.clientId ?? existing.clientId).trim();
  const plainSecret = String(body?.clientSecret ?? '').trim();
  const encryptedClientSecret = plainSecret
    ? encryptSecret(plainSecret)
    : encryptSecret(existing.clientSecret);

  const apex = process.env.NEXT_PUBLIC_APP_URL || 'https://eatalyft.cm';
  const callbackUrl = String(body?.callbackUrl || existing.callbackUrl || `${apex}/api/auth/oauth/callback`).trim();
  const mobileRedirectUri = String(body?.mobileRedirectUri || existing.mobileRedirectUri || 'eatalyft-customer://oauth').trim();

  await db.doc('system/settings/security/oauth_providers').set(
    {
      [provider]: {
        enabled: Boolean(body?.enabled ?? true),
        clientId,
        encryptedClientSecret,
        callbackUrl,
        mobileRedirectUri,
        updatedAt: new Date().toISOString(),
        updatedBy: admin.uid,
      },
    },
    { merge: true },
  );

  return NextResponse.json({ ok: true, provider, callbackUrl, mobileRedirectUri });
}