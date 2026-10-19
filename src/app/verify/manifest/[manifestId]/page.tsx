import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { manifestsEnabled } from '@/lib/manifests/flag';
import { serverRateLimit } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public manifest verification — validity, counts and totals ONLY.
 * No personal data (no names, phones, sellers). The id is an unguessable
 * UUID; the page reveals nothing beyond what the QR already encodes.
 * Public but rate-limited per IP (in-memory, non-persistent).
 */
export default async function VerifyManifestPage({ params }: { params: Promise<{ manifestId: string }> }) {
  if (!manifestsEnabled()) notFound();
  const hdrs = await headers();
  const ip = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() || hdrs.get('x-real-ip') || '0.0.0.0';
  if (!serverRateLimit(ip, 'verify/manifest', 60, 60_000).allowed) notFound();
  const { manifestId } = await params;
  const { data } = await supabaseAdmin
    .from('bus_manifests')
    .select('id, agency_id, trip_id, version, status, generated_at, data_hash, totals, trip_snapshot')
    .eq('id', manifestId)
    .maybeSingle();
  if (!data) notFound();
  const m = data as {
    id: string; agency_id: string; trip_id: string; version: number; status: string;
    generated_at: string; data_hash: string;
    totals: { grand?: number; sold?: number } | null;
    trip_snapshot: { origin?: string; destination?: string; departure?: string; busId?: string } | null;
  };
  const totals = m.totals ?? {};
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-[10px] font-black uppercase tracking-[0.3em] text-red-600">Eatalyft Bus System</p>
      <h1 className="text-2xl font-black uppercase tracking-tighter">Manifest valid</h1>
      <dl className="w-full space-y-2 rounded-3xl border border-border p-5 text-left text-sm">
        <div className="flex justify-between"><dt className="text-muted-foreground">Trip</dt><dd className="font-bold">{m.trip_snapshot?.origin ?? '—'} → {m.trip_snapshot?.destination ?? '—'}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Departure</dt><dd className="font-bold">{m.trip_snapshot?.departure ?? '—'}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Bus</dt><dd className="font-bold">{m.trip_snapshot?.busId ?? '—'}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Tickets</dt><dd className="font-bold">{Number(totals.sold ?? 0)}</dd></div>
        <div className="flex justify-between border-t border-border pt-2"><dt className="font-black">Total</dt><dd className="font-black">{Number(totals.grand ?? 0).toLocaleString('en-US')} XAF</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Version</dt><dd className="font-bold">v{m.version} · {m.status}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Hash</dt><dd className="font-mono text-xs">#{m.data_hash.slice(0, 12)}</dd></div>
      </dl>
      <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Confidential: transport operations only</p>
    </main>
  );
}
