import crypto from 'node:crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';

export interface OAuthProviderConfig {
  enabled: boolean;
  clientId: string;
  encryptedClientSecret: string;
  callbackUrl: string;
  mobileRedirectUri: string;
  updatedAt?: string;
}

export interface DecryptedOAuthProvider {
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  mobileRedirectUri: string;
}

function getEncryptionKey(): Buffer {
  const raw =
    process.env.OAUTH_VAULT_KEY ||
    process.env.SESSION_JWT_SECRET ||
    'eatalyft-default-32-byte-vault-key!!';
  return crypto.createHash('sha256').update(raw).digest();
}

export function encryptSecret(plainText: string): string {
  if (!plainText) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
}

export function decryptSecret(cipherPayload: string): string {
  if (!cipherPayload || !cipherPayload.includes('.')) return '';
  try {
    const [ivB64, tagB64, dataB64] = cipherPayload.split('.');
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivB64, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export async function getOAuthProviderConfig(
  provider: 'google' | 'facebook',
): Promise<DecryptedOAuthProvider> {
  const apex = process.env.NEXT_PUBLIC_APP_URL || 'https://eatalyft.cm';
  const defaultCallback = `${apex}/api/auth/oauth/callback`;
  const defaultMobileUri = 'eatalyft-customer://oauth';

  const db = getAdminFirestore();
  if (db) {
    try {
      const snap = await db.doc('system/settings/security/oauth_providers').get();
      if (snap.exists) {
        const entry = snap.data()?.[provider] as OAuthProviderConfig | undefined;
        if (entry?.clientId) {
          return {
            enabled: Boolean(entry.enabled),
            clientId: entry.clientId,
            clientSecret: decryptSecret(entry.encryptedClientSecret),
            callbackUrl: entry.callbackUrl || defaultCallback,
            mobileRedirectUri: entry.mobileRedirectUri || defaultMobileUri,
          };
        }
      }
    } catch {
      // fall back to env vars
    }
  }

  if (provider === 'google') {
    const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';
    const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET || '';
    return {
      enabled: Boolean(clientId),
      clientId,
      clientSecret,
      callbackUrl: defaultCallback,
      mobileRedirectUri: defaultMobileUri,
    };
  }

  const fbId = process.env.FACEBOOK_APP_ID || process.env.NEXT_PUBLIC_FACEBOOK_APP_ID || '';
  const fbSecret = process.env.FACEBOOK_APP_SECRET || '';
  return {
    enabled: Boolean(fbId),
    clientId: fbId,
    clientSecret: fbSecret,
    callbackUrl: defaultCallback,
    mobileRedirectUri: defaultMobileUri,
  };
}