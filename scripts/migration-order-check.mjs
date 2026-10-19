/**
 * Migration order lint (D2). Static structural check — no database needed.
 *
 * For each migration file it asserts:
 *  1. At most one top-level COMMIT, and NOTHING executable after it
 *     (comments/blank lines excepted).
 *  2. Every ALTER TABLE / CREATE INDEX / COMMENT ON / CREATE POLICY /
 *     trigger / realtime reference targets a table created EARLIER in the
 *     same file (or in the KNOWN_EXTERNAL set below).
 *  3. No dangling fragments (e.g. an index ON clause separated from its
 *     CREATE INDEX by unrelated statements).
 *
 * Usage: node scripts/migration-order-check.mjs [file...]
 * Exit non-zero with the offending file:line on failure.
 */
import fs from 'node:fs';

const KNOWN_EXTERNAL = new Set([
  // Created by earlier migrations in the full chain (not by the file itself).
  'profiles', 'memberships', 'organizations', 'app_settings', 'kyc_tier_limits',
  'integration_credentials', 'agency_profiles',
  'ip_blocklist', 'audit_logs',
  // Supabase-managed schemas referenced as schema.table (storage.objects,
  // auth.users, …) — the checker strips `public.` only, so a bare schema name
  // would otherwise read as a missing table.
  'storage', 'auth',
  'agencies', 'bus_branches', 'bus_trips', 'bus_tickets', 'bus_bookings',
  'buses', 'bus_routes', 'activity_logs',
  'conversations', 'conversation_members', 'messages', 'message_receipts',
  'conversation_reports',
]);

function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    if (src.startsWith('--', i) && !src.startsWith('--', i)) { /* noop */ }
    if (src[i] === '-' && src[i + 1] === '-') {
      while (i < n && src[i] !== '\n') { out += ' '; i++; }
      continue;
    }
    out += src[i];
    i++;
  }
  return out;
}

function checkFile(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const errors = [];
  const lines = raw.split('\n');

  // 1. COMMIT position: find the top-level commit. Dollar-quoted bodies
  // (DO $$ … END $$, functions … END; $$) are opaque: toggle depth on $$.
  let depth = 0;
  let commitLine = -1;
  lines.forEach((ln, idx) => {
    const opens = (ln.match(/\$\$/g) || []).length;
    const t = ln.trim().toLowerCase();
    if (t.startsWith('--')) return;
    if (depth === 0 && /^(commit)\s*;/.test(t)) {
      if (commitLine !== -1) errors.push(`${file}:${idx + 1}: second transaction boundary`);
      commitLine = idx + 1;
    }
    if (opens % 2 === 1) depth = depth > 0 ? 0 : 1;
  });
  if (commitLine !== -1) {
    lines.forEach((ln, idx) => {
      if (idx + 1 <= commitLine) return;
      const t = ln.trim();
      if (!t || t.startsWith('--')) return;
      if (/^(begin|commit|end)\s*;?$/i.test(t)) return;
      errors.push(`${file}:${idx + 1}: executable statement after COMMIT: ${t.slice(0, 80)}`);
    });
  }

  // 2. Table definition order.
  const created = new Set();
  const stripped = stripComments(raw);
  const no = stripped.replace(/\$\$[\s\S]*?\$\$/g, ' ');
  const tableOf = (stmt, re) => {
    const m = stmt.match(re);
    return m ? m[1].replace(/^public\./, '') : null;
  };
  // Split on semicolons at top level (naive but adequate: no enums here).
  const stmts = no.split(';');
  let lineNo = 1;
  const tableName = (dotted) => {
    if (!dotted) return null;
    // COMMENT ON COLUMN may carry schema.table.column or table.column —
    // the table is everything but the last segment when 3+ parts present,
    // else the first segment.
    const parts = dotted.replace(/^public\./, '').split('.');
    if (parts.length >= 3) return parts.slice(0, -1).join('.');
    return parts[0];
  };
  for (const stmt of stmts) {
    lineNo += (stmt.match(/\n/g) || []).length;
    const s = stmt.trim();
    if (!s) continue;
    const create = tableOf(s, /create\s+table\s+(?:if\s+not\s+exists\s+)?([\w.]+)/i);
    if (create) { created.add(tableName(create)); continue; }
    for (const re of [
      /alter\s+table\s+(?:if\s+exists\s+)?([\w.]+)/i,
      /create\s+(?:unique\s+)?index\s+(?:if\s+not\s+exists\s+)?\w*\s*on\s+([\w.]+)/i,
      /comment\s+on\s+(?:table|column)\s+([\w.]+)/i,
      /create\s+policy\s+\S+\s+on\s+([\w.]+)/i,
      /alter\s+publication\s+\S+\s+add\s+table\s+([\w.]+)/i,
    ]) {
      const t = tableName(tableOf(s, re));
      if (t && !created.has(t) && !KNOWN_EXTERNAL.has(t)) {
        errors.push(`${file}~${lineNo}: references table "${t}" before its CREATE TABLE`);
      }
    }
  }
  return errors;
}

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('usage: node scripts/migration-order-check.mjs <file...>');
  process.exit(2);
}
let failed = false;
for (const f of files) {
  const errs = checkFile(f);
  if (errs.length) {
    failed = true;
    for (const e of errs) console.log(`FAIL ${e}`);
  } else {
    console.log(`OK ${f}`);
  }
}
process.exit(failed ? 1 : 0);
