/**
 * @fileOverview Unified notification system — default routing matrix (Phase 1, pure).
 *
 * event → { channels, priority, category, roles, bypassQuietHours }.
 * Admin overrides (Firestore `notification_routing/{event}`) merge over these
 * defaults in service.ts — this file stays the immutable fallback.
 */
import type { NotifyEvent, RoutingMatrix, RoutingRule } from './types';

export const DEFAULT_MATRIX: RoutingMatrix = {
  // — orders: customer + dispatch + agent get inapp; dispatch also urgent push —
  'order.placed':      { channels: ['inapp', 'webpush', 'expo'], priority: 'urgent', category: 'orders', roles: ['dispatch', 'dispatcher'], bypassQuietHours: true },
  'order.confirmed':   { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'orders' },
  'order.assigned':    { channels: ['inapp', 'webpush', 'expo'], priority: 'high', category: 'orders' },
  'order.picked_up':   { channels: ['inapp'], priority: 'normal', category: 'orders' },
  'order.in_transit':  { channels: ['inapp'], priority: 'normal', category: 'orders' },
  'order.delivered':   { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'orders' },
  'order.cancelled':   { channels: ['inapp', 'webpush', 'expo'], priority: 'high', category: 'orders' },
  // — rides —
  'ride.accepted':   { channels: ['inapp', 'webpush', 'expo'], priority: 'high', category: 'rides' },
  'ride.completed':  { channels: ['inapp'], priority: 'normal', category: 'rides' },
  'ride.cancelled':  { channels: ['inapp', 'webpush', 'expo'], priority: 'high', category: 'rides' },
  'trip.status':     { channels: ['inapp'], priority: 'normal', category: 'rides' },
  // — listings / realtor —
  'listing.submitted': { channels: ['inapp', 'webpush', 'expo'], priority: 'high', category: 'listings', roles: ['admin', 'superadmin'] },
  'listing.approved':  { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'listings' },
  'listing.rejected':  { channels: ['inapp', 'webpush', 'expo'], priority: 'high', category: 'listings' },
  'listing.live':      { channels: ['inapp'], priority: 'low', category: 'listings' },
  'listing.price_drop':{ channels: ['inapp', 'webpush'], priority: 'low', category: 'listings' },
  'inquiry.created':   { channels: ['inapp', 'webpush', 'expo'], priority: 'high', category: 'listings' },
  'inquiry.replied':   { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'listings' },
  'viewing.requested': { channels: ['inapp', 'webpush', 'expo'], priority: 'high', category: 'listings' },
  'viewing.accepted':  { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'listings' },
  'viewing.declined':  { channels: ['inapp'], priority: 'normal', category: 'listings' },
  'viewing.rescheduled': { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'listings' },
  'booking.created':   { channels: ['inapp', 'webpush', 'expo'], priority: 'high', category: 'listings' },
  'booking.updated':   { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'listings' },
  // — messaging / reviews —
  'message.received': { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'messages' },
  'review.created':   { channels: ['inapp'], priority: 'low', category: 'listings' },
  // — money —
  'wallet.credited':  { channels: ['inapp'], priority: 'normal', category: 'payments' },
  'wallet.debited':   { channels: ['inapp'], priority: 'normal', category: 'payments' },
  'wallet.topup':     { channels: ['inapp', 'webpush'], priority: 'normal', category: 'payments' },
  'transfer.completed': { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'payments' },
  'payout.created':   { channels: ['inapp'], priority: 'normal', category: 'payments', roles: ['admin', 'accountant'] },
  'payout.completed': { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'payments' },
  // — identity —
  'kyc.updated': { channels: ['inapp', 'webpush', 'expo', 'email'], priority: 'high', category: 'kyc' },
  // — system / marketing —
  promo:      { channels: ['inapp'], priority: 'low', category: 'marketing' },
  broadcast:  { channels: ['inapp', 'webpush', 'expo'], priority: 'normal', category: 'system' },
  'system.announcement': { channels: ['inapp', 'webpush', 'expo'], priority: 'high', category: 'system' },
};

/** Merge admin overrides over defaults. Unknown events → null (caller drops). */
export function resolveRule(
  event: NotifyEvent,
  overrides?: Partial<RoutingRule> | null,
): (RoutingRule & { event: NotifyEvent }) | null {
  const base = DEFAULT_MATRIX[event];
  if (!base && !overrides) return null;
  return { event, ...(base as RoutingRule), ...(overrides ?? {}) };
}
