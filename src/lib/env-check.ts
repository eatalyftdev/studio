/**
 * @fileOverview EataLyft — Server Environment Validation
 * Run this at startup to ensure all required env variables are present.
 * Missing vars are logged as errors; the server is warned but not stopped
 * (to avoid breaking builds when vars are set at runtime, e.g. Vercel).
 */

import { logger } from '@/lib/server-logger';

interface EnvVar {
  name: string;
  required: boolean;
  description: string;
}

const ENV_MANIFEST: EnvVar[] = [
  /* Firebase Admin SDK (server-side) */
  { name: 'FIREBASE_PROJECT_ID',    required: true,  description: 'Firebase project ID for Admin SDK' },
  { name: 'FIREBASE_CLIENT_EMAIL',  required: true,  description: 'Firebase service account email' },
  { name: 'FIREBASE_PRIVATE_KEY',   required: true,  description: 'Firebase service account private key' },

  /* Firebase Client SDK (public) */
  { name: 'NEXT_PUBLIC_FIREBASE_API_KEY',            required: true, description: 'Firebase Web API key' },
  { name: 'NEXT_PUBLIC_FIREBASE_PROJECT_ID',         required: true, description: 'Firebase project ID (client)' },
  { name: 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',        required: true, description: 'Firebase auth domain' },
  { name: 'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',required: false, description: 'FCM sender ID' },
  { name: 'NEXT_PUBLIC_FIREBASE_APP_ID',             required: false, description: 'Firebase app ID' },

  /* Payment Gateway */
  { name: 'MESOMB_APPLICATION_KEY', required: false, description: 'MeSomb payment application key' },
  { name: 'MESOMB_ACCESS_KEY',      required: false, description: 'MeSomb access key' },
  { name: 'MESOMB_SECRET_KEY',      required: false, description: 'MeSomb secret key' },

  /* Email */
  { name: 'MAILGUN_API_KEY',     required: false, description: 'Mailgun API key for email dispatch' },
  { name: 'MAILGUN_DOMAIN',      required: false, description: 'Mailgun sending domain' },

  /* KYC / Didit (vault first, env fallback; missing → KYC_NOT_CONFIGURED 503) */
  { name: 'KYC_MASTER_KEY',       required: false, description: 'AES-256-GCM vault master key for KYC credentials' },
  { name: 'DIDIT_API_KEY',        required: false, description: 'Didit v3 API key (x-api-key)' },
  { name: 'KYC_WORKFLOW_TIER1',   required: false, description: 'Didit tier-1 workflow UUID (alt: DIDIT_WORKFLOW_ID)' },
  { name: 'KYC_WORKFLOW_TIER2',   required: false, description: 'Didit tier-2 workflow UUID' },
  { name: 'DIDIT_WEBHOOK_SECRET', required: false, description: 'Didit webhook HMAC secret (X-Signature-V2)' },
  { name: 'KYC_ENVIRONMENT',      required: false, description: 'sandbox | production for KYC provider' },
  { name: 'KYC_RETURN_URL',       required: false, description: 'KYC hosted-flow return URL (default: /kyc/return)' },

  /* Security */
  { name: 'RECAPTCHA_SECRET_KEY',         required: false, description: 'Google reCAPTCHA v3 secret' },
  { name: 'NEXT_PUBLIC_RECAPTCHA_SITE_KEY', required: false, description: 'Google reCAPTCHA v3 public site key' },
  { name: 'NEXT_PUBLIC_ADMIN_UID',        required: false, description: 'Super admin Firebase UID' },
  { name: 'REDIS_URL',         required: false, description: 'Redis URL (redis://user:pass@host:port or rediss://...); omitted → degraded mode with warning' },
  { name: 'WEBSOCKET_SECRET',             required: true,  description: 'Shared secret for internal WebSocket engine auth' },

  /* WebSocket URLs */
  { name: 'WEBSOCKET_URL',         required: true,  description: 'WebSocket server URL for server-to-server calls (e.g. http://localhost:3001)' },
  { name: 'NEXT_PUBLIC_WS_URL',    required: false, description: 'Intentional browser WebSocket URL; falls back to origin-based detection in dev/Replit' },

  /* Google */
  { name: 'NEXT_PUBLIC_GOOGLE_MAPS_API_KEY', required: false, description: 'Google Maps API key' },

  /* AI — Genkit / Gemini */
  { name: 'GOOGLE_GENAI_API_KEY', required: false, description: 'Google Gemini / Genkit API key for AI features' },

  /* AWS / S3 */
  { name: 'AWS_REGION',            required: false, description: 'AWS region for S3 storage' },
  { name: 'AWS_ACCESS_KEY_ID',     required: false, description: 'AWS access key ID' },
  { name: 'AWS_SECRET_ACCESS_KEY', required: false, description: 'AWS secret access key' },
  { name: 'AWS_S3_BUCKET',         required: false, description: 'S3 bucket name for file uploads' },

  /* WhatsApp — Twilio: REMOVED. The only caller was src/api/whatsapp/twilio.ts,
     which sat outside src/app/ and was therefore never routed. Live WhatsApp
     delivery is the Meta Cloud API via src/lib/meta-whatsapp.ts. */
];

let checked = false;

export function validateEnv(): void {
  if (checked) return;
  checked = true;

  const missing: string[] = [];
  const warnings: string[] = [];

  for (const env of ENV_MANIFEST) {
    const value = process.env[env.name];
    if (!value || value.trim() === '') {
      if (env.required) {
        missing.push(env.name);
      } else {
        warnings.push(env.name);
      }
    }
  }

  if (warnings.length > 0) {
    logger.warn('[EnvCheck] Optional env variables not set — some features may be unavailable', {
      extra: { vars: warnings },
    });
  }

  if (missing.length > 0) {
    logger.error('[EnvCheck] REQUIRED environment variables are missing!', {
      extra: { missing },
    });
    // In a Node.js microservice you'd call process.exit(1) here.
    // In Next.js serverless, we just emit a loud error so it's visible in logs.
    if (process.env.NODE_ENV === 'production') {
      console.error(
        '\n\n⛔  FATAL: Required environment variables are missing:\n',
        missing.map((v) => `  • ${v}`).join('\n'),
        '\n  The server may malfunction. Set these values in your .env file or deployment secrets.\n'
      );
    }
  }
}
