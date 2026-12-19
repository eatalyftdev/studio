/**
 * @fileOverview Listing/realtor workflow → notifyEvent bridge (Phase 4, server-only).
 *
 * Listings live in Supabase; realtor profiles in Firestore `realtors`.
 * emitListingEvent() loads the listing, targets the owner (+ extras), and
 * fans out. Audience helpers (savers, saved-search matchers) power the
 * listing.live / listing.price_drop fan-out on approve / price change.
 */
import { getAdminFirestore } from '@/lib/firebase-admin';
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
  const db = getAdminFirestore();
  if (!db) return null;
  const doc = await db.collection('listings').doc(id).get();
  if (!doc.exists) return null;
  const d = doc.data() as Record<string, unknown>;
  return {
    id: doc.id,
    owner_uid: String(d.owner_uid),
    title: String(d.title),
    city_name: String(d.city_name),
    country_code: String(d.country_code),
    kind: String(d.kind),
    price_minor: Number(d.price_minor),
    currency: String(d.currency),
    status: String(d.status),
  };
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
    const db = getAdminFirestore();
    if (!db) return [];
    const snap = await db.collection('listing_saves').where('listing_id', '==', listingId).limit(500).get();
    return snap.docs
      .map((d) => d.data() as { user_uid: string })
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
    const db = getAdminFirestore();
    if (!db) return [];
    const snap = await db.collection('saved_searches')
      .where('country_code', '==', l.country_code)
      .limit(500)
      .get();
    return snap.docs
      .map((d) => d.data() as { user_uid: string; city_name: string; kind: string; max_price_minor: number | null })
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
