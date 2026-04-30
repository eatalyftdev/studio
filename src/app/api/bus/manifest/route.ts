/**
 * POST /api/bus/manifest
 *
 * Fetches all passengers for a trip from the `bus` collection, then:
 *   • Emails a formatted HTML table to the agency manager
 *   • Sender: BusTrips EataLyft <bustrips@eatalyft.cm>
 *   • Returns the manifest rows as JSON so the client can render / download
 *
 * Body: { tripId: string }
 *
 * No auth required (internal; trip ID is not guessable).
 * Sensitive data access is limited to passenger manifest fields only.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { sendEmail } from '@/lib/mail/mailgun';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type TicketRow = {
  customerName: string;
  customerPhone: string;
  seatNumber: string;
  price: number;
  destination: string;
  paymentStatus: string;
  subAgentName: string;
};

function buildManifestHtml(params: {
  agencyName: string;
  subAgentName: string;
  tripRef: string;
  origin: string;
  destination: string;
  departureAt: string;
  busNumber: string;
  busClass: string;
  rows: TicketRow[];
}): string {
  const ACCENT = '#f20d0d';
  const DARK   = '#1c2434';

  const rowsHtml = params.rows.map((r, i) => `
    <tr style="background:${i % 2 === 0 ? '#ffffff' : '#f8fafc'};">
      <td style="padding:10px 16px;font-size:13px;font-weight:700;color:${DARK};">${i + 1}</td>
      <td style="padding:10px 16px;font-size:13px;font-weight:700;color:${DARK};">${r.customerName || '—'}</td>
      <td style="padding:10px 16px;font-size:13px;color:#475569;">${r.customerPhone || '—'}</td>
      <td style="padding:10px 16px;font-size:13px;color:#475569;">${r.seatNumber || '—'}</td>
      <td style="padding:10px 16px;font-size:13px;font-weight:700;color:${DARK};">XAF ${Number(r.price).toLocaleString()}</td>
      <td style="padding:10px 16px;font-size:13px;color:#475569;">${r.destination}</td>
      <td style="padding:10px 16px;">
        <span style="
          display:inline-block;padding:3px 10px;border-radius:6px;font-size:10px;font-weight:900;
          text-transform:uppercase;letter-spacing:0.1em;
          background:${r.paymentStatus === 'paid' ? '#d1fae5' : r.paymentStatus === 'unpaid' ? '#fee2e2' : '#fef3c7'};
          color:${r.paymentStatus === 'paid' ? '#065f46' : r.paymentStatus === 'unpaid' ? '#991b1b' : '#92400e'};
        ">${r.paymentStatus || 'pending'}</span>
      </td>
      <td style="padding:10px 16px;font-size:12px;color:#64748b;">${r.subAgentName || '—'}</td>
    </tr>
  `).join('');

  const totalFare = params.rows.reduce((s, r) => s + Number(r.price), 0);
  const paidCount = params.rows.filter(r => r.paymentStatus === 'paid').length;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>Passenger Manifest — ${params.origin} → ${params.destination}</title>
</head>
<body style="margin:0;padding:0;background:#f0f4f8;font-family:'Plus Jakarta Sans',Helvetica,Arial,sans-serif;">
  <div style="padding:40px 16px;">
    <div style="max-width:760px;margin:0 auto;background:#fff;border-radius:24px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 40px rgba(0,0,0,0.06);">

      <!-- Header -->
      <div style="padding:40px;background:${DARK};text-align:center;">
        <div style="font-size:22px;font-weight:900;color:#fff;letter-spacing:-0.03em;text-transform:uppercase;">EataLyft BusTrips</div>
        <div style="color:rgba(255,255,255,0.5);font-size:10px;letter-spacing:0.2em;margin-top:8px;text-transform:uppercase;">Passenger Manifest</div>
      </div>

      <!-- Trip Info -->
      <div style="padding:28px 40px 0;background:linear-gradient(to bottom,#f8fafc,#fff);">
        <table style="width:100%;border-collapse:collapse;">
          <tr>
            <td style="padding:8px 0;width:50%;">
              <div style="font-size:9px;font-weight:900;color:#94a3b8;text-transform:uppercase;letter-spacing:0.15em;">Agency</div>
              <div style="font-size:15px;font-weight:900;color:${DARK};margin-top:4px;">${params.agencyName}</div>
            </td>
            <td style="padding:8px 0;width:50%;">
              <div style="font-size:9px;font-weight:900;color:#94a3b8;text-transform:uppercase;letter-spacing:0.15em;">Trip Reference</div>
              <div style="font-size:13px;font-weight:700;color:${DARK};font-family:monospace;margin-top:4px;">${params.tripRef}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0;">
              <div style="font-size:9px;font-weight:900;color:#94a3b8;text-transform:uppercase;letter-spacing:0.15em;">Route</div>
              <div style="font-size:16px;font-weight:900;color:${ACCENT};margin-top:4px;">${params.origin} → ${params.destination}</div>
            </td>
            <td style="padding:8px 0;">
              <div style="font-size:9px;font-weight:900;color:#94a3b8;text-transform:uppercase;letter-spacing:0.15em;">Departure</div>
              <div style="font-size:14px;font-weight:700;color:${DARK};margin-top:4px;">${params.departureAt}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 0;">
              <div style="font-size:9px;font-weight:900;color:#94a3b8;text-transform:uppercase;letter-spacing:0.15em;">Bus</div>
              <div style="font-size:13px;font-weight:700;color:${DARK};margin-top:4px;">${params.busNumber} · ${params.busClass}</div>
            </td>
            <td style="padding:8px 0;">
              <div style="font-size:9px;font-weight:900;color:#94a3b8;text-transform:uppercase;letter-spacing:0.15em;">Booking Agent</div>
              <div style="font-size:13px;font-weight:700;color:${DARK};margin-top:4px;">${params.subAgentName || 'Multiple / System'}</div>
            </td>
          </tr>
        </table>

        <!-- Summary pills -->
        <div style="display:flex;gap:12px;margin:20px 0;flex-wrap:wrap;">
          <div style="background:#f0fdf4;border:1px solid #86efac;border-radius:12px;padding:10px 18px;text-align:center;">
            <div style="font-size:18px;font-weight:900;color:#166534;">${params.rows.length}</div>
            <div style="font-size:9px;font-weight:900;color:#16a34a;text-transform:uppercase;letter-spacing:0.12em;">Passengers</div>
          </div>
          <div style="background:#eff6ff;border:1px solid #93c5fd;border-radius:12px;padding:10px 18px;text-align:center;">
            <div style="font-size:18px;font-weight:900;color:#1e40af;">${paidCount}</div>
            <div style="font-size:9px;font-weight:900;color:#3b82f6;text-transform:uppercase;letter-spacing:0.12em;">Paid</div>
          </div>
          <div style="background:#fef2f2;border:1px solid #fca5a5;border-radius:12px;padding:10px 18px;text-align:center;">
            <div style="font-size:18px;font-weight:900;color:#991b1b;">XAF ${totalFare.toLocaleString()}</div>
            <div style="font-size:9px;font-weight:900;color:#ef4444;text-transform:uppercase;letter-spacing:0.12em;">Total Revenue</div>
          </div>
        </div>
      </div>

      <!-- Passenger Table -->
      <div style="padding:0 16px 32px;">
        <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;font-size:12px;">
          <thead>
            <tr style="background:${DARK};">
              <th style="padding:12px 16px;text-align:left;color:#94a3b8;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:0.15em;">#</th>
              <th style="padding:12px 16px;text-align:left;color:#94a3b8;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:0.15em;">Passenger</th>
              <th style="padding:12px 16px;text-align:left;color:#94a3b8;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:0.15em;">Phone</th>
              <th style="padding:12px 16px;text-align:left;color:#94a3b8;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:0.15em;">Seat</th>
              <th style="padding:12px 16px;text-align:left;color:#94a3b8;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:0.15em;">Ticket Price</th>
              <th style="padding:12px 16px;text-align:left;color:#94a3b8;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:0.15em;">Destination</th>
              <th style="padding:12px 16px;text-align:left;color:#94a3b8;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:0.15em;">Payment</th>
              <th style="padding:12px 16px;text-align:left;color:#94a3b8;font-size:9px;font-weight:900;text-transform:uppercase;letter-spacing:0.15em;">Agent</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            <tr style="background:#f8fafc;border-top:2px solid #e2e8f0;">
              <td colspan="4" style="padding:14px 16px;font-size:11px;font-weight:900;color:${DARK};text-transform:uppercase;letter-spacing:0.1em;">Total</td>
              <td style="padding:14px 16px;font-size:14px;font-weight:900;color:${ACCENT};">XAF ${totalFare.toLocaleString()}</td>
              <td colspan="3" style="padding:14px 16px;font-size:11px;color:#64748b;">${params.rows.length} passenger${params.rows.length !== 1 ? 's' : ''} · ${paidCount} paid</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- Footer -->
      <div style="padding:24px 40px;background:#f8fafc;border-top:1px solid #e2e8f0;text-align:center;font-size:10px;color:#64748b;text-transform:uppercase;letter-spacing:0.1em;">
        Generated by EataLyft BusTrips · bustrips@eatalyft.cm · ${new Date().toLocaleDateString('en-GB')}
      </div>
    </div>
  </div>
</body>
</html>`;
}

export async function POST(request: NextRequest) {
  try {
    const { tripId } = await request.json();
    if (!tripId) return NextResponse.json({ error: 'tripId required' }, { status: 400 });

    const db = getDb();

    // Fetch trip document
    const tripSnap = await db.collection('trips').doc(tripId).get();
    const trip = tripSnap.exists ? tripSnap.data()! : {};

    const agencyId     = (trip.agencyId as string) || '';
    const origin       = (trip.origin || 'Unknown') as string;
    const destination  = (trip.destination || 'Unknown') as string;
    const busNumber    = (trip.busNumber || '—') as string;
    const busClass     = (trip.busClass || '—') as string;
    const departureAt  = trip.departureAt?.toDate
      ? trip.departureAt.toDate().toLocaleString('en-GB')
      : '—';

    // Fetch agency name + manager email
    let agencyName    = (trip.agencyName as string) || 'Agency';
    let managerEmail  = '';
    let managerName   = 'Manager';

    if (agencyId) {
      const agencySnap = await db.collection('agencies').doc(agencyId).get();
      if (agencySnap.exists) {
        const ag = agencySnap.data()!;
        agencyName = (ag.businessName || ag.name || agencyName) as string;
      }
      // Manager uid == agencyId (convention in this system)
      const mgSnap = await db.collection('users').doc(agencyId).get();
      if (mgSnap.exists) {
        const mg = mgSnap.data()!;
        managerEmail = (mg.email || '') as string;
        managerName  = (mg.displayName || mg.name || mg.firstName || 'Manager') as string;
      }
    }

    if (!managerEmail) {
      return NextResponse.json(
        { error: 'Manager email not found for this agency.' },
        { status: 422 },
      );
    }

    // Fetch all tickets for this trip
    const ticketsSnap = await db.collection('bus').where('tripId', '==', tripId).get();
    const rows: TicketRow[] = ticketsSnap.docs.map((d) => {
      const t = d.data();
      return {
        customerName:  (t.customerName || 'Anonymous') as string,
        customerPhone: (t.customerPhone || t.phone || '') as string,
        seatNumber:    (t.seatNumber || '') as string,
        price:         Number(t.totalCharge ?? t.price ?? t.amount ?? 0),
        destination:   (t.to || destination) as string,
        paymentStatus: (t.paymentStatus || 'pending') as string,
        subAgentName:  (t.subAgentName || t.agentName || '') as string,
      };
    });

    rows.sort((a, b) => {
      const an = parseInt(a.seatNumber || '999', 10);
      const bn = parseInt(b.seatNumber || '999', 10);
      return an - bn;
    });

    const subAgentNames = [...new Set(rows.map(r => r.subAgentName).filter(Boolean))];
    const subAgentLabel = subAgentNames.length === 1
      ? subAgentNames[0]
      : subAgentNames.length > 1
        ? subAgentNames.slice(0, 2).join(', ') + (subAgentNames.length > 2 ? ` +${subAgentNames.length - 2}` : '')
        : 'System';

    const html = buildManifestHtml({
      agencyName,
      subAgentName: subAgentLabel,
      tripRef: tripId.slice(0, 10).toUpperCase(),
      origin,
      destination,
      departureAt,
      busNumber,
      busClass,
      rows,
    });

    await sendEmail({
      to: managerEmail,
      from: `BusTrips EataLyft <bustrips@eatalyft.cm>`,
      subject: `Passenger Manifest: ${origin} → ${destination} (${rows.length} passengers)`,
      html,
      templateName: 'bus-manifest',
      metadata: { tripId, agencyId, passengerCount: rows.length },
    });

    return NextResponse.json({
      ok: true,
      managerEmail,
      managerName,
      passengerCount: rows.length,
      rows,
    });
  } catch (err: any) {
    console.error('[BusManifest] error:', err?.message);
    return NextResponse.json(
      { error: 'INTERNAL_ERROR', message: err?.message || 'Failed to send manifest.' },
      { status: 500 },
    );
  }
}
