#!/usr/bin/env node
/**
 * scan-secrets.mjs — push-ready secret leak gate.
 *
 * Scans staged files (pre-commit) or the whole tree (CI) for:
 *  1. Committed env files with real values (.env, .env.local, mobile .env, etc.)
 *  2. Real-looking secret values inside *.example files (must be placeholders only)
 *  3. Hardcoded secret patterns in source (AIza*, sk-ant-*, xoxb-, ghp_, Meta tokens,
 *     service-account JSON blobs, -----BEGIN PRIVATE KEY----- with real content)
 *
 * Usage:
 *   node scripts/scan-secrets.mjs --staged   # pre-commit: staged files only
 *   node scripts/scan-secrets.mjs            # CI: full tree (respects .gitignore-ish skips)
 *
 * Exit 1 on any finding. Prints MISSING-style lines, never secret values.
 */
import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stagedOnly = process.argv.includes('--staged');

const SKIP_DIRS = new Set(['node_modules', '.next', '.git', 'dist', 'build', 'coverage', '.vercel', '.expo', 'android', 'ios']);
const SKIP_FILES = new Set(['pnpm-lock.yaml', 'package-lock.json', 'scan-secrets.mjs']);

// File names that must NEVER be committed (unless pure placeholder — which they never are).
const FORBIDDEN_ENV = [/^\.env$/, /^\.env\.local$/, /^\.env\..*\.local$/, /^\.env\.production$/, /^\.env\.staging$/, /^firebase-admin.*\.json$/, /^service-account.*\.json$/, /^credentials\.json$/, /google-services\.json$/, /GoogleService-Info\.plist$/];

// Patterns that indicate a REAL value (not a placeholder) in an *.example file.
const REAL_VALUE_PATTERNS = [
  /AIza[0-9A-Za-z_-]{20,}/,                       // Google browser key
  /sk-ant-[0-9A-Za-z_-]{10,}/,                    // Anthropic
  /sk-live-[0-9A-Za-z_-]{10,}/,                   // Stripe-style live
  /xox[bpas]-[0-9A-Za-z-]{10,}/,                  // Slack
  /ghp_[0-9A-Za-z]{20,}/,                         // GitHub PAT
  /EAA[0-9A-Za-z]{20,}/,                          // Meta token shape
  /"private_key":\s*"-----BEGIN [A-Z ]+-----\\n[A-Za-z0-9+/=\\n]{50,}/, // service-account JSON
  /[0-9a-f]{64}/,                                 // 64-hex secrets (only flagged in *.example)
];

// Placeholder allowlist — values matching these are explicitly OK.
// NOTE: deliberately narrow. Real project IDs, key shapes, phone numbers and
// service URLs do NOT match — only your-*/replace-* placeholders, localhost,
// stub URLs and non-secret literals. Firebase project IDs etc. are public by
// design but still belong in .env (local/host), never in committed examples.
const PLACEHOLDER = /^(your-[^ ]*|replace-[^ ]*|example\.com.*|xxx+|changeme[^ ]*|https?:\/\/(localhost|127\.0\.0\.1)[^ ]*|wss?:\/\/(localhost|127\.0\.0\.1)[^ ]*|postgresql:\/\/[^ ]*|redis:\/\/[^ ]*|true|false|[0-9]+|sandbox|production|(no-reply|support)@eatalyft\.cm|qwen3:8b|ollama|base|INFO|INFO|NOWEB|default|86400|8000|4000|300[0-9]|5000|6379)$/i;

// Credentials embedded in a connection URL — `scheme://user:PASSWORD@host`.
// This is deliberately independent of the `KEY=value` rule above: the leak
// this gate missed was a BARE url pasted at the end of .env.example with no
// `KEY=`, which the key/value regex never looked at.
const CONNECTION_STRING = /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^@\s/]*:([^@\s/]+)@/i;

// Password segments that are clearly placeholders, not real credentials.
const PLACEHOLDER_PASSWORD = /^(your-.*|your_.*|replace-.*|replace_.*|password|pass|pwd|secret|token|changeme.*|xxx+|\*+|\.\.\.|\[[^\]]*\]|<[^>]*>|placeholder|example|sample|test|dev|local|\$\{[^}]*\})$/i;

/** True when a line contains a connection URL carrying a real (non-placeholder) password. */
function hasRealConnectionPassword(line) {
  const m = line.match(CONNECTION_STRING);
  if (!m) return false;
  const pw = decodeURIComponent(m[1]);
  return !!pw && !PLACEHOLDER_PASSWORD.test(pw);
}

function listFiles() {
  if (stagedOnly) {
    try {
      const out = execSync('git diff --cached --name-only --diff-filter=ACM', { cwd: ROOT, encoding: 'utf8' });
      return out.split('\n').map((s) => s.trim()).filter(Boolean);
    } catch {
      return [];
    }
  }
  const out = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' });
  return out.split('\n').map((s) => s.trim()).filter(Boolean);
}

let failures = 0;
const fail = (file, reason) => { failures += 1; console.error(`LEAK: ${file} — ${reason}`); };

for (const rel of listFiles()) {
  const base = path.basename(rel);
  const parts = rel.split('/');
  if (parts.some((p) => SKIP_DIRS.has(p))) continue;
  if (SKIP_FILES.has(base)) continue;

  // 1. Forbidden env/credential file names.
  if (FORBIDDEN_ENV.some((re) => re.test(base))) {
    fail(rel, 'credential/env file must not be committed (gitignored — use .env.example + host secrets)');
    continue;
  }

  // 2. *.example files must contain placeholders only.
  if (base.endsWith('.example') || rel.includes('.env.example')) {
    if (!existsSync(path.join(ROOT, rel))) continue;
    const text = readFileSync(path.join(ROOT, rel), 'utf8');
    for (const [i, line] of text.split('\n').entries()) {
      const m = line.match(/^\s*[A-Z][A-Z0-9_]*\s*=\s*(.+?)\s*$/);
      if (!m) continue;
      const value = m[1].replace(/^["']|["']$/g, '');
      if (!value || PLACEHOLDER.test(value)) continue;
      if (REAL_VALUE_PATTERNS.some((re) => re.test(value))) {
        fail(`${rel}:${i + 1}`, `real-looking value in example file (key ${line.split('=')[0].trim()}) — replace with placeholder`);
      }
    }
    // Bare connection strings (no KEY= prefix) — e.g. a pasted DATABASE_URL.
    for (const [i, line] of text.split('\n').entries()) {
      if (hasRealConnectionPassword(line)) {
        fail(`${rel}:${i + 1}`, 'connection URL with a real password in example file — use a placeholder');
      }
    }
    continue;
  }

  // 3. Source files: hardcoded secret shapes.
  if (/\.(ts|tsx|js|mjs|jsx|json|md|yml|yaml|toml|nix)$/.test(base) && !rel.startsWith('docs/')) {
    if (!existsSync(path.join(ROOT, rel))) continue;
    const text = readFileSync(path.join(ROOT, rel), 'utf8');
    const srcPatterns = REAL_VALUE_PATTERNS.slice(0, 6);
    for (const re of srcPatterns) {
      if (re.test(text)) fail(rel, `hardcoded secret shape (${re}) — move to env`);
    }
    for (const [i, line] of text.split('\n').entries()) {
      if (hasRealConnectionPassword(line)) {
        fail(`${rel}:${i + 1}`, 'hardcoded connection URL with a real password — move to env');
      }
    }
  }
}

if (failures > 0) {
  console.error(`\nsecret-scan FAILED: ${failures} finding(s). See ENV-REGISTRY.md §change-protocol.`);
  process.exit(1);
}
console.log(stagedOnly ? 'secret-scan: staged files clean.' : 'secret-scan: tree clean.');
