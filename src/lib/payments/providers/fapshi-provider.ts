/**
 * EataLyft PayCore — Fapshi Provider Abstraction
 *
 * Purpose: Unified provider interface separating Collections and Disbursements
 * per SPEC §2. Allows future StripeProvider or CardProvider plug-ins.
 *
 * Architecture (per SPEC §2):
 *   FapshiProvider internally separates FapshiCollectionsClient and
 *   FapshiDisbursementClient to allow future StripeProvider or CardProvider
 *   plug-ins.
 *
 * Environment (per SPEC §5):
 *   FAPSHI_COLLECTION_APIUSER, FAPSHI_COLLECTION_APIKEY,
 *   FAPSHI_COLLECTION_WEBHOOK_SECRET, FAPSHI_COLLECTION_WEBHOOK_URL
 *   FAPSHI_DISBURSEMENT_APIUSER, FAPSHI_DISBURSEMENT_APIKEY,
 *   FAPSHI_DISBURSEMENT_WEBHOOK_SECRET, FAPSHI_DISBURSEMENT_WEBHOOK_URL
 *   FAPSHI_ENVIRONMENT
 *
 * Provider Interface (per SPEC #3):
 *   create_collection() — customer deposit
 *   create_payout() — vendor payout
 *   get_payment_status() — status check
 *   verify_webhook() — webhook verification
 */
import { FapshiCollectionsClient } from './fapshi-collections';
import { FapshiDisbursementsClient } from './fapshi-disbursements';
import { env } from '@/lib/env';

export type PaymentEnvironment = 'development' | 'staging' | 'production' | 'test';

export interface PaymentProviderConfig {
  name: string;
  environment: PaymentEnvironment;
  collection: {
    apiUser: string;
    apiKey: string;
    webhookSecret: string;
    webhookUrl: string;
  };
  disbursement: {
    apiUser: string;
    apiKey: string;
    webhookSecret: string;
    webhookUrl: string;
  };
  fees: {
    eatalyftFeeRate: number;
    providerCollectionFeeRate: number;
    providerDisbursementFeeRate: number;
  };
}

export interface FapshiProvider {
  create_collection: (
    input: {
      userId: string;
      service: string;
      serviceOrderId?: string;
      amount: number;
      currency?: string;
      phone?: string;
      name?: string;
      email?: string;
      metadata?: Record<string, unknown>;
    }
  ) => Promise<{
    success: boolean;
    providerTransactionId?: string;
    reference: string;
    status: string;
    message: string;
    grossAmount: number;
    eatalyftFee: number;
    providerFee: number;
    raw: any;
  }>;

  create_payout: (
    input: {
      userId: string;
      service: string;
      vendorId: string;
      vendorName: string;
      amount: number;
      currency?: string;
      phone?: string;
      reference?: string;
      metadata?: Record<string, unknown>;
    }
  ) => Promise<{
    success: boolean;
    providerTransactionId?: string;
    reference: string;
    status: string;
    message: string;
    grossAmount: number;
    providerFee: number;
    raw: any;
  }>;

  get_payment_status: (reference: string) => Promise<{
    reference: string;
    status: 'SUCCESS' | 'FAILED' | 'PENDING' | 'PROCESSING';
    providerTransactionId?: string;
    raw: any;
  }>;

  verify_webhook: (
    service: 'collections' | 'disbursements',
    rawBody: string,
    signature: string | null
  ) => Promise<{
    valid: boolean;
    eventType?: string;
    providerTransactionId?: string;
    externalReference?: string;
    paymentReference?: string;
  }>;
}