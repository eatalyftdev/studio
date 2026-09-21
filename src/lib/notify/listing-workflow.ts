/**
 * @fileOverview Listing/realtor workflow → notifyEvent bridge (Phase 4, server-only).
 *
 * Listings live in Supabase; realtor profiles in Firestore `realtors`.
 * emitListingEvent() loads the listing, targets the owner (+ extras), and
 * fans out. Audience helpers (savers, saved-search matchers) power the
 * listing.live / listing.price_drop fan-out on approve / price change.
 */
import { supabaseAdmin } from '@/lib/supabase/admin';
import { notifyEvent } from './service';
import type { NotifyChannel, NotifyEvent, NotifyTarget } from './types';

export interface ListingRow {
  id: string;
  owner_uid: string;
  title: string;
  city_name: string;
  country_code: string;
  kind: string;
  price_minor: number;
  currency: string;
  status: string;
}

export async function loadListing(id: string): Promise<ListingRow | null> {
  const { data } = await supabaseAdmin
    .from('listings')
    .select('id, owner_uid, title, city_name, country_code, kind, price_minor, currency, status')
    .eq('id', id)
    .maybeSingle();
  return (data as ListingRow | null) ?? null;
}

function money(l: ListingRow): string {
  return `${Number(l.price_minor).toLocaleString('fr-FR')} ${l.currency}`;
}

export async function emitListingEvent(args: {
  listingId: string;
  event: NotifyEvent;
  extraTargets?: NotifyTarget[];
  params?: Record<string, string | number | boolean>;
  channels?: NotifyChannel[];
}): Promise<void> {
  try {
    const l = await loadListing(args.listingId);
    if (!l) return;
    const targets: NotifyTarget[] = [{ userId: l.owner_uid }, ...(args.extraTargets ?? [])];
    await notifyEvent({
      event: args.event,
      entityId: l.id,
      targets,
      params: {
        title: l.title,
        city: l.city_name,
        country: l.country_code,
        price: money(l),
        ...(args.params ?? {}),
      },
      ...(args.channels ? { channels: args.channels } : {}),
    });
  } catch {
    /* listing flow must never break on notification failure */
  }
}

/** Users who saved a listing (price-drop + live pings). */
export async function listingSavers(listingId: string, excludeUid?: string): Promise<NotifyTarget[]> {
  try {
    const { data } = await supabaseAdmin.from('listing_saves').select('user_uid').eq('listing_id', listingId).limit(500);
    return ((data ?? []) as Array<{ user_uid: string }>)
      .map((r) => r.user_uid)
      .filter((u) => u && u !== excludeUid)
      .map((userId) => ({ userId }));
  } catch {
    return [];
  }
}

/** Users whose saved search matches a newly-live listing. */
export async function savedSearchAudience(l: ListingRow): Promise<NotifyTarget[]> {
  try {
    let q = supabaseAdmin.from('saved_searches').select('user_uid, city_name, kind, max_price_minor').eq('country_code', l.country_code).limit(500);
    const { data } = await q;
    return ((data ?? []) as Array<{ user_uid: string; city_name: string; kind: string; max_price_minor: number | null }>)
      .filter((s) => {
        if (s.user_uid === l.owner_uid) return false;
        if (s.city_name && s.city_name.toLowerCase() !== l.city_name.toLowerCase()) return false;
        if (s.kind && s.kind !== l.kind) return false;
        if (s.max_price_minor != null && l.price_minor > s.max_price_minor) return false;
        return true;
      })
      .map((s) => ({ userId: s.user_uid }));
  } catch {
    return [];
  }
}
