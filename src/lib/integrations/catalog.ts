/**
 * Third-party provider catalog (Phase 6).
 *
 * Static definitions only — NO secret values. Each card declares which keys
 * it needs (secret or plain), whether it is testable, its webhook path, and
 * setup instructions. Values live in the encrypted vault (Phase-1 table) or
 * env fallback, read via getCredential().
 */
import type { LucideIcon } from 'lucide-react';
import {
  BadgeCheck,
  Bell,
  Bus,
  CreditCard,
  Mail,
  MessageSquare,
  Plane,
  Smartphone,
  TrendingUp,
  Wifi,
} from 'lucide-react';

export interface VaultField {
  key: string;
  label: string;
  secret: boolean;
  placeholder?: string;
}

export interface ProviderDef {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  fields: VaultField[];
  webhookPath?: string;
  testable: boolean;
  instructions: string[];
}

export const PROVIDER_CATALOG: ProviderDef[] = [
  {
    id: 'didit',
    label: 'Didit — Identity Verification',
    description: 'KYC sessions, decisions and webhooks for Tier 1/2 verification.',
    icon: BadgeCheck,
    fields: [
      { key: 'api_key', label: 'API key (x-api-key)', secret: true, placeholder: 'didit_live_…' },
      { key: 'workflow_tier1', label: 'Workflow ID — Tier 1', secret: false, placeholder: 'wf_…' },
      { key: 'workflow_tier2', label: 'Workflow ID — Tier 2', secret: false, placeholder: 'wf_…' },
      { key: 'webhook_secret', label: 'Webhook secret (shared key)', secret: true },
    ],
    webhookPath: '/api/webhooks/didit',
    testable: true,
    instructions: [
      'Console → Workflows: create Tier 1 (ID + liveness + face + IP) and Tier 2 (+AML/sanctions + proof of address) workflows; paste the UUIDs above.',
      'Console → Developers → API keys: create sandbox and production keys separately.',
      'Console → Webhooks: add a v3 destination pointing at the webhook URL below (copy button), then paste its shared secret above.',
      'Test uses a decision lookup on a dummy id (401 = bad key, 404 = key works) — free, no credits spent.',
    ],
  },
  {
    id: 'mesomb',
    label: 'MeSomb — Mobile Money',
    description: 'MTN / Orange collections, deposits and status webhooks.',
    icon: CreditCard,
    fields: [
      { key: 'application_key', label: 'Application key', secret: true },
      { key: 'access_key', label: 'Access key', secret: true },
      { key: 'secret_key', label: 'Secret key', secret: true },
      { key: 'webhook_secret', label: 'Webhook secret', secret: true },
    ],
    webhookPath: '/api/webhook/mesomb',
    testable: false,
    instructions: [
      'Keys come from the MeSomb dashboard (sandbox vs production applications).',
      'Point the MeSomb webhook at the URL below; verification uses the webhook secret.',
      'Runtime still reads MESOMB_* env vars until vault rows are saved — vault wins when present.',
    ],
  },
  {
    id: 'fx_ecb',
    label: 'ECB — FX Reference Rates',
    description: 'Keyless euro reference feed used by the rate engine.',
    icon: TrendingUp,
    fields: [
      { key: 'feed_url', label: 'Feed URL override', secret: false, placeholder: 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml' },
    ],
    testable: false,
    instructions: [
      'No credentials needed. Override the feed URL per environment for testing.',
      'Set FX_ECB_DISABLED=true to run peg-only.',
    ],
  },
  {
    id: 'mailgun',
    label: 'Mailgun — Email',
    description: 'Transactional email for notifications and receipts.',
    icon: Mail,
    fields: [
      { key: 'api_key', label: 'API key', secret: true },
      { key: 'domain', label: 'Domain', secret: false, placeholder: 'mg.eatalyft.cm' },
      { key: 'from_email', label: 'From address', secret: false, placeholder: 'no-reply@eatalyft.cm' },
    ],
    testable: false,
    instructions: ['Create sandbox (test) and production domains separately in Mailgun.'],
  },
  {
    id: 'sms',
    label: 'SMS Gateway',
    description: 'OTP and transactional SMS.',
    icon: MessageSquare,
    fields: [
      { key: 'api_key', label: 'API key', secret: true },
      { key: 'sender_id', label: 'Sender ID', secret: false },
    ],
    testable: false,
    instructions: ['Use test credentials in sandbox; production sender IDs need carrier approval.'],
  },
  {
    id: 'esim',
    label: 'eSIM API',
    description: 'eSIM inventory and provisioning.',
    icon: Wifi,
    fields: [
      { key: 'api_key', label: 'API key', secret: true },
      { key: 'endpoint', label: 'Endpoint', secret: false },
    ],
    testable: false,
    instructions: ['Sandbox endpoint returns test profiles; production issues live eSIMs.'],
  },
  {
    id: 'flights',
    label: 'Flights API',
    description: 'Flight search and booking.',
    icon: Plane,
    fields: [
      { key: 'api_key', label: 'API key', secret: true },
      { key: 'endpoint', label: 'Endpoint', secret: false },
    ],
    testable: false,
    instructions: ['Keep test PNRs out of production reporting.'],
  },
  {
    id: 'bus',
    label: 'Bus API',
    description: 'Inter-city schedules and ticketing.',
    icon: Bus,
    fields: [
      { key: 'api_key', label: 'API key', secret: true },
      { key: 'endpoint', label: 'Endpoint', secret: false },
    ],
    testable: false,
    instructions: ['Sandbox schedules are fixtures; production mirrors operator feeds.'],
  },
  {
    id: 'webpush',
    label: 'Web Push (VAPID)',
    description: 'PWA + desktop push. Generate: npx web-push generate-vapid-keys.',
    icon: Bell,
    fields: [
      { key: 'public_key', label: 'VAPID public key', secret: false },
      { key: 'private_key', label: 'VAPID private key', secret: true },
      { key: 'subject', label: 'Subject (mailto)', secret: false, placeholder: 'mailto:support@eatalyft.cm' },
    ],
    testable: false,
    instructions: ['Use one keypair per environment; the public key must match NEXT_PUBLIC_VAPID_PUBLIC_KEY.'],
  },
  {
    id: 'expo_push',
    label: 'Expo Push Service',
    description: 'Native iOS/Android push. Token: expo.dev → Account → Access Tokens.',
    icon: Smartphone,
    fields: [
      { key: 'access_token', label: 'Access token', secret: true },
    ],
    testable: false,
    instructions: ['One token per Expo account; production pushes require production builds.'],
  },
];
