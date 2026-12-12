import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { nextSequentialId, prefixForRole } from '@/lib/firebase/counters';
import { getOAuthProviderConfig } from '@/lib/security/oauth-vault';
import { triggerWelcomeEmailWithPromo } from '@/lib/email/welcome-trigger';
import { signSession, buildCookieAttributes, SESSION_COOKIE } from '@/lib/session-jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code') || '';
  const stateRaw = req.nextUrl.searchParams.get('state') || '';
  const apex = process.env.NEXT_PUBLIC_APP_URL || 'https://eatalyft.cm';

  let parsedState: { provider?: 'google' | 'facebook'; platform?: 'web' | 'mobile' } = {};
  try {
    parsedState = JSON.parse(Buffer.from(stateRaw, 'base64url').toString('utf8'));
  } catch { /* default */ }

  const provider = parsedState.provider === 'facebook' ? 'facebook' : 'google';
  const platform = parsedState.platform === 'mobile' ? 'mobile' : 'web';
  const cfg = await getOAuthProviderConfig(provider);

  if (!code || !cfg.clientId || !cfg.clientSecret) {
    return NextResponse.redirect(`${apex}/login?oauth_error=missing_code_or_config`);
  }

  try {
    let email = '';
    let name = '';

    if (provider === 'google') {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          redirect_uri: cfg.callbackUrl,
          grant_type: 'authorization_code',
        }),
      }).then((r) => r.json());

      const profile = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenRes.access_token}` },
      }).then((r) => r.json());

      email = String(profile.email || '').toLowerCase();
      name = String(profile.name || '');
    } else {
      const fbTokenUrl = new URL('https://graph.facebook.com/v20.0/oauth/access_token');
      fbTokenUrl.searchParams.set('client_id', cfg.clientId);
      fbTokenUrl.searchParams.set('redirect_uri', cfg.callbackUrl);
      fbTokenUrl.searchParams.set('client_secret', cfg.clientSecret);
      fbTokenUrl.searchParams.set('code', code);

      const tokenRes = await fetch(fbTokenUrl.toString()).then((r) => r.json());
      const profileUrl = new URL('https://graph.facebook.com/me');
      profileUrl.searchParams.set('fields', 'id,name,email');
      profileUrl.searchParams.set('access_token', tokenRes.access_token);

      const profile = await fetch(profileUrl.toString()).then((r) => r.json());
      email = String(profile.email || '').toLowerCase();
      name = String(profile.name || '');
    }

    if (!email) {
      return NextResponse.redirect(`${apex}/login?oauth_error=email_required`);
    }

    let fbUser;
    let isNewUser = false;
    try {
      fbUser = await adminAuth.getUserByEmail(email);
    } catch {
      isNewUser = true;
      fbUser = await adminAuth.createUser({
        email,
        
        displayName: name || email.split('@')[0],
      });
      await adminAuth.updateUser(fbUser.uid, { emailVerified: true }).catch(() => {});
    }

    const db = getAdminFirestore();
    let memberId = '';
    if (db) {
      const userRef = db.collection('users').doc(fbUser.uid);
      const snap = await userRef.get();
      if (!snap.exists) {
        isNewUser = true;
        memberId = await nextSequentialId(prefixForRole('customer'));
        await userRef.set({
          uid: fbUser.uid,
          memberId,
          email,
          displayName: name || email.split('@')[0],
          role: 'customer',
          authProvider: provider,
          kycStatus: 'unverified',
          status: 'active',
          createdAt: new Date().toISOString(),
          lastLoginAt: new Date().toISOString(),
        });
        await db.collection('wallets').doc(fbUser.uid).set(
          { uid: fbUser.uid, memberId, balance: 0, points: 0, currency: 'XAF', status: 'active' },
          { merge: true },
        );
      } else {
        memberId = snap.data()?.memberId || '';
        await userRef.set({ lastLoginAt: new Date().toISOString() }, { merge: true });
      }
    }

    if (isNewUser) {
      triggerWelcomeEmailWithPromo({ uid: fbUser.uid, email, displayName: name }).catch(() => {});
    }

    if (platform === 'mobile') {
      const customToken = await adminAuth.createCustomToken(fbUser.uid);
      const deepLink = `${cfg.mobileRedirectUri}?customToken=${encodeURIComponent(customToken)}&isNew=${isNewUser ? '1' : '0'}`;
      return NextResponse.redirect(deepLink);
    }

    const sessionCookie = await signSession({
      uid: fbUser.uid,
      role: 'customer',
      email,
      platform: 'web',
      sessionId: randomUUID(),
    });
    const cookie = buildCookieAttributes({ platform: 'web' });
    const destination = isNewUser ? `${apex}/user/dashboard?setupPin=1` : `${apex}/user/dashboard`;
    const res = NextResponse.redirect(destination);
    res.cookies.set({ ...cookie.options, name: SESSION_COOKIE, value: sessionCookie });
    return res;
  } catch {
    return NextResponse.redirect(`${apex}/login?oauth_error=callback_failed`);
  }
}