/**
 * Request-shape validation for manifest routes (ITEM 6). Keeps path segments
 * URL-safe before they reach Firestore/Supabase, so a malformed id fails as
 * a 400 instead of a query error.
 */

/** Firestore doc ids and Supabase uuids are both URL-safe; cap length too. */
export function isValidId(segment: unknown): segment is string {
  return typeof segment === 'string' && segment.length > 0 && segment.length <= 128 && /^[A-Za-z0-9_-]+$/.test(segment);
}
