import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import type { QueryDocumentSnapshot } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function num(v: unknown): number { return Number(v ?? 0); }
function iso(d: unknown): string {
  if (!d) return new Date().toISOString();
  if (typeof d === 'string') return d;
  if (typeof (d as { toDate?: Function }).toDate === 'function') return (d as { toDate: () => Date }).toDate().toISOString();
  return new Date(d as string | number).toISOString();
}
function serializeLedger(d: QueryDocumentSnapshot) {
  const v = d.data();
  return {
    id: d.id,
    transaction_id: v.transactionId ?? v.ref ?? d.id,
    direction: v.direction ?? null,
    amountMinor: num(v.amountMinor ?? v.amount),
    currency: v.currency ?? v.currencyCode ?? 'XAF',
    entry_type: v.entryType ?? v.type ?? null,
    reference: v.reference ?? null,
    service_vertical: v.serviceVertical ?? null,
    created_at: iso(v.createdAt),
  };
}

export const GET = withAdminAuth(async (_request: NextRequest) => {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });
  try {
    const now = new Date();
    const from30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Bounded scan of recent transactions (≤1000 docs)
    const snap = await db.collection('transactions')
      .where('createdAt', '>=', from30)
      .orderBy('createdAt', 'desc')
      .limit(1000)
      .get()
      .catch(() => null);
    const docs: QueryDocumentSnapshot[] = snap ? snap.docs : [];

    let creditsMinor = 0, debitsMinor = 0, ledgerTransactions = 0;
    const verticalMap = new Map<string, { transactions: number; grossMinor: number; feesMinor: number; netMinor: number }>();
    const dailyMap = new Map<string, { grossMinor: number; feesMinor: number; netMinor: number; transactions: number }>();
    const ledgerEntries: Array<{ id: string; transaction_id: string; direction: string; amountMinor: number; currency: string; entry_type: string; reference: string | null; service_vertical: string | null; created_at: string }> = [];
    let busTickets = 0, busTicketFareMinor = 0, busPlatformFeeMinor = 0, busTotalPaidMinor = 0;
    const busRecent: Array<{ ticket_id: string; trip_id: string; agency_uid: string; passenger_uid: string; ticketFareMinor: number; platformFeeMinor: number; totalPaidMinor: number; created_at: string }> = [];

    for (const d of docs) {
      const v = d.data();
      const type = String(v.type ?? '');
      const amount = num(v.amountMinor ?? v.amount);
      const direction = String(v.direction ?? 'credit');
      const createdAt = iso(v.createdAt);
      const day = createdAt.slice(0, 10);
      const sv = String(v.serviceVertical ?? 'other');
      const fees = num(v.feeAmountMinor ?? v.feesMinor ?? 0);
      const gross = num(v.grossAmountMinor ?? v.grossMinor ?? amount);
      const net = num(v.netAmountMinor ?? v.netMinor ?? gross - fees);

      if (direction === 'credit') creditsMinor += amount;
      else debitsMinor += amount;
      ledgerTransactions++;

      const vert = verticalMap.get(sv) ?? { transactions: 0, grossMinor: 0, feesMinor: 0, netMinor: 0 };
      vert.transactions++; vert.grossMinor += gross; vert.feesMinor += fees; vert.netMinor += net;
      verticalMap.set(sv, vert);

      const dayEntry = dailyMap.get(day) ?? { grossMinor: 0, feesMinor: 0, netMinor: 0, transactions: 0 };
      dayEntry.grossMinor += gross; dayEntry.feesMinor += fees; dayEntry.netMinor += net; dayEntry.transactions++;
      dailyMap.set(day, dayEntry);

      if (ledgerEntries.length < 20) {
        ledgerEntries.push({
          id: d.id, transaction_id: v.transactionId ?? v.ref ?? d.id,
          direction, amountMinor: amount, currency: String(v.currency ?? v.currencyCode ?? 'XAF'),
          entry_type: String(v.entryType ?? v.type ?? 'other'),
          reference: v.reference ?? null,
          service_vertical: sv || null,
          created_at: createdAt,
        });
      }

      if (type === 'bus_ticket' || type === 'bus_settlement') {
        busTickets++;
        busTicketFareMinor += num(v.ticketFareMinor ?? v.amountMinor ?? 0);
        busPlatformFeeMinor += num(v.platformFeeMinor ?? v.feesMinor ?? 0);
        busTotalPaidMinor += num(v.totalPaidMinor ?? amount);
        if (busRecent.length < 15) {
          busRecent.push({
            ticket_id: v.ticketId ?? d.id,
            trip_id: String(v.tripId ?? ''),
            agency_uid: String(v.agencyUid ?? v.userId ?? ''),
            passenger_uid: String(v.passengerUid ?? ''),
            ticketFareMinor: num(v.ticketFareMinor ?? v.amountMinor ?? 0),
            platformFeeMinor: num(v.platformFeeMinor ?? v.feesMinor ?? 0),
            totalPaidMinor: num(v.totalPaidMinor ?? amount),
            created_at: createdAt,
          });
        }
      }
    }

    const verticals = Array.from(verticalMap.entries()).map(([serviceVertical, v]) => ({
      serviceVertical, transactions: v.transactions, grossMinor: v.grossMinor,
      feesMinor: v.feesMinor, netMinor: v.netMinor,
    })).sort((a, b) => b.grossMinor - a.grossMinor);

    const daily = Array.from(dailyMap.entries()).map(([day, d]) => ({
      day, grossMinor: d.grossMinor, feesMinor: d.feesMinor, netMinor: d.netMinor, transactions: d.transactions,
    })).sort((a, b) => a.day.localeCompare(b.day));

    return NextResponse.json({
      currency: 'XAF',
      windowDays: 30,
      wallet: {
        creditsMinor, debitsMinor,
        netMovementMinor: creditsMinor - debitsMinor,
        transactions: ledgerTransactions,
      },
      verticals,
      daily,
      recentLedger: ledgerEntries,
      busSettlement: {
        tickets: busTickets, ticketFareMinor: busTicketFareMinor,
        platformFeeMinor: busPlatformFeeMinor, totalPaidMinor: busTotalPaidMinor,
        recent: busRecent,
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[admin/financial-overview]', error);
    return NextResponse.json({ error: 'FINANCIAL_OVERVIEW_UNAVAILABLE' }, { status: 503 });
  }
}, 'transactions');
