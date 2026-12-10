/**
 * SMSPro Cameroon (smspro.cm) SMS Gateway Adapter
 * Supports OTP verification codes, transactional alerts, ticket confirmations,
 * and bulk campaign SMS with automatic E.164 normalization (+237).
 */

export interface SmsProSendResult {
  ok: boolean;
  messageId: string | null;
  error?: string;
}

const smsproBaseUrl = () =>
  (process.env.SMSPRO_API_URL || 'https://api.smspro.cm/v1').replace(/\/+$/, '');

const smsproApiKey = () =>
  process.env.SMSPRO_API_KEY || process.env.SMSPRO_TOKEN || '';

const smsproSenderId = () =>
  process.env.SMSPRO_SENDER_ID || 'EATALYFT';

export function isSmsProConfigured(): boolean {
  return Boolean(smsproApiKey());
}

function normalizeCameroonPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('6')) return `237${digits}`;
  return digits;
}

export async function sendSmsPro(params: {
  to: string;
  message: string;
  senderId?: string;
  campaignId?: string;
}): Promise<SmsProSendResult> {
  if (!isSmsProConfigured()) {
    return { ok: false, messageId: null, error: 'SMSPro not configured (missing SMSPRO_API_KEY).' };
  }

  const recipient = normalizeCameroonPhone(params.to);
  const sender = (params.senderId || smsproSenderId()).slice(0, 11);

  const payload = {
    to: recipient,
    recipient,
    msisdn: recipient,
    from: sender,
    sender_id: sender,
    sender,
    message: params.message,
    text: params.message,
    ...(params.campaignId ? { campaign_id: params.campaignId } : {}),
  };

  try {
    const res = await fetch(`${smsproBaseUrl()}/sms/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${smsproApiKey()}`,
        'X-API-Key': smsproApiKey(),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.success === false || json?.status === 'error') {
      const errMsg = json?.message || json?.error || `SMSPro HTTP ${res.status}`;
      return { ok: false, messageId: null, error: String(errMsg) };
    }

    const messageId =
      json?.message_id || json?.messageId || json?.data?.id || json?.id || `sms_${Date.now()}`;
    return { ok: true, messageId: String(messageId) };
  } catch (err) {
    return {
      ok: false,
      messageId: null,
      error: err instanceof Error ? err.message : 'SMSPro network error',
    };
  }
}