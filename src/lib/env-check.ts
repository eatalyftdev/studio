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

  /* Security */
  { name: 'RECAPTCHA_SECRET_KEY',         required: false, description: 'Google reCAPTCHA v3 secret' },
  { name: 'NEXT_PUBLIC_RECAPTCHA_SITE_KEY', required: false, description: 'Google reCAPTCHA v3 public site key' },
  { name: 'NEXT_PUBLIC_ADMIN_UID',        required: false, description: 'Super admin Firebase UID' },
  { name: 'ADMIN_UID',                    required: false, description: 'Super admin Firebase UID (server-side)' },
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

  /* WhatsApp — Twilio */
  { name: 'TWILIO_ACCOUNT_SID',     required: false, description: 'Twilio account SID for WhatsApp messaging' },
  { name: 'TWILIO_AUTH_TOKEN',      required: false, description: 'Twilio auth token' },
  { name: 'TWILIO_WHATSAPP_FROM',   required: false, description: 'Twilio WhatsApp sender number' },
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
