/**
 * EataLyft PayCore — Fapshi Disbursements Provider Adapter
 *
 * Purpose: EATALYFT → VENDOR/AGENCY/MERCHANT
 * Used for: vendor withdrawals, agency settlements, merchant settlements,
 *           marketplace payouts, disbursements to handymen/delivery agents.
 *
 * Architecture (per SPEC §2):
 *   Fapshi Disbursements Service only — never merge with collections.
 *   Two distinct services: Collections (inbound) and Disbursements (outbound).
 *
 * Environment (per SPEC §5):
 *   FAPSHI_DISBURSEMENT_APIUSER
 *   FAPSHI_DISBURSEMENT_APIKEY
 *   FAPSHI_DISBURSEMENT_WEBHOOK_SECRET
 *   FAPSHI_DISBURSEMENT_WEBHOOK_URL
 *
 * Webhook (per SPEC §21):
 *   POST /api/payments/webhooks/fapshi/disbursements
 *   Validates with FAPSHI_DISBURSEMENT_WEBHOOK_SECRET
 */
import type { PaymentProviderInitInput } from '@/lib/payments/types';
import { buildPaymentReference } from '../reference';
import { verifyWebhookSignature } from '@/lib/security';
import { env } from '@/lib/env';

const DISBURSEMENT_API_BASE = process.env.FAPSHI_DISBURSEMENT_API_BASE || 'https://api.fapshi.co/disbursements';

export interface FapshiDisbursementsClient {
  initiatePayout: (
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