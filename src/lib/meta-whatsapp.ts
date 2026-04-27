/**
 * @fileOverview EataLyft — Meta WhatsApp Cloud API Client
 *
 * Outbound messaging layer that talks directly to Meta's Graph API.
 * Lives ALONGSIDE `src/lib/waha.ts` during the Jarvis migration. Once the
 * Meta path is proven in production, the WAHA helper will be retired.
 *
 * Endpoints used:
 *   POST https://graph.facebook.com/v19.0/{PHONE_NUMBER_ID}/messages
 *
 * Required env:
 *   - WHATSAPP_TOKEN     — long-lived system-user token
 *   - PHONE_NUMBER_ID    — Meta phone-number ID
 *
 * Re-exports the localised template builder from waha.ts so callers don't
 * need to know which transport is in play.
 */

import { buildTemplateMessage, type WahaTemplate, type WahaUser } from './waha';

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v19.0';
const GRAPH_URL = `https://graph.facebook.com/${GRAPH_VERSION}`;

const TOKEN = () => process.env.WHATSAPP_TOKEN || '';
const PHONE_ID = () => process.env.PHONE_NUMBER_ID || '';

export type MetaTemplate = WahaTemplate;
export type MetaUser = WahaUser;

export interface MetaSendResult {
  success: boolean;
  messageId?: string;
  provider: 'meta';
  error?: string;
}

/* ── Internals ───────────────────────────────────────────────────────────── */

function isConfigured(): boolean {
  return Boolean(TOKEN() && PHONE_ID());
}

async function metaRequest<T = unknown>(payload: Record<string, unknown>): Promise<T> {
  if (!isConfigured()) {
    throw new Error('Meta WhatsApp not configured: missing WHATSAPP_TOKEN or PHONE_NUMBER_ID');
  }
  const url = `${GRAPH_URL}/${encodeURIComponent(PHONE_ID())}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN()}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Meta API ${res.status}: ${txt.slice(0, 300)}`);
  }
  return res.json() as Promise<T>;
}

function extractMessageId(json: any): string | undefined {
  return json?.messages?.[0]?.id;
}

/* ── Public API ──────────────────────────────────────────────────────────── */

/**
 * Sends a plain-text WhatsApp message via Meta Cloud API.
 * Cameroon phone format expected: 237XXXXXXXXX (no leading +).
 */
export async function sendText(
  phone: string,
  message: string,
): Promise<MetaSendResult> {
  if (!phone || !message) {
    return { success: false, provider: 'meta', error: 'phone and message are required' };
  }
  try {
    const json = await metaRequest({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone,
      type: 'text',
      text: { preview_url: false, body: message },
    });
    return { success: true, provider: 'meta', messageId: extractMessageId(json) };
  } catch (err) {
    return {
      success: false,
      provider: 'meta',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Sends an audio reply via Meta Cloud API.
 * `audio` may be either a public URL (`{ link }`) or a Meta media id (`{ id }`).
 */
export async function sendAudio(
  phone: string,
  audio: { link: string } | { id: string },
): Promise<MetaSendResult> {
  if (!phone) {
    return { success: false, provider: 'meta', error: 'phone is required' };
  }
  try {
    const json = await metaRequest({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone,
      type: 'audio',
      audio,
    });
    return { success: true, provider: 'meta', messageId: extractMessageId(json) };
  } catch (err) {
    return {
      success: false,
      provider: 'meta',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Sends a Meta-approved template message (HSM). For free-form messages inside
 * the 24-hour customer-care window, use `sendText` instead.
 */
export async function sendMetaTemplate(
  phone: string,
  templateName: string,
  languageCode = 'fr',
  components: unknown[] = [],
): Promise<MetaSendResult> {
  try {
    const json = await metaRequest({
      messaging_product: 'whatsapp',
      to: phone,
      type: 'template',
      template: {
        name: templateName,
        language: { code: languageCode },
        components,
      },
    });
    return { success: true, provider: 'meta', messageId: extractMessageId(json) };
  } catch (err) {
    return {
      success: false,
      provider: 'meta',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Convenience: render a localised Eatalyft template via the shared builder
 * and ship it as a plain-text Meta message.
 */
export async function sendLocalisedNotification(
  user: MetaUser,
  template: MetaTemplate,
  params: Record<string, string | number>,
): Promise<MetaSendResult> {
  if (!user.phone) {
    return { success: false, provider: 'meta', error: 'user has no phone number' };
  }
  const body = buildTemplateMessage(template, params);
  return sendText(user.phone, body);
}

/** True when both WHATSAPP_TOKEN and PHONE_NUMBER_ID are present. */
export function isMetaConfigured(): boolean {
  return isConfigured();
}
