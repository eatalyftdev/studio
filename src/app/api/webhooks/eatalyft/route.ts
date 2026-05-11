/**
 * @fileOverview EataLyft → Jarvis Event Pipeline
 *
 * Call this endpoint internally whenever a platform event fires
 * (order placed, ride assigned, wallet credited, etc.) — Jarvis will
 * send the correct WhatsApp alert to the user.
 *
 * POST /api/webhooks/eatalyft
 * Body: { type: string, data: { user_phone: string, ...rest } }
 *
 * Optionally, Jarvis can POST directly to the Jarvis-side webhook:
 *   POST https://<jarvis-host>/webhooks/eatalyft
 *   X-EataLyft-Signature: sha256=<hmac-sha256 of body>
 */

import { NextRequest, NextResponse } from 'next/server';
import { jarvis } from '@/lib/jarvis';

/** Maps EataLyft event types → Jarvis alert_type strings */
const ALERT_MAP: Record<string, string> = {
  'order.confirmed':       'order.confirmed',
  'order.on_the_way':      'order.on_the_way',
  'order.delivered':       'order.delivered',
  'order.cancelled':       'order.cancelled',
  'payment.failed':        'payment.failed',
  'ride.assigned':         'alert.ride_assigned',
  'ride.completed':        'alert.ride_completed',
  'wallet.credited':       'alert.wallet_credited',
  'wallet.debited':        'alert.wallet_debited',
  'parcel.dispatched':     'alert.parcel_dispatched',
  'parcel.delivered':      'alert.parcel_delivered',
  'bus.ticket_confirmed':  'alert.bus_ticket_confirmed',
};

interface EataLyftEvent {
  type: string;
  data: Record<string, unknown>;
}

export async function POST(req: NextRequest) {
  let event: EataLyftEvent;
  try {
    event = await req.json() as EataLyftEvent;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { type, data } = event;

  if (!type) {
    return NextResponse.json({ error: 'Missing event type' }, { status: 400 });
  }

  const userPhone = (data?.user_phone || data?.customer_phone || '') as string;
  if (!userPhone) {
    return NextResponse.json({ skipped: true, reason: 'no user_phone in event data' });
  }

  const alertType = ALERT_MAP[type];
  if (!alertType) {
    return NextResponse.json({ received: true, alert_type: null, reason: `no alert mapping for event: ${type}` });
  }

  if (!jarvis.isConfigured()) {
    return NextResponse.json({ received: true, alert_type: alertType, skipped: true, reason: 'Jarvis not configured' });
  }

  try {
    const result = await jarvis.pushAlert(alertType, userPhone, data);
    return NextResponse.json({ received: true, alert_type: alertType, job_id: result.job_id });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Jarvis alert error';
    console.error('[Jarvis webhook] pushAlert failed:', message);
    return NextResponse.json({ received: true, alert_type: alertType, error: message }, { status: 502 });
  }
}
