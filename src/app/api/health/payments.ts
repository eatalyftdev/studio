/**
 * EataLyft PayCore — Health Endpoints
 * Returns status information about the payment system.
 * Per SPEC #24: Health endpoints for monitoring and diagnostics.
 */

import { getDb } from '@/ai/firebase';
import { logServerError } from '@/lib/error-logger';

export async function handler() {
  try {
    const db = getDb();

    // Check database connectivity
    const piCount = await db.collection('payment_intents').count();
    const payoutCount = await db.collection('payouts').count();
    const ledgerCount = await db.collection('wallet_ledger').count();

    // Check Fapshi provider configuration
    const collectionsEnv = process.env.FAPSHI_COLLECTION_APIUSER ? 'configured' : 'not_configured';
    const disbursementsEnv = process.env.FAPSHI_DISBURSEMENT_APIUSER ? 'configured' : 'not_configured';

    // Check webhook secrets
    const collectionsWebhookSecret = process.env.FAPSHI_COLLECTION_WEBHOOK_SECRET ? 'configured' : 'not_configured';
    const disbursementsWebhookSecret = process.env.FAPSHI_DISBURSEMENT_WEBHOOK_SECRET ? 'configured' : 'not_configured';

    // Check environment
    const environment = process.env.FAPSHI_ENVIRONMENT || 'production';

    const health = {
      status: 'healthy',
      database: {
        status: 'healthy',
        paymentIntents: piCount,
        payouts: payoutCount,
        walletLedger: ledgerCount,
      },
      fapshi: {
        collections: {
          apiUser: collectionsEnv,
          webhookSecret: collectionsWebhookSecret,
        },
        disbursements: {
          apiUser: disbursementsEnv,
          webhookSecret: disbursementsWebhookSecret,
        },
      },
      environment,
      timestamp: new Date().toISOString(),
    };

    // Determine if healthy
    const issues: string[] = [];

    if (collectionsEnv === 'not_configured') {
      issues.push('Fapshi Collections API user not configured');
    }
    if (disbursementsEnv === 'not_configured') {
      issues.push('Fapshi Disbursements API user not configured');
    }
    if (environment === 'production' && issues.length > 0) {
      health.status = 'degraded';
    }

    if (issues.length > 0) {
      health.issues = issues;
    }

    return NextResponse.json(health, { status: 200 });
  } catch (error) {
    logServerError('health_check', (error as Error).message);
    return NextResponse.json(
      { status: 'unhealthy', error: 'Health check failed' },
      { status: 500 }
    );
  }
}