import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validateEmailConfig,
  type EmailProvider,
  type SendEmailInput,
  type SendEmailResult,
} from '../src/lib/email/provider';
import { EmailService } from '../src/lib/email/service';
import { clearMemoryDeliveryStore } from '../src/lib/email/delivery-store';
import { renderEmailTemplate } from '../src/lib/email/templates/renderer';
import type { EmailEvent } from '../src/lib/email/templates/types';
import {
  sendPaymentSuccessNotification,
  sendPaymentFailureNotification,
  sendPayoutSuccessNotification,
  sendPayoutFailureNotification,
} from '../src/lib/payments/notifications';

// ── Mock Email Provider ──────────────────────────────────────────────────────

class MockEmailProvider implements EmailProvider {
  readonly name: string;
  public calls: SendEmailInput[] = [];
  public shouldFail = false;
  public failCount = 0;
  public maxFailsBeforeSuccess = 0;

  constructor(name = 'mock') {
    this.name = name;
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    this.calls.push(input);

    if (this.shouldFail) {
      throw new Error(`[${this.name}] Simulated network outage`);
    }

    if (this.failCount < this.maxFailsBeforeSuccess) {
      this.failCount++;
      throw new Error(`[${this.name}] Transient failure attempt ${this.failCount}`);
    }

    return {
      provider: this.name,
      messageId: `msg_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      accepted: true,
    };
  }
}

// ── 1. Provider Configuration Validation Tests ───────────────────────────────

test('validateEmailConfig: Resend configured without Mailgun credentials passes', () => {
  const env = {
    EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: 're_test_1234567890',
    EMAIL_FROM: 'EataLyft <noreply@eatalyft.cm>',
    EMAIL_REPLY_TO: 'support@eatalyft.cm',
  };
  const config = validateEmailConfig(env);
  assert.equal(config.provider, 'resend');
  assert.equal(config.resendApiKey, 're_test_1234567890');
  assert.equal(config.from, 'EataLyft <noreply@eatalyft.cm>');
  assert.equal(config.mailgunApiKey, undefined);
});

test('validateEmailConfig: Missing RESEND_API_KEY when EMAIL_PROVIDER=resend throws', () => {
  const env = {
    EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: '',
  };
  assert.throws(
    () => validateEmailConfig(env),
    /RESEND_API_KEY is required/
  );
});

test('validateEmailConfig: Mailgun configured without Resend credentials passes', () => {
  const env = {
    EMAIL_PROVIDER: 'mailgun',
    MAILGUN_API_KEY: 'key-test12345',
    MAILGUN_DOMAIN: 'mg.eatalyft.cm',
    MAILGUN_BASE_URL: 'https://api.eu.mailgun.net',
  };
  const config = validateEmailConfig(env);
  assert.equal(config.provider, 'mailgun');
  assert.equal(config.mailgunApiKey, 'key-test12345');
  assert.equal(config.mailgunDomain, 'mg.eatalyft.cm');
  assert.equal(config.mailgunBaseUrl, 'https://api.eu.mailgun.net');
  assert.equal(config.resendApiKey, undefined);
});

test('validateEmailConfig: Missing MAILGUN credentials when EMAIL_PROVIDER=mailgun throws', () => {
  assert.throws(
    () => validateEmailConfig({ EMAIL_PROVIDER: 'mailgun', MAILGUN_API_KEY: '' }),
    /MAILGUN_API_KEY is required/
  );
  assert.throws(
    () => validateEmailConfig({ EMAIL_PROVIDER: 'mailgun', MAILGUN_API_KEY: 'key-123', MAILGUN_DOMAIN: '' }),
    /MAILGUN_DOMAIN is required/
  );
});

test('validateEmailConfig: Unknown EMAIL_PROVIDER throws configuration error', () => {
  assert.throws(
    () => validateEmailConfig({ EMAIL_PROVIDER: 'sendgrid' }),
    /Invalid EMAIL_PROVIDER "sendgrid"/
  );
});

// ── 2. Idempotency & Deduplication Tests ─────────────────────────────────────

test('EmailService: Idempotency suppresses duplicate email sends', async () => {
  clearMemoryDeliveryStore();
  const mockProvider = new MockEmailProvider('resend');
  const service = new EmailService(mockProvider);

  const idempotencyKey = `deposit-success:tx_${Date.now()}`;

  // First send
  const res1 = await service.send({
    template: 'DEPOSIT_SUCCESSFUL',
    to: 'customer@example.com',
    variables: {
      recipientName: 'Wilton',
      amount: 15000,
      currency: 'XAF',
      fee: 225,
      totalPaid: 15225,
      reference: 'DEP-2026-9901',
    },
    idempotencyKey,
  });

  assert.equal(res1.success, true);
  assert.equal(res1.deduped, undefined);
  assert.equal(mockProvider.calls.length, 1);

  // Duplicate send with exact same idempotencyKey
  const res2 = await service.send({
    template: 'DEPOSIT_SUCCESSFUL',
    to: 'customer@example.com',
    variables: {
      recipientName: 'Wilton',
      amount: 15000,
      currency: 'XAF',
      fee: 225,
      totalPaid: 15225,
      reference: 'DEP-2026-9901',
    },
    idempotencyKey,
  });

  assert.equal(res2.success, true);
  assert.equal(res2.deduped, true);
  // Provider was NOT called a second time
  assert.equal(mockProvider.calls.length, 1);
});

// ── 3. Retry Behavior Tests ─────────────────────────────────────────────────

test('EmailService: Retries transient errors and succeeds when recovery occurs', async () => {
  clearMemoryDeliveryStore();
  const mockProvider = new MockEmailProvider('mailgun');
  mockProvider.maxFailsBeforeSuccess = 2; // Fails twice, succeeds on 3rd attempt
  const service = new EmailService(mockProvider);

  const idempotencyKey = `payout-success:po_${Date.now()}`;
  const res = await service.send({
    template: 'PAYOUT_SUCCESSFUL',
    to: 'vendor@example.com',
    variables: {
      recipientName: 'Restaurant Le Chapeau',
      amount: 50000,
      currency: 'XAF',
      fee: 0,
      destination: '****5678',
      reference: 'PO-2026-0044',
    },
    idempotencyKey,
  });

  assert.equal(res.success, true);
  assert.equal(res.attempts, 3);
  assert.equal(mockProvider.calls.length, 3);
});

// ── 4. Financial Safety & Failure Isolation Tests ────────────────────────────

test('EmailService: Downstream email failure NEVER throws uncaught exception', async () => {
  clearMemoryDeliveryStore();
  const mockProvider = new MockEmailProvider('resend');
  mockProvider.shouldFail = true; // Complete provider failure
  const service = new EmailService(mockProvider);

  const res = await service.send({
    template: 'PAYMENT_FAILED',
    to: 'customer@example.com',
    variables: {
      recipientName: 'Wilton',
      amount: 5000,
      reference: 'REF-ERR-01',
      failureReason: 'Solde insuffisant',
    },
    idempotencyKey: `fail-isolation:${Date.now()}`,
  });

  assert.equal(res.success, false);
  assert.match(res.error || '', /Simulated network outage/);
});

test('PayCore notifications: Payment notifications never throw when email fails', async () => {
  clearMemoryDeliveryStore();

  // Call the legacy wrappers with mock data
  await assert.doesNotReject(async () => {
    await sendPaymentSuccessNotification('test-user-id', 25000, 'XAF', 'PAY-SUCCESS-99', {
      service: 'bus_booking',
      eatalyft_fee: 375,
      gross_amount: 25375,
    });
  });

  await assert.doesNotReject(async () => {
    await sendPaymentFailureNotification('test-user-id', 'PAY-FAILED-99', {
      service: 'bus_booking',
      failureReason: 'User declined OTP',
    });
  });

  await assert.doesNotReject(async () => {
    await sendPayoutSuccessNotification('vendor-id-123', 75000, 'XAF', 'PAYOUT-SUCCESS-99', {
      destination: '****1234',
    });
  });

  await assert.doesNotReject(async () => {
    await sendPayoutFailureNotification('vendor-id-123', 'PAYOUT-FAILED-99', {
      destination: '****1234',
      failureReason: 'Invalid operator account',
    });
  });
});

// ── 5. Email Event Catalog & Template Rendering Tests ───────────────────────

test('Templates: All 20 required catalog events render valid HTML and Plain-Text', () => {
  const events: EmailEvent[] = [
    // PayCore Payments
    'PAYMENT_CREATED',
    'PAYMENT_PENDING',
    'PAYMENT_SUCCESSFUL',
    'PAYMENT_FAILED',
    // Deposits
    'DEPOSIT_SUCCESSFUL',
    'DEPOSIT_FAILED',
    // Withdrawals
    'PAYOUT_CREATED',
    'PAYOUT_PENDING',
    'PAYOUT_SUCCESSFUL',
    'PAYOUT_FAILED',
    // Refunds
    'REFUND_CREATED',
    'REFUND_SUCCESSFUL',
    'REFUND_FAILED',
    // KYC
    'KYC_STARTED',
    'KYC_IN_REVIEW',
    'KYC_VERIFIED',
    'KYC_REJECTED',
    'KYC_FAILED',
    'KYC_EXPIRED',
    // Boxo
    'BOXO_ORDER_CREATED',
    'BOXO_PAYMENT_SUCCESSFUL',
    'BOXO_PAYMENT_FAILED',
    'BOXO_FULFILLMENT_SUCCESSFUL',
    'BOXO_FULFILLMENT_FAILED',
  ];

  for (const ev of events) {
    const rendered = renderEmailTemplate(ev, {
      recipientName: 'Test Customer',
      amount: 10000,
      currency: 'XAF',
      reference: 'EATALYFT-TEST-REF',
      orderId: 'BOXO-ORD-123',
      destination: '****1234',
      tier: 2,
      miniAppName: 'eSIM Global',
      fee: 150,
      totalPaid: 10150,
      updatedBalance: 25000,
    } as any);

    assert.ok(rendered.subject && rendered.subject.length > 0, `Event ${ev} missing subject`);
    assert.ok(rendered.html.includes('EATALYFT'), `Event ${ev} HTML missing brand header`);
    assert.ok(rendered.text.includes('EataLyft'), `Event ${ev} Text missing brand name`);
    // Ensure no secrets leaked
    assert.ok(!rendered.html.includes('FAPSHI_'), `Event ${ev} leaked Fapshi credentials`);
    assert.ok(!rendered.html.includes('RESEND_'), `Event ${ev} leaked Resend credentials`);
    assert.ok(!rendered.html.includes('MAILGUN_'), `Event ${ev} leaked Mailgun credentials`);
  }
});
