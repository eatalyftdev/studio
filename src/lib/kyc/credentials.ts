/**
 * EataLyft credentials vault helper (Phase 1; UI in Phase 6).
 *
 * getCredential(provider, env, key) reads the encrypted
 * `integration_credentials` row (service role), decrypts AES-256-GCM with
 * KYC_MASTER_KEY, caches briefly, and falls back to env vars when no DB
 * value exists. Secret VALUES never reach logs, URLs, or the browser —
 * only maskSecret() output (last 4) is UI-safe.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { getAdminFirestore } from '@/lib/firebase-admin';

const ALG = 'aes-256-gcm';
const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { value: string; expires: number }>();

function masterKey(): Buffer {
  const raw = process.env.KYC_MASTER_KEY?.trim();
  if (!raw) throw new Error('KYC_MASTER_KEY is not configured.');
  // Accept 64-hex-char or any passphrase (hashed to 32 bytes).
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex');
  return createHash('sha256').update(raw, 'utf8').digest();
}

/** AES-256-GCM → `v1:<iv b64>:<ciphertext b64>:<tag b64>`. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALG, masterKey(), iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${ct.toString('base64')}:${tag.toString('base64')}`;
}

export function decryptSecret(enc: string): string {
  const parts = enc.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('Unknown secret envelope.');
  const decipher = createDecipheriv(ALG, masterKey(), Buffer.from(parts[1], 'base64'));
  decipher.setAuthTag(Buffer.from(parts[3], 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(parts[2], 'base64')), decipher.final()]).toString('utf8');
}

export function maskSecret(value: string): string {
  if (!value) return '••••';
  return `••••${value.slice(-4)}`;
}

/** Legacy env fallbacks per provider/key (used when no DB row exists). */
const ENV_FALLBACK: Record<string, Record<string, string[]>> = {
  didit: {
    api_key: ['DIDIT_API_KEY'],
    workflow_tier1: ['KYC_WORKFLOW_TIER1', 'DIDIT_WORKFLOW_ID'],
    workflow_tier2: ['KYC_WORKFLOW_TIER2'],
    webhook_secret: ['DIDIT_WEBHOOK_SECRET'],
  },
  webpush: {
    public_key: ['VAPID_PUBLIC_KEY', 'NEXT_PUBLIC_VAPID_PUBLIC_KEY'],
    private_key: ['VAPID_PRIVATE_KEY'],
    subject: ['VAPID_SUBJECT'],
  },
  expo_push: {
    access_token: ['EXPO_ACCESS_TOKEN'],
  },
};

function envFallback(provider: string, keyName: string): string | null {
  for (const name of ENV_FALLBACK[provider]?.[keyName] ?? []) {
    const v = process.env[name]?.trim();
    if (v) return v;
  }
  return null;
}

export async function getCredential(provider: string, env: string, keyName: string): Promise<string | null> {
  const cacheKey = `${provider}:${env}:${keyName}`;
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.value;

  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('integration_credentials')
        .where('provider', '==', provider)
        .where('environment', '==', env)
        .where('key_name', '==', keyName)
        .where('is_active', '==', true)
        .limit(1)
        .get();
      if (!snap.empty) {
        const doc = snap.docs[0].data() as { value_enc?: string };
        const enc = doc.value_enc;
        if (enc) {
          const value = decryptSecret(enc);
          cache.set(cacheKey, { value, expires: Date.now() + CACHE_TTL_MS });
          return value;
        }
      }
    }
  } catch {
    // fall through to env fallback
  }
  const fb = envFallback(provider, keyName);
  if (fb) cache.set(cacheKey, { value: fb, expires: Date.now() + CACHE_TTL_MS });
  return fb;
}

export function clearCredentialCache(): void {
  cache.clear();
}
