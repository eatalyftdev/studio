/**
 * @fileOverview Unified notification system — EN/FR templates (Phase 1, pure).
 *
 * Server-rendered at send time (locale from profile, fallback EN) so bodies
 * render with the app closed. `{{var}}` interpolation; missing vars → ''.
 */
import type { NotifyEvent } from './types';

type Locale = 'en' | 'fr';
type Template = { title: string; body: string };

const T: Record<NotifyEvent, Record<Locale, Template>> = {
  'order.placed': {
    en: { title: '🧾 New order {{orderId}}', body: '{{items}} · {{zone}} · {{amount}}' },
    fr: { title: '🧾 Nouvelle commande {{orderId}}', body: '{{items}} · {{zone}} · {{amount}}' },
  },
  'order.confirmed': {
    en: { title: '✅ Order confirmed', body: 'Order #{{orderId}} — {{amount}}' },
    fr: { title: '✅ Commande confirmée', body: 'Commande #{{orderId}} — {{amount}}' },
  },
  'order.assigned': {
    en: { title: '🛵 Order assigned', body: 'Order #{{orderId}} assigned to {{agent}}' },
    fr: { title: '🛵 Commande assignée', body: 'Commande #{{orderId}} assignée à {{agent}}' },
  },
  'order.picked_up': {
    en: { title: '📦 Picked up', body: 'Order #{{orderId}} is on its way' },
    fr: { title: '📦 Récupérée', body: 'La commande #{{orderId}} est en route' },
  },
  'order.in_transit': {
    en: { title: '🛵 In transit', body: 'Order #{{orderId}} — ETA {{eta}}' },
    fr: { title: '🛵 En transit', body: 'Commande #{{orderId}} — ETA {{eta}}' },
  },
  'order.delivered': {
    en: { title: '🎉 Delivered', body: 'Order #{{orderId}} delivered. Enjoy!' },
    fr: { title: '🎉 Livrée', body: 'Commande #{{orderId}} livrée. Bon appétit !' },
  },
  'order.cancelled': {
    en: { title: '❌ Order cancelled', body: 'Order #{{orderId}} was cancelled.' },
    fr: { title: '❌ Commande annulée', body: 'La commande #{{orderId}} a été annulée.' },
  },
  'ride.accepted': {
    en: { title: '🚕 Driver assigned', body: '{{driverName}} is arriving ({{eta}})' },
    fr: { title: '🚕 Pilote assigné', body: '{{driverName}} arrive ({{eta}})' },
  },
  'ride.completed': {
    en: { title: '✅ Ride completed', body: 'Amount: {{amount}}' },
    fr: { title: '✅ Course terminée', body: 'Montant : {{amount}}' },
  },
  'ride.cancelled': {
    en: { title: '❌ Ride cancelled', body: 'Reason: {{reason}}' },
    fr: { title: '❌ Course annulée', body: 'Raison : {{reason}}' },
  },
  'trip.status': {
    en: { title: '🚌 Trip update', body: '{{status}}: {{detail}}' },
    fr: { title: '🚌 Statut du voyage', body: '{{status}} : {{detail}}' },
  },
  'listing.submitted': {
    en: { title: '🏠 New listing to review', body: '{{title}} · {{city}}' },
    fr: { title: '🏠 Annonce à modérer', body: '{{title}} · {{city}}' },
  },
  'listing.approved': {
    en: { title: '✅ Listing approved', body: '{{title}} is now live' },
    fr: { title: '✅ Annonce approuvée', body: '{{title}} est en ligne' },
  },
  'listing.rejected': {
    en: { title: '❌ Listing needs changes', body: '{{title}} — {{reason}}' },
    fr: { title: '❌ Annonce à corriger', body: '{{title}} — {{reason}}' },
  },
  'listing.live': {
    en: { title: '🏠 New in {{city}}', body: '{{title}} · {{price}}' },
    fr: { title: '🏠 Nouveau à {{city}}', body: '{{title}} · {{price}}' },
  },
  'listing.price_drop': {
    en: { title: '💰 Price drop', body: '{{title}} now {{price}}' },
    fr: { title: '💰 Baisse de prix', body: '{{title}} maintenant {{price}}' },
  },
  'inquiry.created': {
    en: { title: '💬 New inquiry', body: '{{name}} about {{title}}' },
    fr: { title: '💬 Nouvelle demande', body: '{{name}} pour {{title}}' },
  },
  'inquiry.replied': {
    en: { title: '💬 Realtor replied', body: '{{preview}}' },
    fr: { title: '💬 Réponse de l’agent', body: '{{preview}}' },
  },
  'viewing.requested': {
    en: { title: '📅 Viewing requested', body: '{{name}} · {{slot}}' },
    fr: { title: '📅 Visite demandée', body: '{{name}} · {{slot}}' },
  },
  'viewing.accepted': {
    en: { title: '✅ Viewing confirmed', body: '{{title}} · {{slot}}' },
    fr: { title: '✅ Visite confirmée', body: '{{title}} · {{slot}}' },
  },
  'viewing.declined': {
    en: { title: '❌ Viewing declined', body: '{{title}} — {{reason}}' },
    fr: { title: '❌ Visite refusée', body: '{{title}} — {{reason}}' },
  },
  'viewing.rescheduled': {
    en: { title: '🔁 Viewing rescheduled', body: '{{title}} · new slot {{slot}}' },
    fr: { title: '🔁 Visite reportée', body: '{{title}} · nouveau créneau {{slot}}' },
  },
  'booking.created': {
    en: { title: '🏨 Booking received', body: '{{hotel}} · {{dates}} · {{guests}} guests' },
    fr: { title: '🏨 Réservation reçue', body: '{{hotel}} · {{dates}} · {{guests}} voyageurs' },
  },
  'booking.updated': {
    en: { title: '🏨 Booking update', body: '{{hotel}} is now {{status}}' },
    fr: { title: '🏨 Mise à jour réservation', body: '{{hotel}} : {{status}}' },
  },
  'message.received': {
    en: { title: '💬 {{sender}}', body: '{{preview}}' },
    fr: { title: '💬 {{sender}}', body: '{{preview}}' },
  },
  'review.created': {
    en: { title: '⭐ New review', body: '{{stars}}/5 — {{preview}}' },
    fr: { title: '⭐ Nouvel avis', body: '{{stars}}/5 — {{preview}}' },
  },
  'wallet.credited': {
    en: { title: '💰 EataPay credited', body: '+{{amount}} · Balance {{balance}}' },
    fr: { title: '💰 EataPay crédité', body: '+{{amount}} · Solde {{balance}}' },
  },
  'wallet.debited': {
    en: { title: '💸 EataPay debit', body: '-{{amount}} · Balance {{balance}}' },
    fr: { title: '💸 Débit EataPay', body: '-{{amount}} · Solde {{balance}}' },
  },
  'wallet.topup': {
    en: { title: '✅ Top-up confirmed', body: '+{{amount}} via {{provider}}' },
    fr: { title: '✅ Recharge confirmée', body: '+{{amount}} via {{provider}}' },
  },
  'transfer.completed': {
    en: { title: '✅ Transfer completed', body: '{{amount}} sent to {{to}}' },
    fr: { title: '✅ Transfert effectué', body: '{{amount}} envoyés à {{to}}' },
  },
  'payout.created': {
    en: { title: '💸 Payout requested', body: '{{amount}} — pending approval' },
    fr: { title: '💸 Retrait demandé', body: '{{amount}} — en attente' },
  },
  'payout.completed': {
    en: { title: '✅ Payout sent', body: '{{amount}} on its way' },
    fr: { title: '✅ Retrait envoyé', body: '{{amount}} en route' },
  },
  'kyc.updated': {
    en: { title: '🪪 Verification update', body: 'Your KYC status is now {{status}}' },
    fr: { title: '🪪 Mise à jour vérification', body: 'Votre statut KYC : {{status}}' },
  },
  promo: {
    en: { title: '🎁 {{title}}', body: '{{body}}' },
    fr: { title: '🎁 {{title}}', body: '{{body}}' },
  },
  broadcast: {
    en: { title: '📢 {{title}}', body: '{{body}}' },
    fr: { title: '📢 {{title}}', body: '{{body}}' },
  },
  'system.announcement': {
    en: { title: '⚙️ {{title}}', body: '{{body}}' },
    fr: { title: '⚙️ {{title}}', body: '{{body}}' },
  },
};

function fillVars(s: string, params: Record<string, string | number | boolean>): string {
  return s
    .replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
      const v = params[k];
      return v === undefined || v === null ? '' : String(v);
    })
    .trim();
}

export function renderTemplate(
  event: NotifyEvent,
  locale: 'en' | 'fr',
  params: Record<string, string | number | boolean> = {},
): { title: string; body: string } {
  const tpl = T[event]?.[locale] ?? T[event]?.en ?? { title: 'EataLyft', body: '' };
  return { title: fillVars(tpl.title, params), body: fillVars(tpl.body, params) };
}

const overrideCache = new Map<string, { tpl: { title: string; body: string } | null; expires: number }>();

/**
 * Admin template override (Firestore `notification_templates/{event}`:
 * { en: {title, body}, fr: {title, body} }). 60s cache. Null = use default.
 */
export async function renderWithOverride(
  event: NotifyEvent,
  locale: 'en' | 'fr',
  params: Record<string, string | number | boolean> = {},
): Promise<{ title: string; body: string; overridden: boolean }> {
  const key = `${event}:${locale}`;
  const hit = overrideCache.get(key);
  let tpl: { title: string; body: string } | null = null;
  if (hit && hit.expires > Date.now()) {
    tpl = hit.tpl;
  } else {
    try {
      const { getAdminFirestore } = await import('@/lib/firebase-admin');
      const db = getAdminFirestore();
      const snap = await db?.collection('notification_templates').doc(event).get();
      const data = snap?.data() as { en?: { title?: string; body?: string }; fr?: { title?: string; body?: string } } | undefined;
      const localized = data?.[locale] ?? data?.en;
      tpl = localized?.title || localized?.body ? { title: localized.title ?? '', body: localized.body ?? '' } : null;
    } catch {
      tpl = null;
    }
    overrideCache.set(key, { tpl, expires: Date.now() + 60_000 });
  }
  if (!tpl) return { ...renderTemplate(event, locale, params), overridden: false };
  return { title: fillVars(tpl.title, params), body: fillVars(tpl.body, params), overridden: true };
}
