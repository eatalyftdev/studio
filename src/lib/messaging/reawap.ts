/**
 * Reawap (reawap.com) WhatsApp Gateway Adapter
 * Supports OTP codes, transactional notifications, bus/event tickets (text + media),
 * campaign broadcasts, and inbound webhook reply parsing.
 */

export interface ReawapSendResult {
  ok: boolean;
  messageId: string | null;
  error?: string;
}

const reawapBaseUrl = () =>
  (process.env.REAWAP_API_URL || 'https://api.reawap.com/v1').replace(/\/+$/, '');

const reawapApiKey = () =>
  process.env.REAWAP_API_KEY || process.env.REAWAP_TOKEN || '';

const reawapInstanceId = () =>
  process.env.REAWAP_INSTANCE_ID || process.env.REAWAP_DEVICE_ID || '';

export function isReawapConfigured(): boolean {
  return Boolean(reawapApiKey());
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('6')) return `237${digits}`;
  return digits;
}

export async function sendReawapMessage(params: {
  to: string;
  text: string;
  mediaUrl?: string;
  filename?: string;
  templateName?: string;
  variables?: Record<string, string>;
}): Promise<ReawapSendResult> {
  if (!isReawapConfigured()) {
    return { ok: false, messageId: null, error: 'Reawap not configured (missing REAWAP_API_KEY).' };
  }

  const phone = normalizePhone(params.to);
  const endpoint = params.mediaUrl
    ? `${reawapBaseUrl()}/messages/media`
    : `${reawapBaseUrl()}/messages/text`;

  const payload: Record<string, unknown> = {
    to: phone,
    phone,
    number: phone,
    message: params.text,
    text: params.text,
    ...(reawapInstanceId() ? { instance_id: reawapInstanceId(), device_id: reawapInstanceId() } : {}),
    ...(params.mediaUrl ? { media_url: params.mediaUrl, url: params.mediaUrl, caption: params.text } : {}),
    ...(params.filename ? { filename: params.filename } : {}),
    ...(params.templateName ? { template: params.templateName, variables: params.variables ?? {} } : {}),
  };

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${reawapApiKey()}`,
        'X-API-Key': reawapApiKey(),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12_000),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.success === false || json?.status === 'error') {
      const errMsg = json?.message || json?.error || `Reawap HTTP ${res.status}`;
      return { ok: false, messageId: null, error: String(errMsg) };
    }

    const messageId =
      json?.message_id || json?.messageId || json?.data?.id || json?.id || `rw_${Date.now()}`;
    return { ok: true, messageId: String(messageId) };
  } catch (err) {
    return {
      ok: false,
      messageId: null,
      error: err instanceof Error ? err.message : 'Reawap network error',
    };
  }
}