/**
 * EataLyft PayCore — Fapshi Collections Provider Adapter
 *
 * Purpose: CUSTOMER → EATALYFT
 * Used for: wallet deposits, bus payments, hotel payments, WiFi, eSIM, games, bills,
 *           handyman, nanny, and all other customer collections.
 *
 * Architecture (per SPEC §2):
 *   Fapshi Collections Service only — never merge with disbursements.
 *
 * Environment (per SPEC §5):
 *   FAPSHI_COLLECTION_APIUSER
 *   FAPSHI_COLLECTION_APIKEY
 *   FAPSHI_COLLECTION_WEBHOOK_SECRET
 *   FAPSHI_COLLECTION_WEBHOOK_URL
 *
 * Webhook (per SPEC §20):
 *   POST /api/payments/webhooks/fapshi/collections
 *   Validates with FAPSHI_COLLECTION_WEBHOOK_SECRET
 */
import type { PaymentProviderInitInput } from '@/lib/payments/types';
import { buildPaymentReference } from '../reference';
import { verifyWebhookSignature } from '@/lib/security';
import { env } from '@/lib/env';

const COLLECTION_API_BASE = process.env.FAPSHI_COLLECTION_API_BASE || 'https://api.fapshi.co/collections';

export interface FapshiCollectionsClient {
  initiateCollection: (
    input: PaymentProviderInitInput & { userId: string }
  ) => Promise<{
    success: boolean;
    providerRef?: string;
    reference: string;
    status: string;
    message: string;
    grossAmount?: number;
    eatalyftFee?: number;
    raw: any;
  }>;
  checkStatus: (reference: string) => Promise<{
    reference: string;
    status: 'SUCCESS' | 'FAILED' | 'PENDING';
    providerTransactionId?: string;
    raw: any;
  }>;
  verifyWebhook: (
    rawBody: string,
    signature: string | null
  ) => Promise<{
    valid: boolean;
    eventType?: string;
    providerTransactionId?: string;
    externalReference?: string;
  }>;
}
/**
 * EataLyft PayCore — Fapshi Collections Provider Adapter
 *
 * Purpose: CUSTOMER → EATALYFT
 * Used for: wallet deposits, bus payments, hotel payments, WiFi, eSIM, games, bills,
 *           handyman, nanny, and all other customer collections.
 *
 * Architecture (per SPEC §2):
 *   Fapshi Collections Service only — never merge with disbursements.
 *
 * Environment (per SPEC §5):
 *   FAPSHI_COLLECTION_APIUSER
 *   FAPSHI_COLLECTION_APIKEY
 *   FAPSHI_COLLECTION_WEBHOOK_SECRET
 *   FAPSHI_COLLECTION_WEBHOOK_URL
 *
 * Webhook (per SPEC §20):
 *   POST /api/payments/webhooks/fapshi/collections
 *   Validates with FAPSHI_COLLECTION_WEBHOOK_SECRET
 */
export {};