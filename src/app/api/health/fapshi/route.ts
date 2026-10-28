/**
 * EataLyft PayCore — Fapshi Health Endpoint
 * Returns status information about the Fapshi provider services.
 * Per SPEC #24: Health endpoints for monitoring and diagnostics.
 * Never exposes API keys or secrets.
 */

import { NextResponse } from 'next/server';
import { logServerError } from '@/lib/error-logger';

export async function GET(request: Request) {
  try {
    const collectionsApiUser = process.env.FAPSHI_COLLECTION_APIUSER;
    const collectionsApiKey = process.env.FAPSHI_COLLECTION_APIKEY;
    const collectionsWebhookSecret = process.env.FAPSHI_COLLECTION_WEBHOOK_SECRET;
    const collectionsWebhookUrl = process.env.FAPSHI_COLLECTION_WEBHOOK_URL;

    const disbursementsApiUser = process.env.FAPSHI_DISBURSEMENT_APIUSER;
    const disbursementsApiKey = process.env.FAPSHI_DISBURSEMENT_APIKEY;
    const disbursementsWebhookSecret = process.env.FAPSHI_DISBURSEMENT_WEBHOOK_SECRET;
    const disbursementsWebhookUrl = process.env.FAPSHI_DISBURSEMENT_WEBHOOK_URL;

    const environment = process.env.FAPSHI_ENVIRONMENT || 'production';

    // Check collections
    const collectionsConfigured = !!(
      collectionsApiUser && collectionsApiKey && collectionsWebhookSecret && collectionsWebhookUrl
    );

    // Check disbursements
    const disbursementsConfigured = !!(
      disbursementsApiUser && disbursementsApiKey && disbursementsWebhookSecret && disbursementsWebhookUrl
    );

    const fapshi = {
      environment,
      collections: {
        configured: collectionsConfigured,
        // apiUser: collectionsApiUser, // DO NOT expose
        // apiKey: collectionsApiKey,   // DO NOT expose
        webhookSecret: collectionsWebhookSecret ? 'masked' : undefined,
        webhookUrl: collectionsWebhookUrl || undefined,
      },
      disbursements: {
        configured: disbursementsConfigured,
        // apiUser: disbursementsApiUser, // DO NOT expose
        // apiKey: disbursementsApiKey,   // DO NOT expose
        webhookSecret: disbursementsWebhookSecret ? 'masked' : undefined,
        webhookUrl: disbursementsWebhookUrl || undefined,
      },
    };

    const status = (fapshi.collections.configured && fapshi.disbursements.configured) ? 'healthy' : 'degraded';

    return NextResponse.json({ fapshi, status }, { status: 200 });
  } catch (error) {
    logServerError({ title: 'fapshi_health_check', userMessage: (error as Error).message, rawError: (error as Error).message });
    return NextResponse.json(
      { status: 'unhealthy', error: 'Fapshi health check failed' },
      { status: 500 }
    );
  }
}