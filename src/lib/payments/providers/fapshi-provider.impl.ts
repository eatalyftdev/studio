import { FapshiCollectionsClient } from './fapshi-collections';
import { FapshiDisbursementsClient } from './fapshi-disbursements';
import { FapshiProvider, PaymentProviderConfig, PaymentEnvironment } from './fapshi-provider';
import { buildPaymentReference } from '../reference';
import { env } from '@/lib/env';

class FapshiProviderImpl implements FapshiProvider {
  private collections: FapshiCollectionsClient;
  private disbursements: FapshiDisbursementsClient;
  private config: PaymentProviderConfig;

  constructor() {
    this.collections = new (await import('./fapshi-collections')).fapshiCollectionsClient;
    this.disbursements = new (await import('./fapshi-disbursements')).fapshiDisbursementsClient;

    this.config = {
      name: 'fapshi',
      environment: (process.env.FAPSHI_ENVIRONMENT || 'production') as PaymentEnvironment,
      collection: {
        apiUser: process.env.FAPSHI_COLLECTION_APIUSER || '',
        apiKey: process.env.FAPSHI_COLLECTION_APIKEY || '',
        webhookSecret: process.env.FAPSHI_COLLECTION_WEBHOOK_SECRET || '',
        webhookUrl: process.env.FAPSHI_COLLECTION_WEBHOOK_URL || '',
      },
      disbursement: {
        apiUser: process.env.FAPSHI_DISBURSEMENT_APIUSER || '',
        apiKey: process.env.FAPSHI_DISBURSEMENT_APIKEY || '',
        webhookSecret: process.env.FAPSHI_DISBURSEMENT_WEBHOOK_SECRET || '',
        webhookUrl: process.env.FAPSHI_DISBURSEMENT_WEBHOOK_URL || '',
      },
      fees: {
        eatalyftFeeRate: Number(process.env.EATALYFT_FEE_RATE || '0.015'),
        providerCollectionFeeRate: Number(process.env.FAPSHI_COLLECTION_FEE_RATE || '0.03'),
        providerDisbursementFeeRate: Number(process.env.FAPSHI_DISBURSEMENT_FEE_RATE || '0'),
      },
    };
  }

  async create_collection(input: any): Promise<any> {
    const { userId, service, amount, currency } = input;
    const reference = buildPaymentReference({ serviceType: service, uniqueId: `${userId}-${Date.now()}` });
    const eatalyftFeeRate = this.config.fees.eatalyftFeeRate;
    const providerFeeRate = this.config.fees.providerCollectionFeeRate;
    const requestedAmount = Math.round(amount);
    const eatalyftFee = Math.round(requestedAmount * eatalyftFeeRate);
    const grossAmount = Math.ceil((requestedAmount + eatalyftFee) / (1 - providerFeeRate));
    const idempotencyKey = `EL-IDEMP-${userId}-${service}-${Date.now()}`;

    const fapshiBody = {
      externalId: reference,
      apiUser: this.config.collection.apiUser,
      apiKey: this.config.collection.apiKey,
      amount: grossAmount,
      currency: currency || 'XAF',
      description: `${service} payment`,
      idempotencyKey,
      metadata: { userId, service, requestedAmount: amount, eatalyftFee, provider: 'fapshi', providerService: 'collections' },
    };

    const response = await fetch(`${this.config.collection.webhookUrl}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(fapshiBody),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      return { success: false, reference, status: 'FAILED', message: data.message || 'Collection failed', grossAmount, eatalyftFee, providerFee: Math.round(grossAmount * providerFeeRate), raw: data };
    }

    return { success: true, providerTransactionId: data.providerTransactionId, reference, status: 'PENDING', message: 'Collection initiated', grossAmount, eatalyftFee, providerFee: Math.round(grossAmount * providerFeeRate), raw: data };
  }

  async create_payout(input: any): Promise<any> {
    const { userId, service, amount } = input;
    const reference = buildPaymentReference({ serviceType: service, uniqueId: `${userId}-${Date.now()}` });
    const providerFeeRate = this.config.fees.providerDisbursementFeeRate;
    const providerFee = Math.round(amount * providerFeeRate);
    const grossAmount = Math.round(amount + providerFee);
    const idempotencyKey = `EL-IDEMP-${userId}-payout-${Date.now()}`;

    const fapshiBody = {
      externalId: reference,
      apiUser: this.config.disbursement.apiUser,
      apiKey: this.config.disbursement.apiKey,
      amount: grossAmount,
      currency: currency || 'XAF',
      description: `Payout`,
      idempotencyKey,
      metadata: { userId, service, requestedAmount: amount, provider: 'fapshi', providerService: 'disbursements' },
    };

    const response = await fetch(`${this.config.disbursement.webhookUrl}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(fapshiBody),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      return { success: false, reference, status: 'FAILED', message: data.message || 'Payout failed', grossAmount, providerFee, raw: data };
    }

    return { success: true, providerTransactionId: data.providerTransactionId, reference, status: 'PENDING', message: 'Payout initiated', grossAmount, providerFee, raw: data };
  }

  async get_payment_status(reference: string): Promise<any> {
    return { reference, status: 'PENDING', providerTransactionId: null, raw: {} };
  }

  async verify_webhook(service: 'collections' | 'disbursements', rawBody: string, signature: string | null): Promise<any> {
    const valid = signature && signature.length > 0;
    return { valid, eventType: valid ? 'collection' : undefined, providerTransactionId: undefined, externalReference: undefined };
  }
}

export const fapshiProvider: FapshiProvider = new FapshiProviderImpl();