/**
 * @fileOverview EataLyft WhatsApp CRM — Firestore service layer
 *
 * Data model (subcollection layout — no composite indexes required):
 *   wa_conversations/{wa_id}                    — conversation doc
 *   wa_conversations/{wa_id}/messages/{msg_id}  — message docs
 *
 * Socket events emitted via the WebSocket Engine internal endpoint:
 *   wa:message:new    — new incoming or outgoing message
 *   wa:message:status — message delivery status update
 */

import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

/* ── Types ──────────────────────────────────────────────────────────────────── */

export type MessageDirection = 'incoming' | 'outgoing';
export type MessageType = 'text' | 'image' | 'audio' | 'video' | 'document' | 'interactive' | 'unknown';
export type MessageStatus = 'pending' | 'sent' | 'delivered' | 'read' | 'failed';
export type ConversationStatus = 'open' | 'pending' | 'resolved';

export interface WaMessage {
  id: string;
  wa_id: string;
  wam_id: string | null;
  direction: MessageDirection;
  type: MessageType;
  text: string | null;
  media_id: string | null;
  status: MessageStatus;
  timestamp: string;
  createdAt: string;
}

export interface WaConversation {
  id: string;
  wa_id: string;
  display_name: string | null;
  last_message: string;
  last_message_at: string;
  unread_count: number;
  assigned_agent: string | null;
  tags: string[];
  status: ConversationStatus;
}

/* ── Internal Socket Emitter ────────────────────────────────────────────────── */

function emitSocket(event: string, data: unknown): void {
  const secret = process.env.WEBSOCKET_SECRET || '';
  const wsUrl = process.env.WEBSOCKET_INTERNAL_URL || 'http://localhost:3001';
  fetch(`${wsUrl}/internal/emit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-ws-secret': secret },
    body: JSON.stringify({ room: 'admin', event, data }),
    signal: AbortSignal.timeout(3000),
  }).catch(() => {});
}

/* ── Helpers ────────────────────────────────────────────────────────────────── */

const COL = 'wa_conversations';

function toIso(ts: any): string {
  if (!ts) return new Date().toISOString();
  if (typeof ts.toDate === 'function') return ts.toDate().toISOString();
  return String(ts);
}

/* ── Save Incoming Message ──────────────────────────────────────────────────── */

export async function saveIncomingMessage({
  wa_id,
  wam_id,
  type,
  text,
  media_id,
  timestamp,
  contact_name,
}: {
  wa_id: string;
  wam_id: string;
  type: MessageType;
  text?: string | null;
  media_id?: string | null;
  timestamp?: string | null;
  contact_name?: string | null;
}): Promise<WaMessage | null> {
  const db = getDb();
  if (!db) return null;

  const { Timestamp } = await import('firebase-admin/firestore');
  const now = Timestamp.now();

  const msgTs = timestamp
    ? new Date(parseInt(timestamp, 10) * 1000).toISOString()
    : now.toDate().toISOString();

  const msgData = {
    wa_id,
    wam_id,
    direction: 'incoming' as MessageDirection,
    type,
    text: text ?? null,
    media_id: media_id ?? null,
    status: 'delivered' as MessageStatus,
    timestamp: msgTs,
    createdAt: now,
  };

  const convRef = db.collection(COL).doc(wa_id);
  const msgRef = convRef.collection('messages').doc(wam_id);
  await msgRef.set(msgData, { merge: true });

  const convUpdate: Record<string, unknown> = {
    wa_id,
    last_message: text ?? `[${type}]`,
    last_message_at: now,
    unread_count: FieldValue.increment(1),
    status: 'open',
  };
  if (contact_name) convUpdate.display_name = contact_name;

  await convRef.set(convUpdate, { merge: true });

  const msg: WaMessage = {
    id: wam_id,
    wa_id,
    wam_id,
    direction: 'incoming',
    type,
    text: text ?? null,
    media_id: media_id ?? null,
    status: 'delivered',
    timestamp: msgTs,
    createdAt: now.toDate().toISOString(),
  };

  emitSocket('wa:message:new', { conversation_id: wa_id, message: msg });
  return msg;
}

/* ── Save Outgoing Message ──────────────────────────────────────────────────── */

export async function saveOutgoingMessage({
  wa_id,
  wam_id,
  type = 'text',
  text,
  status = 'sent',
}: {
  wa_id: string;
  wam_id?: string | null;
  type?: MessageType;
  text?: string | null;
  status?: MessageStatus;
}): Promise<WaMessage | null> {
  const db = getDb();
  if (!db) return null;

  const { Timestamp } = await import('firebase-admin/firestore');
  const now = Timestamp.now();

  const docId = wam_id || `out_${Date.now()}`;
  const msgData = {
    wa_id,
    wam_id: wam_id ?? null,
    direction: 'outgoing' as MessageDirection,
    type,
    text: text ?? null,
    media_id: null,
    status,
    timestamp: now.toDate().toISOString(),
    createdAt: now,
  };

  const convRef = db.collection(COL).doc(wa_id);
  await convRef.collection('messages').doc(docId).set(msgData);

  await convRef.set({
    wa_id,
    last_message: text ?? `[${type}]`,
    last_message_at: now,
  }, { merge: true });

  const msg: WaMessage = {
    id: docId,
    wa_id,
    wam_id: wam_id ?? null,
    direction: 'outgoing',
    type,
    text: text ?? null,
    media_id: null,
    status,
    timestamp: now.toDate().toISOString(),
    createdAt: now.toDate().toISOString(),
  };

  emitSocket('wa:message:new', { conversation_id: wa_id, message: msg });
  return msg;
}

/* ── Update Message Status ──────────────────────────────────────────────────── */

export async function updateMessageStatus({
  wam_id,
  wa_id,
  status,
}: {
  wam_id: string;
  wa_id?: string;
  status: MessageStatus;
}): Promise<void> {
  const db = getDb();
  if (!db) return;

  if (wa_id) {
    const ref = db.collection(COL).doc(wa_id).collection('messages').doc(wam_id);
    await ref.update({ status }).catch(() => {});
  }

  emitSocket('wa:message:status', { wam_id, status });
}

/* ── Get Conversations ──────────────────────────────────────────────────────── */

export async function getConversations(
  page = 1,
  limit = 30,
  statusFilter?: ConversationStatus,
): Promise<{ conversations: WaConversation[]; page: number; hasMore: boolean }> {
  const db = getDb();
  if (!db) return { conversations: [], page, hasMore: false };

  let q = db.collection(COL).orderBy('last_message_at', 'desc') as FirebaseFirestore.Query;
  if (statusFilter) q = q.where('status', '==', statusFilter);

  const offset = (page - 1) * limit;
  const snap = await q.offset(offset).limit(limit + 1).get();
  const hasMore = snap.docs.length > limit;
  const docs = hasMore ? snap.docs.slice(0, limit) : snap.docs;

  const conversations: WaConversation[] = docs.map(d => {
    const data = d.data();
    return {
      id: d.id,
      wa_id: data.wa_id ?? d.id,
      display_name: data.display_name ?? null,
      last_message: data.last_message ?? '',
      last_message_at: toIso(data.last_message_at),
      unread_count: data.unread_count ?? 0,
      assigned_agent: data.assigned_agent ?? null,
      tags: data.tags ?? [],
      status: data.status ?? 'open',
    };
  });

  return { conversations, page, hasMore };
}

/* ── Get Thread ─────────────────────────────────────────────────────────────── */

export async function getThread(
  wa_id: string,
  limit = 50,
): Promise<{ messages: WaMessage[] }> {
  const db = getDb();
  if (!db) return { messages: [] };

  const snap = await db
    .collection(COL)
    .doc(wa_id)
    .collection('messages')
    .orderBy('createdAt', 'asc')
    .limit(limit)
    .get();

  const messages: WaMessage[] = snap.docs.map(d => {
    const data = d.data();
    return {
      id: d.id,
      wa_id: data.wa_id ?? wa_id,
      wam_id: data.wam_id ?? null,
      direction: data.direction,
      type: data.type,
      text: data.text ?? null,
      media_id: data.media_id ?? null,
      status: data.status,
      timestamp: toIso(data.timestamp),
      createdAt: toIso(data.createdAt),
    };
  });

  return { messages };
}

/* ── Mark Read ──────────────────────────────────────────────────────────────── */

export async function markConversationRead(wa_id: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  await db.collection(COL).doc(wa_id).update({ unread_count: 0 }).catch(() => {});
}

/* ── Update Conversation Status ─────────────────────────────────────────────── */

export async function updateConversationStatus(
  wa_id: string,
  status: ConversationStatus,
): Promise<void> {
  const db = getDb();
  if (!db) return;
  await db.collection(COL).doc(wa_id).update({ status });
}

/* ── Assign Agent ────────────────────────────────────────────────────────────── */

export async function assignConversation(
  wa_id: string,
  agent_uid: string | null,
): Promise<void> {
  const db = getDb();
  if (!db) return;
  await db.collection(COL).doc(wa_id).update({ assigned_agent: agent_uid });
}
