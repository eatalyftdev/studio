import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';
import { logger } from '@/lib/server-logger';
import type { AuthContext } from '@/lib/api-auth';

const SENSITIVE_KEYS = ['SECRET', 'KEY', 'TOKEN', 'PASSWORD', 'PASS', 'PRIVATE', 'CREDENTIAL'];

function isSensitive(key: string): boolean {
  const upper = key.toUpperCase();
  return SENSITIVE_KEYS.some(s => upper.includes(s));
}

function maskValue(key: string, value: string): string {
  if (!value) return '';
  if (!isSensitive(key)) return value;
  if (value.length <= 8) return '••••••••';
  return value.slice(0, 4) + '•'.repeat(Math.min(value.length - 8, 20)) + value.slice(-4);
}

const ENV_MANIFEST: Array<{ key: string; description: string; category: string; required: boolean }> = [
  { key: 'NEXT_PUBLIC_FIREBASE_API_KEY', description: 'Firebase Web API Key', category: 'AUTH', required: true },
  { key: 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', description: 'Firebase Auth Domain', category: 'AUTH', required: true },
  { key: 'NEXT_PUBLIC_FIREBASE_PROJECT_ID', description: 'Firebase Project ID', category: 'AUTH', required: true },
  { key: 'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET', description: 'Firebase Storage Bucket', category: 'AUTH', required: true },
  { key: 'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID', description: 'Firebase Messaging Sender ID', category: 'AUTH', required: true },
  { key: 'NEXT_PUBLIC_FIREBASE_APP_ID', description: 'Firebase App ID', category: 'AUTH', required: true },
  { key: 'FIREBASE_SERVICE_ACCOUNT_KEY', description: 'Firebase Admin SDK Service Account (JSON)', category: 'AUTH', required: true },
  { key: 'MESOMB_MICROSERVICE_URL', description: 'Legacy MeSomb microservice Base URL (unused — in-system execution; only if USE_EXTERNAL_PAYMENT_SERVICE=true)', category: 'PAYMENTS', required: false },
  { key: 'MESOMB_APPLICATION_KEY', description: 'MeSomb Application Key', category: 'PAYMENTS', required: true },
  { key: 'MESOMB_ACCESS_KEY', description: 'MeSomb Access Key', category: 'PAYMENTS', required: true },
  { key: 'MESOMB_SECRET_KEY', description: 'MeSomb Secret Key', category: 'PAYMENTS', required: true },
  { key: 'MESOMB_WEBHOOK_SECRET', description: 'MeSomb webhook signing secret (whsec_…) — verifies X-MeSomb-Webhook-Signature', category: 'PAYMENTS', required: true },
  { key: 'MESOMB_SERVICE_KEY', description: 'MeSomb Service-to-Service Key', category: 'PAYMENTS', required: false },
  { key: 'EATAPAY_INTERNAL_KEY', description: 'EataPay internal authentication secret (legacy service-to-service)', category: 'PAYMENTS', required: false },
  { key: 'USE_EXTERNAL_PAYMENT_SERVICE', description: 'Set true to re-enable the legacy external payment microservice', category: 'PAYMENTS', required: false },
  { key: 'PAYMENT_SIMULATION', description: 'Enable mock payment mode (true/false)', category: 'PAYMENTS', required: false },
  { key: 'WEBSOCKET_INTERNAL_URL', description: 'WebSocket Engine internal URL (e.g. http://localhost:3001)', category: 'SERVICES', required: false },
  { key: 'WEBSOCKET_SECRET', description: 'WebSocket Engine internal secret (x-ws-secret)', category: 'SERVICES', required: false },
  { key: 'ADMIN_UID', description: 'Firebase UID of the platform super-admin', category: 'SYSTEM', required: true },
  { key: 'RIDE_API_URL', description: 'Rides Microservice Base URL', category: 'SERVICES', required: false },
  { key: 'FOOD_API_URL', description: 'Food Microservice Base URL', category: 'SERVICES', required: false },
  { key: 'PARCEL_API_URL', description: 'Parcel/Logistics Microservice Base URL', category: 'SERVICES', required: false },
  { key: 'WEBSOCKET_URL', description: 'WebSocket/Socket.IO Server URL', category: 'SERVICES', required: false },
  { key: 'MAILGUN_API_KEY', description: 'Mailgun API Key for transactional email', category: 'THIRD_PARTY', required: false },
  { key: 'MAILGUN_DOMAIN', description: 'Mailgun Email Domain', category: 'THIRD_PARTY', required: false },
  { key: 'AWS_S3_BUCKET', description: 'AWS S3 Bucket Name for file storage', category: 'THIRD_PARTY', required: false },
  { key: 'AWS_ACCESS_KEY_ID', description: 'AWS Access Key ID', category: 'THIRD_PARTY', required: false },
  { key: 'AWS_SECRET_ACCESS_KEY', description: 'AWS Secret Access Key', category: 'THIRD_PARTY', required: false },
  { key: 'AWS_REGION', description: 'AWS Region', category: 'THIRD_PARTY', required: false },
  { key: 'NEXT_PUBLIC_RECAPTCHA_SITE_KEY', description: 'Google reCAPTCHA v3 Site Key', category: 'THIRD_PARTY', required: false },
  { key: 'RECAPTCHA_SECRET_KEY', description: 'Google reCAPTCHA v3 Secret Key', category: 'THIRD_PARTY', required: false },
  { key: 'GOOGLE_GENAI_API_KEY', description: 'Google Gemini / Genkit AI API Key', category: 'THIRD_PARTY', required: false },
  { key: 'NODE_ENV', description: 'Runtime environment (development/production)', category: 'SYSTEM', required: true },
  { key: 'NEXT_PUBLIC_APP_URL', description: 'Public-facing application URL', category: 'SYSTEM', required: false },
  { key: 'AUTH_TOKEN_SECRET', description: 'v2 Auth JWT signing secret', category: 'AUTH', required: false },
  { key: 'SESSION_JWT_SECRET', description: 'Session JWT fallback signing secret', category: 'AUTH', required: false },
];

export const GET = withAdminAuth(async (_req: NextRequest) => {
  const entries = ENV_MANIFEST.map(entry => ({
    key: entry.key,
    description: entry.description,
    category: entry.category,
    required: entry.required,
    configured: !!process.env[entry.key],
    masked: isSensitive(entry.key),
    value: maskValue(entry.key, process.env[entry.key] || ''),
    source: 'system',
    canEdit: false,
  }));

  let customList: any[] = [];
  if (isAdminConfigured()) {
    try {
      const db = getAdminFirestore();
      if (!db) throw new Error('Firestore not initialized');
      const configSnap = await db
        .collection('system').doc('settings')
        .collection('env_config').doc('custom')
        .get();
      const customEntries: Record<string, any> = configSnap.exists ? (configSnap.data() || {}) : {};

      customList = Object.entries(customEntries).map(([key, meta]: [string, any]) => ({
        key,
        description: meta.description || '',
        category: meta.category || 'SYSTEM',
        required: false,
        configured: !!meta.value,
        masked: isSensitive(key),
        value: isSensitive(key) ? maskValue(key, meta.value || '') : (meta.value || ''),
        source: 'firestore',
        canEdit: true,
        updatedAt: meta.updatedAt,
        updatedBy: meta.updatedBy,
      }));
    } catch {
      // non-fatal — return empty custom list
    }
  }

  return NextResponse.json({ entries, custom: customList });
}, 'settings');

export const POST = withAdminAuth(async (req: NextRequest, auth: AuthContext) => {
  const body = await req.json();
  const { key, value, description, category, action } = body;

  if (!key || typeof key !== 'string') {
    return NextResponse.json({ error: 'key is required' }, { status: 400 });
  }

  if (!isAdminConfigured()) {
    return NextResponse.json({ error: 'Firebase Admin not configured' }, { status: 503 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'Firestore not initialized' }, { status: 503 });
  }
  const configRef = db
    .collection('system').doc('settings')
    .collection('env_config').doc('custom');

  if (action === 'delete') {
    const snap = await configRef.get();
    const existing = snap.exists ? (snap.data() || {}) : {};
    delete existing[key];
    await configRef.set(existing);
    await logger.info(`env_var_deleted: Env var deleted: ${key}`, { extra: { key, adminUid: auth.uid } });
    return NextResponse.json({ success: true });
  }

  const snap = await configRef.get();
  const existing = snap.exists ? (snap.data() || {}) : {};
  existing[key] = {
    value: value || '',
    description: description || '',
    category: category || 'SYSTEM',
    updatedAt: new Date().toISOString(),
    updatedBy: auth.uid,
  };
  await configRef.set(existing);
  await logger.info(`env_var_updated: Env var updated: ${key}`, { extra: { key, adminUid: auth.uid } });

  return NextResponse.json({ success: true });
}, 'settings');
