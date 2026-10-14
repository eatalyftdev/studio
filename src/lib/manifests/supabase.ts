/**
 * Manifest persistence — service role ONLY (server code). No client caller
 * may import this module for reads; SELECT policies exist as defense in depth.
 */
import { createHash } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';

export interface ManifestRow {
  id: string;
  agency_id: string;
  trip_id: string;
  version: number;
  status: string;
  generated_by: string;
  generated_at: string;
  data_hash: string;
  trip_snapshot: Record<string, unknown>;
  totals: Record<string, unknown>;
  pdf_path: string | null;
  pdf_sha256: string | null;
}

export async function latestManifest(tripId: string): Promise<ManifestRow | null> {
  const { data, error } = await supabaseAdmin
    .from('bus_manifests')
    .select('*')
    .eq('trip_id', tripId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`MANIFEST_STORE_FAILED: ${error.message}`);
  return (data as ManifestRow | null) ?? null;
}

export async function manifestItems(manifestId: string): Promise<Array<Record<string, unknown>>> {
  const { data, error } = await supabaseAdmin
    .from('bus_manifest_items')
    .select('*')
    .eq('manifest_id', manifestId)
    .order('seat_label');
  if (error) throw new Error(`MANIFEST_STORE_FAILED: ${error.message}`);
  return (data ?? []) as Array<Record<string, unknown>>;
}

export async function saveManifest(input: {
  agencyId: string;
  tripId: string;
  status: 'draft' | 'final';
  generatedBy: string;
  dataHash: string;
  tripSnapshot: Record<string, unknown>;
  totals: Record<string, unknown>;
  items: Array<{
    ticketId: string;
    seat: string;
    name: string;
    phone: string;
    reference: string;
    method: string;
    amountXaf: number;
    soldByUserId: string | null;
    soldByName: string;
    source: string;
  }>;
}): Promise<{ manifest: ManifestRow; reused: boolean }> {
  // Allocate the next version atomically-ish: max+1, UNIQUE(trip_id, version)
  // makes concurrent double-clicks collapse to one row (second insert fails
  // and the caller re-reads the winner → idempotent generate).
  const { data: top } = await supabaseAdmin
    .from('bus_manifests')
    .select('version,data_hash')
    .eq('trip_id', input.tripId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();
  const topRow = top as { version: number; data_hash: string } | null;
  if (topRow && topRow.data_hash === input.dataHash) {
    const existing = await latestManifest(input.tripId);
    if (existing) return { manifest: existing, reused: true };
  }
  const version = (topRow?.version ?? 0) + 1;
  const { data, error } = await supabaseAdmin
    .from('bus_manifests')
    .insert({
      agency_id: input.agencyId,
      trip_id: input.tripId,
      version,
      status: input.status,
      generated_by: input.generatedBy,
      data_hash: input.dataHash,
      trip_snapshot: input.tripSnapshot,
      totals: input.totals,
    })
    .select('*')
    .single();
  if (error || !data) {
    // Lost the version race (or same-hash row landed concurrently): return it.
    if (error && /duplicate|unique|conflict/i.test(error.message)) {
      const winner = await latestManifest(input.tripId);
      if (winner) return { manifest: winner, reused: true };
    }
    throw new Error(`MANIFEST_STORE_FAILED: ${error?.message ?? 'insert failed'}`);
  }
  const manifest = data as ManifestRow;
  const { error: itemError } = await supabaseAdmin.from('bus_manifest_items').insert(
    input.items.map((r) => ({
      manifest_id: manifest.id,
      ticket_id: r.ticketId,
      seat_label: r.seat,
      traveller_name: r.name,
      phone: r.phone,
      sold_by_user_id: r.soldByUserId,
      sold_by_name: r.soldByName,
      source: r.source,
      payment_method: r.method,
      amount_xaf: r.amountXaf,
    })),
  );
  if (itemError) throw new Error(`MANIFEST_STORE_FAILED: ${itemError.message}`);
  return { manifest, reused: false };
}

export async function setManifestPdf(manifestId: string, pdfPath: string, pdfSha256: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('bus_manifests')
    .update({ pdf_path: pdfPath, pdf_sha256: pdfSha256 })
    .eq('id', manifestId);
  if (error) throw new Error(`MANIFEST_STORE_FAILED: ${error.message}`);
}

export async function auditDownload(manifestId: string, userId: string, ipHash: string): Promise<void> {
  const { error } = await supabaseAdmin.from('bus_manifest_downloads').insert({
    manifest_id: manifestId,
    user_id: userId,
    ip_hash: ipHash,
  });
  if (error) throw new Error(`MANIFEST_STORE_FAILED: ${error.message}`);
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}
