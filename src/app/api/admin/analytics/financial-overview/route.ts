import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { dbQuery } from '@/lib/db/mysql';
import type { RowDataPacket } from 'mysql2/promise';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (_request: NextRequest) => {
  try {
    const [totals, verticals, daily, ledger, busTotals, recentBus] = await Promise.all([
      dbQuery<(RowDataPacket & Record<string, any>)[]>(
        `SELECT
          COALESCE(SUM(CASE WHEN e.direction='credit' THEN e.amount_minor ELSE 0 END),0) AS credits_minor,
          COALESCE(SUM(CASE WHEN e.direction='debit' THEN e.amount_minor ELSE 0 END),0) AS debits_minor,
          COUNT(DISTINCT e.transaction_id) AS ledger_transactions
         FROM ledger_entries e INNER JOIN ledger_accounts a ON a.id=e.account_id
         WHERE a.kind IN ('user_wallet','agency_wallet')
           AND e.created_at >= UTC_TIMESTAMP(3) - INTERVAL 30 DAY`,
      ),
      dbQuery<(RowDataPacket & Record<string, any>)[]>(
        `SELECT COALESCE(t.service_vertical,'other') AS service_vertical,
          COUNT(DISTINCT t.id) AS transactions,
          COALESCE(SUM(t.gross_amount_minor),0) AS gross_minor,
          COALESCE(SUM(t.fee_amount_minor),0) AS fees_minor,
          COALESCE(SUM(t.net_amount_minor),0) AS net_minor
         FROM ledger_transactions t
         WHERE t.status='posted' AND t.created_at >= UTC_TIMESTAMP(3) - INTERVAL 30 DAY
         GROUP BY COALESCE(t.service_vertical,'other') ORDER BY gross_minor DESC`,
      ),
      dbQuery<(RowDataPacket & Record<string, any>)[]>(
        `SELECT DATE_FORMAT(created_at,'%Y-%m-%d') AS day,
          SUM(gross_amount_minor) AS gross_minor,SUM(fee_amount_minor) AS fees_minor,
          SUM(net_amount_minor) AS net_minor,COUNT(*) AS transactions
         FROM ledger_transactions WHERE status='posted' AND created_at >= UTC_TIMESTAMP(3) - INTERVAL 30 DAY
         GROUP BY DATE(created_at) ORDER BY DATE(created_at)`,
      ),
      dbQuery<(RowDataPacket & Record<string, any>)[]>(
        `SELECT e.id,e.transaction_id,e.direction,e.amount_minor,e.currency,e.entry_type,e.reference,e.created_at,
          t.service_vertical,t.transaction_type,t.status
         FROM ledger_entries e JOIN ledger_transactions t ON t.id=e.transaction_id
         ORDER BY e.created_at DESC,e.id DESC LIMIT 20`,
      ),
      dbQuery<(RowDataPacket & Record<string, any>)[]>(
        `SELECT COUNT(*) AS tickets,SUM(ticket_fare_minor) AS ticket_fare_minor,
          SUM(platform_fee_minor) AS platform_fee_minor,SUM(total_paid_minor) AS total_paid_minor
         FROM bus_ticket_settlements WHERE created_at >= UTC_TIMESTAMP(3) - INTERVAL 30 DAY`,
      ),
      dbQuery<(RowDataPacket & Record<string, any>)[]>(
        `SELECT ticket_id,trip_id,agency_uid,passenger_uid,ticket_fare_minor,platform_fee_minor,total_paid_minor,created_at
         FROM bus_ticket_settlements ORDER BY created_at DESC LIMIT 15`,
      ),
    ]);
    const num = (v: unknown) => Number(v ?? 0);
    return NextResponse.json({
      currency: 'XAF',
      windowDays: 30,
      wallet: { creditsMinor: num(totals[0]?.credits_minor), debitsMinor: num(totals[0]?.debits_minor),
        netMovementMinor: num(totals[0]?.credits_minor)-num(totals[0]?.debits_minor),
        transactions: num(totals[0]?.ledger_transactions) },
      verticals: verticals.map(v => ({ serviceVertical:v.service_vertical, transactions:num(v.transactions),
        grossMinor:num(v.gross_minor), feesMinor:num(v.fees_minor), netMinor:num(v.net_minor) })),
      daily: daily.map(d => ({ day:d.day, grossMinor:num(d.gross_minor), feesMinor:num(d.fees_minor),
        netMinor:num(d.net_minor), transactions:num(d.transactions) })),
      recentLedger: ledger.map(e => ({...e,amountMinor:num(e.amount_minor)})),
      busSettlement: {
        tickets:num(busTotals[0]?.tickets),ticketFareMinor:num(busTotals[0]?.ticket_fare_minor),
        platformFeeMinor:num(busTotals[0]?.platform_fee_minor),totalPaidMinor:num(busTotals[0]?.total_paid_minor),
        recent:recentBus.map(b=>({...b,ticketFareMinor:num(b.ticket_fare_minor),platformFeeMinor:num(b.platform_fee_minor),totalPaidMinor:num(b.total_paid_minor)})),
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[admin/financial-overview]',error);
    return NextResponse.json({ error:'FINANCIAL_OVERVIEW_UNAVAILABLE' },{status:503});
  }
}, 'transactions');
