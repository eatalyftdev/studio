import { NextRequest, NextResponse } from 'next/server';
import { getOAuthProviderConfig } from '@/lib/security/oauth-vault';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const provider = req.nextUrl.searchParams.get('provider') === 'facebook' ? 'facebook' : 'google';
  const platform = req.nextUrl.searchParams.get('platform') === 'mobile' ? 'mobile' : 'web';
  const cfg = await getOAuthProviderConfig(provider);

  if (!cfg.enabled || !cfg.clientId) {
    return NextResponse.json(
      {
        error: 'OAUTH_NOT_CONFIGURED',
        message: `${provider === 'google' ? 'Google' : 'Facebook'} sign-in is not yet enabled in Admin Security Settings.`,
        callbackUrl: cfg.callbackUrl,
      },
      { status: 503 },
    );
  }

  const state = Buffer.from(JSON.stringify({ provider, platform, ts: Date.now() })).toString('base64url');

  if (provider === 'google') {
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', cfg.clientId);
    url.searchParams.set('redirect_uri', cfg.callbackUrl);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('prompt', 'select_account');
    url.searchParams.set('state', state);
    return NextResponse.redirect(url.toString());
  }

  const fbUrl = new URL('https://www.facebook.com/v20.0/dialog/oauth');
  fbUrl.searchParams.set('client_id', cfg.clientId);
  fbUrl.searchParams.set('redirect_uri', cfg.callbackUrl);
  fbUrl.searchParams.set('scope', 'email,public_profile');
  fbUrl.searchParams.set('state', state);
  return NextResponse.redirect(fbUrl.toString());
}