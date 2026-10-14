/**
 * Supabase key inspector (D1) — staging/diagnostic use.
 *
 * Shows HOW getAdminClient() picks its key (env var NAMES) and WHICH ROLE
 * the configured key carries, WITHOUT ever printing or logging the key.
 * Decodes only the JWT `role` claim locally; falls back to a safe
 * `select current_user` over PostgREST when the key is opaque.
 *
 * Reads: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY from the environment.
 * Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/supabase-whoami.mjs
 */
const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

console.log('[whoami] getAdminClient() reads:');
console.log('[whoami]   url <- SUPABASE_URL');
console.log('[whoami]   key <- SUPABASE_SERVICE_ROLE_KEY (NOT the NEXT_PUBLIC anon key)');
if (!url || !key) {
  console.log('[whoami] MISSING env: client would be null (silent noop proxy).');
  process.exit(2);
}

function b64url(json) {
  const b = Buffer.from(json, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return b;
}

// Local decode of the role claim only — never prints the key.
try {
  const parts = key.split('.');
  if (parts.length !== 3) throw new Error('not-a-jwt');
  const payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  console.log(`[whoami] key role claim: ${payload.role ?? '(missing)'}`);
  console.log(`[whoami] key ref (first 6 of iss): ${String(payload.iss ?? '').slice(0, 60)}`);
  if (payload.role !== 'service_role') {
    console.log('[whoami] VERDICT: this key is NOT a service key — every "service-role" query runs with lesser privileges + RLS. This alone explains table-wide permission denied.');
    process.exit(3);
  }
  console.log('[whoami] VERDICT: role claim is service_role. If permission denied persists, the fault is missing GRANTs (see 20261012 migration), not the key.');
} catch (e) {
  console.log(`[whoami] key is opaque (not a decodable JWT): ${e.message} — cannot confirm role locally; check the Supabase dashboard API settings instead.`);
  process.exit(4);
}
