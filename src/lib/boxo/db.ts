/** MariaDB-backed Boxo webhook inbox. Unique event_id provides replay protection. */
import { dbQuery, dbExecute } from '@/lib/db/mysql';
import type { RowDataPacket } from 'mysql2/promise';

export type BoxoWebhookStatus = 'received' | 'processing' | 'processed' | 'failed' | 'dead';

function decodePayload(value: unknown) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
}

export async function getByEventId(eventId: string) {
  const rows = await dbQuery<(RowDataPacket & Record<string, unknown>)[]>(
    'SELECT id,event_id,event_type,payload,status,error_message,attempts,received_at,updated_at,processed_at FROM boxo_webhook_events WHERE event_id = ? LIMIT 1',
    [eventId],
  );
  if (!rows[0]) return null;
  return { ...rows[0], payload: decodePayload(rows[0].payload) };
}

export async function create(event: {
  event_id: string; event_type: string; payload: Record<string, unknown>; received_at: Date;
}) {
  await dbExecute(
    `INSERT INTO boxo_webhook_events (event_id,event_type,payload,status,received_at)
     VALUES (?,?,?,'received',?)`,
    [event.event_id,event.event_type,JSON.stringify(event.payload),event.received_at],
  );
  return getByEventId(event.event_id);
}

export async function updateStatus(eventId: string, status: BoxoWebhookStatus, errorMessage?: string): Promise<void> {
  const processed = status === 'processed' ? new Date() : null;
  const result = await dbExecute(
    `UPDATE boxo_webhook_events
       SET status = ?, error_message = ?, attempts = attempts + IF(? IN ('processing','failed'),1,0),
           processed_at = COALESCE(?,processed_at), updated_at = CURRENT_TIMESTAMP(3)
     WHERE event_id = ?`,
    [status,errorMessage ?? null,status,processed,eventId],
  );
  if (result.affectedRows === 0) {
    const existing = await getByEventId(eventId);
    if (!existing) throw new Error(`BOXO_EVENT_NOT_FOUND: ${eventId}`);
  }
}

export async function listFailed(limit = 50) {
  const safeLimit = Math.min(200,Math.max(1,Math.floor(limit)));
  const rows = await dbQuery<(RowDataPacket & Record<string, unknown>)[]>(
    `SELECT id,event_id,event_type,payload,status,error_message,attempts,received_at,updated_at,processed_at
       FROM boxo_webhook_events WHERE status = 'failed' ORDER BY updated_at ASC LIMIT ${safeLimit}`,
  );
  return rows.map(row => ({ ...row, payload: decodePayload(row.payload) }));
}

export async function markDead(eventId: string, reason: string) {
  await updateStatus(eventId,'dead',reason);
}

export const boxoWebhookEvents = { getByEventId, create, updateStatus, listFailed, markDead };
