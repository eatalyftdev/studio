import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { dbExecute } from '@/lib/db/mysql';
import {
  normalizeMavianceStatus,
  verifyMavianceWebhookSignature,
} from '@/lib/maviance/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function safeDeliveryId(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Maviance callback inbox only. A valid callback is durably deduplicated in
 * MariaDB, but it never marks a payment paid or fulfils an order. The complete
 * quote/collect/verify/ledger lifecycle must be enabled separately.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const rawBody = await request.text();
  const signature = request.headers.get('x-signature');
  if (!verifyMavianceWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'INVALID_MAVIANCE_SIGNATURE' }, { status: 401 });
  }

  const ptn = request.headers.get('x-ptn')?.trim() ?? '';
  const deliveryId = request.headers.get('x-delivery')?.trim() ?? '';
  if (!ptn || ptn.length > 180 || !deliveryId || deliveryId.length > 80) {
    return NextResponse.json({ error: 'INVALID_MAVIANCE_CALLBACK_HEADERS' }, { status: 400 });
  }

  let payload: {
    timestamp?: string;
    trid?: string;
    errorCode?: string;
    status?: string;
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'INVALID_MAVIANCE_CALLBACK_BODY' }, { status: 400 });
  }

  const trid = String(payload.trid ?? '').trim();
  const status = String(payload.status ?? '').toUpperCase();
  const timestamp = payload.timestamp == null ? null : String(payload.timestamp).slice(0, 80);
  const errorCode = payload.errorCode == null ? null : String(payload.errorCode).slice(0, 100);
  if (!trid || trid.length > 180 ||
      !['SUCCESS', 'ERRORED', 'REVERSED', 'PENDING'].includes(status)) {
    return NextResponse.json({ error: 'INVALID_MAVIANCE_CALLBACK_DATA' }, { status: 400 });
  }

  try {
    const result = await dbExecute(
      `INSERT IGNORE INTO maviance_webhook_events
       (id,delivery_id,ptn,trid,provider_timestamp,error_code,provider_status,
        normalized_status,processing_status,payload_json,raw_body,received_at)
       VALUES (?,?,?,?,?,?,?,?,'unmatched',?,?,UTC_TIMESTAMP(3))`,
      [
        safeDeliveryId(deliveryId),deliveryId,ptn,trid,timestamp,errorCode,status,
        normalizeMavianceStatus(status),
        JSON.stringify({ timestamp, trid, errorCode, status }),
        rawBody,
      ],
    );
    return NextResponse.json({
      success: true,
      duplicate: result.affectedRows === 0,
      processingStatus: 'unmatched',
    }, { status: 200 });
  } catch {
    // Provider retries non-2xx responses. Never acknowledge before durable write.
    return NextResponse.json({ error: 'MAVIANCE_CALLBACK_PERSIST_FAILED' }, { status: 503 });
  }
}
