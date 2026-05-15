/**
 * @fileOverview EataLyft — WhatsApp Send Service (Single Source of Truth)
 *
 * All outbound WhatsApp messages go through this module.
 * Uses Meta WhatsApp Business Cloud API v25.0.
 *
 * Env vars (new spec — backward-compat with existing WHATSAPP_TOKEN / PHONE_NUMBER_ID):
 *   WHATSAPP_SYSTEM_USER_TOKEN    (or WHATSAPP_TOKEN)
 *   WHATSAPP_PHONE_NUMBER_ID      (or PHONE_NUMBER_ID)
 *   WHATSAPP_API_VERSION          (default: v25.0)
 *   WHATSAPP_BASE_URL             (default: https://graph.facebook.com)
 *   WHATSAPP_ADMIN_NUMBER         — admin WhatsApp number for alerts
 *
 * Features:
 *   - sendTemplateMessage — HSM template with components
 *   - sendTextMessage     — free-text (24h window only)
 *   - sendMediaMessage    — image / document / video / audio
 *   - markAsRead          — mark inbound wamid as read
 *   - All sends logged to Firestore `whatsapp_messages` collection
 *   - Retry up to 3x with exponential backoff on network errors
 *   - Dead letter queue in Firestore `wa_dead_letter` on final failure
 */

import { v4 as uuid } from 'uuid';
import type {
  SendTemplateParams, SendTextParams, SendMediaParams,
  WaSendResult, WaMessageType, WaRelatedService,
} from './types';

// ── Config helpers ─────────────────────────────────────────────────────────────

const token = () =>
  process.env.WHATSAPP_SYSTEM_USER_TOKEN || process.env.WHATSAPP_TOKEN || '';

const phoneNumberId = () =>
  process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.PHONE_NUMBER_ID || '';

const apiVersion = () =>
  process.env.WHATSAPP_API_VERSION || 'v25.0';

const baseUrl = () =>
  process.env.WHATSAPP_BASE_URL || 'https://graph.facebook.com';

const messagesUrl = () =>
  `${baseUrl()}/${apiVersion()}/${encodeURIComponent(phoneNumberId())}/messages`;

export function isWhatsAppConfigured(): boolean {
  return Boolean(token() && phoneNumberId());
}

// ── Retry with exponential backoff ─────────────────────────────────────────────

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  maxAttempts = 3,
): Promise<Response> {
  let lastError: Error = new Error('unknown');
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(12_000) });
      // Do not retry 4xx errors
      if (res.status >= 400 && res.status < 500) return res;
      if (res.ok) return res;
      throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      if (attempt < maxAttempts - 1) {
        await new Promise(r => setTimeout(r, 500 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

// ── Firestore logging helpers ──────────────────────────────────────────────────

async function logToFirestore(data: {
  id: string;
  wamid: string | null;
  direction: 'inbound' | 'outbound';
  fromNumber: string;
  toNumber: string;
  messageType: WaMessageType;
  templateName?: string | null;
  bodyText?: string | null;
  status: 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  errorCode?: string | null;
  errorMessage?: string | null;
  relatedService?: WaRelatedService | null;
  relatedId?: string | null;
  userId?: string | null;
  sentByAdmin?: boolean;
  metadata?: unknown;
}): Promise<void> {
  try {
    const { getAdminFirestore, isAdminConfigured } = await import('@/lib/firebase-admin');
    if (!isAdminConfigured()) return;
    const { Timestamp } = await import('firebase-admin/firestore');
    const db = getAdminFirestore();
    if (!db) return;
    const now = Timestamp.now();
    await db.collection('whatsapp_messages').doc(data.id).set({
      id:             data.id,
      wamid:          data.wamid ?? null,
      direction:      data.direction,
      fromNumber:     data.fromNumber,
      toNumber:       data.toNumber,
      messageType:    data.messageType,
      templateName:   data.templateName ?? null,
      bodyText:       data.bodyText ?? null,
      status:         data.status,
      errorCode:      data.errorCode ?? null,
      errorMessage:   data.errorMessage ?? null,
      relatedService: data.relatedService ?? null,
      relatedId:      data.relatedId ?? null,
      userId:         data.userId ?? null,
      sentByAdmin:    data.sentByAdmin ?? false,
      metadata:       data.metadata ?? null,
      createdAt:      now,
      updatedAt:      now,
    });
  } catch (e) {
    console.error('[WA] Firestore log failed:', e);
  }
}

async function writeDeadLetter(payload: unknown, error: string): Promise<void> {
  try {
    const { getAdminFirestore, isAdminConfigured } = await import('@/lib/firebase-admin');
    if (!isAdminConfigured()) return;
    const { Timestamp } = await import('firebase-admin/firestore');
    const db = getAdminFirestore();
    if (!db) return;
    await db.collection('wa_dead_letter').add({ payload, error, createdAt: Timestamp.now() });
  } catch {}
}

async function updateMessageStatus(
  wamid: string,
  status: 'sent' | 'delivered' | 'read' | 'failed',
  error?: { code?: string; message?: string },
): Promise<void> {
  try {
    const { getAdminFirestore, isAdminConfigured } = await import('@/lib/firebase-admin');
    if (!isAdminConfigured()) return;
    const { Timestamp, FieldValue } = await import('firebase-admin/firestore');
    const db = getAdminFirestore();
    if (!db) return;
    const snap = await db.collection('whatsapp_messages')
      .where('wamid', '==', wamid)
      .limit(1)
      .get();
    if (!snap.empty) {
      await snap.docs[0].ref.update({
        status,
        errorCode: error?.code ?? null,
        errorMessage: error?.message ?? null,
        updatedAt: Timestamp.now(),
      });
    }
  } catch {}
}

export { updateMessageStatus };

// ── Core Meta API call ─────────────────────────────────────────────────────────

async function callMetaApi(body: Record<string, unknown>): Promise<{ wamid: string | null; error: string | null }> {
  if (!isWhatsAppConfigured()) {
    return { wamid: null, error: 'WhatsApp not configured: missing WHATSAPP_SYSTEM_USER_TOKEN or WHATSAPP_PHONE_NUMBER_ID' };
  }
  try {
    const res = await fetchWithRetry(messagesUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token()}`,
      },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const errMsg = json?.error?.message || `Meta API ${res.status}`;
      return { wamid: null, error: errMsg };
    }
    const wamid = json?.messages?.[0]?.id ?? null;
    return { wamid, error: null };
  } catch (e) {
    return { wamid: null, error: e instanceof Error ? e.message : String(e) };
  }
}

// ── Public API ─────────────────────────────────────────────────────────────────

/**
 * Send a Meta-approved HSM template message.
 */
export async function sendTemplateMessage(params: SendTemplateParams): Promise<WaSendResult> {
  const id = uuid();
  const {
    to, templateName, languageCode = 'en', components = [],
    relatedService, relatedId, userId, sentByAdmin,
  } = params;

  await logToFirestore({
    id, wamid: null, direction: 'outbound',
    fromNumber: phoneNumberId(), toNumber: to,
    messageType: 'template', templateName,
    status: 'queued', relatedService, relatedId, userId, sentByAdmin,
    metadata: { templateName, components },
  });

  const { wamid, error } = await callMetaApi({
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: { name: templateName, language: { code: languageCode }, components },
  });

  const status = wamid ? 'sent' : 'failed';
  await logToFirestore({
    id, wamid, direction: 'outbound',
    fromNumber: phoneNumberId(), toNumber: to,
    messageType: 'template', templateName,
    status, errorMessage: error, relatedService, relatedId, userId, sentByAdmin,
    metadata: { templateName, components },
  });

  if (!wamid && error) {
    await writeDeadLetter({ type: 'template', params }, error);
    // Emit socket alert for failed messages
    emitAdminAlert('wa:send:failed', { to, templateName, error });
  }

  return { success: Boolean(wamid), wamid, error };
}

/**
 * Send a free-text message (only usable within 24-hour customer-care window).
 */
export async function sendTextMessage(params: SendTextParams): Promise<WaSendResult> {
  const id = uuid();
  const { to, body, relatedService, relatedId, userId, sentByAdmin } = params;

  const { wamid, error } = await callMetaApi({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type: 'text',
    text: { preview_url: false, body },
  });

  const status = wamid ? 'sent' : 'failed';
  await logToFirestore({
    id, wamid, direction: 'outbound',
    fromNumber: phoneNumberId(), toNumber: to,
    messageType: 'text', bodyText: body,
    status, errorMessage: error, relatedService, relatedId, userId, sentByAdmin,
  });

  if (!wamid && error) {
    await writeDeadLetter({ type: 'text', params }, error);
    emitAdminAlert('wa:send:failed', { to, body: body.slice(0, 100), error });
  }

  return { success: Boolean(wamid), wamid, error };
}

/**
 * Send a media message (image, document, video, audio).
 */
export async function sendMediaMessage(params: SendMediaParams): Promise<WaSendResult> {
  const id = uuid();
  const { to, type, mediaUrl, caption, filename, relatedService, relatedId, userId } = params;

  const mediaObj: Record<string, unknown> = { link: mediaUrl };
  if (caption) mediaObj.caption = caption;
  if (filename && type === 'document') mediaObj.filename = filename;

  const { wamid, error } = await callMetaApi({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    type,
    [type]: mediaObj,
  });

  const status = wamid ? 'sent' : 'failed';
  await logToFirestore({
    id, wamid, direction: 'outbound',
    fromNumber: phoneNumberId(), toNumber: to,
    messageType: type as WaMessageType,
    bodyText: caption,
    status, errorMessage: error, relatedService, relatedId, userId,
    metadata: { mediaUrl },
  });

  if (!wamid && error) {
    await writeDeadLetter({ type: 'media', params }, error);
  }

  return { success: Boolean(wamid), wamid, error };
}

/**
 * Mark an inbound message as read (sends read receipt to sender).
 */
export async function markAsRead(wamid: string): Promise<void> {
  if (!isWhatsAppConfigured() || !wamid) return;
  try {
    await fetch(messagesUrl(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token()}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: wamid,
      }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch {}
}

// ── Socket emitter (fire-and-forget) ──────────────────────────────────────────

function emitAdminAlert(event: string, data: unknown): void {
  const secret = process.env.WEBSOCKET_SECRET || '';
  const wsUrl = process.env.WS_INTERNAL_URL || process.env.WEBSOCKET_URL || 'http://localhost:3001';
  fetch(`${wsUrl}/internal/emit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-ws-secret': secret },
    body: JSON.stringify({ room: 'admin', event, data }),
    signal: AbortSignal.timeout(3_000),
  }).catch(() => {});
}
