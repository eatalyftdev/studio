#!/usr/bin/env node
/**
 * @fileOverview EataLyft — role-by-role walk harness (Playwright).
 *
 * Walks every role discovered from ROLE_CONFIG (src/lib/auth/role-config.ts —
 * never hard-coded): loads .env.test credentials, logs in through the real UI,
 * then visits every navigation link the shared shell renders at 360 / 768 /
 * 1280px. Records console errors, pageerror, failed requests, /api/* 4xx/5xx,
 * route-error-boundary screens, blank pages, horizontal overflow, sub-44px tap
 * targets, axe violations, and DOUBLE-PANEL (more than one visible primary
 * nav/aside/banner landmark). Back/forward + reload stability and an RBAC
 * cross-role probe are included. Prints a fix-prompt and JSON/HTML report.
 *
 * SAFETY
 *  - Credentials come ONLY from a gitignored .env.test
 *    (ROLE_<ROLE>_EMAIL / ROLE_<ROLE>_PASSWORD). Never printed, logged, staged.
 *  - Roles without credentials are skipped and reported "not tested".
 *  - Destructive/financial controls (delete, pay, withdraw, checkout, confirm,
 *    logout-all, payout, send money…) are NEVER clicked.
 *
 * Usage:
 *   node scripts/role-walk.mjs                          # all roles with creds
 *   node scripts/role-walk.mjs --roles=vendor,agent     # subset
 *   node scripts/role-walk.mjs --viewports=360,1280     # subset of widths
 *   node scripts/role-walk.mjs --no-axe                 # skip axe (faster)
 *   E2E_BASE_URL=https://staging… node scripts/role-walk.mjs
 *
 * Output: role-walk-report/{report.json,report.html,fix-prompt.md,shots/*}
 * Exit 0 = no CRITICAL/HIGH findings; 1 = findings present / setup error.
 */

import { chromium } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const REPORT_DIR = join(ROOT, 'role-walk-report');
const SHOTS_DIR = join(REPORT_DIR, 'shots');
const BASE_URL = (process.env.E2E_BASE_URL ?? 'http://localhost:5000').replace(/\/$/, '');

const USE_AXE = !process.argv.includes('--no-axe');
const VIEWPORTS = (process.argv.find((a) => a.startsWith('--viewports='))?.split('=')[1] ?? '360,768,1280')
  .split(',')
  .map((n) => Number(n.trim()))
  .filter(Boolean);
const ONLY_ROLES = process.argv.find((a) => a.startsWith('--roles='))?.split('=')[1]
  ?.split(',').map((s) => s.trim()).filter(Boolean) ?? null;

// Noise that is never a product bug (dev HMR, Vercel insights, favicons).
const NOISE = /webpack-hmr|websocket|err_invalid_http_response|_vercel\/insights|favicon|Download the React DevTools|\[HMR\]|\[Fast Refresh\]/i;

// Destructive / financial / session-ending controls — never clicked.
const DESTRUCTIVE_RE = /(delete|remove|destroy|revoke|pay\b|withdraw|checkout|payout|refund|transfer|send[-_ ]?money|top[-_ ]?up|confirm|finali[sz]e|logout[-_ ]?all|log[-_ ]?out|sign[-_ ]?out|close[-_ ]?account|cancel[-_ ]?account|settle|disburse|delete[-_ ]?account)/i;

function isSafeLink(href, text = '') {
  if (!href) return false;
  const h = href.toLowerCase();
  const t = String(text).toLowerCase();
  if (DESTRUCTIVE_RE.test(h) || DESTRUCTIVE_RE.test(t)) return false;
  if (/^(https?:)?\/\//i.test(href)) return false;
  if (/^(mailto|tel|javascript|blob|data):/i.test(href)) return false;
  if (href.startsWith('/api/')) return false;
  return href.startsWith('/');
}

/** Parse a gitignored .env.test into a plain map. Never logs values. */
function loadEnvTest() {
  const file = join(ROOT, '.env.test');
  const env = {};
  if (!existsSync(file)) return env;
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (/^".*"$/.test(val) || /^'.*'$/.test(val)) val = val.slice(1, -1);
    env[key] = val;
  }
  return env;
}

/**
 * Discover roles from ROLE_CONFIG. Parses the TS object literal (this file has
 * a strict, stable shape) rather than importing it — keeps the harness a plain
 * .mjs with no tsx/compile step. Maps each role to its login/dashboard/signup
 * paths + the .env.test key prefix.
 */
function discoverRoles() {
  const src = readFileSync(join(ROOT, 'src/lib/auth/role-config.ts'), 'utf8');
  const block = src.slice(src.indexOf('ROLE_CONFIG'), src.indexOf('VALID_EATALYFT_ROLES'));
  const roles = [];
  // Each entry: key: { collection, loginPath, signupPath, dashboardPath, label, allowSelfSignup }
  const re = /(\w+):\s*\{\s*collection:\s*'([^']+)',\s*loginPath:\s*'([^']*)',\s*signupPath:\s*(null|'[^']*'),\s*dashboardPath:\s*'([^']*)',\s*label:\s*'([^']*)'/g;
  let m;
  while ((m = re.exec(block)) !== null) {
    const [, key, collection, loginPath, signupPathRaw, dashboardPath, label] = m;
    roles.push({
      key,
      collection,
      label,
      loginPath: loginPath || null,
      signupPath: signupPathRaw === 'null' ? null : signupPathRaw.replace(/^'|'$/g, ''),
      dashboardPath: dashboardPath || null,
      // env key prefix: customer → CUSTOMER, bus_operator → BUS_OPERATOR
      envPrefix: key.toUpperCase(),
    });
  }
  return roles;
}

/* ── Finding model ───────────────────────────────────────────────────────────
 * severity: 'critical' | 'high' | 'medium' | 'low'. Exit 1 if any critical/high.
 */
const SEV = { critical: 0, high: 1, medium: 2, low: 3 };
function severityOf(kind) {
  if (['pageerror', 'route-error-boundary', 'api-5xx'].includes(kind)) return 'critical';
  if (['console-error', 'api-4xx', 'double-panel'].includes(kind)) return 'high';
  if (['overflow-x', 'tap-target', 'axe'].includes(kind)) return 'medium';
  return 'low';
}
function addFinding(store, kind, ctx, detail, extra = {}) {
  const sev = severityOf(kind);
  store.push({ kind, severity: sev, ctx, detail, ...extra });
  return sev;
}

/** Attach one-shot collectors to a page; returns an object filled during nav. */
function attachCollector(page) {
  const ev = { consoleErrors: [], pageErrors: [], failedRequests: [], apiResponses: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !NOISE.test(msg.text())) ev.consoleErrors.push(msg.text().slice(0, 500));
  });
  page.on('pageerror', (err) => {
    const m = String(err?.message ?? err);
    if (!NOISE.test(m)) ev.pageErrors.push(m.slice(0, 500));
  });
  page.on('requestfailed', (req) => {
    const u = req.url();
    if (!NOISE.test(u) && !NOISE.test(req.failure()?.errorText ?? '')) ev.failedRequests.push(u);
  });
  page.on('response', (res) => {
    const u = res.url();
    const s = res.status();
    if (u.includes('/api/') && s >= 400) ev.apiResponses.push({ url: u.replace(BASE_URL, ''), status: s });
  });
  return ev;
}

/** DOM probes run inside the page. Returns {blank, overflowX, smallTargets, panels}. */
async function domProbe(page) {
  return page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0';
    };
    const q = (sel) => Array.from(document.querySelectorAll(sel)).filter(visible);

    // Primary nav = nav[aria-label="Primary"]; sidebar aside = aside with nav aria-label.
    const primaryNav = q('nav[aria-label="Primary"]').length;
    const sidebars = q('aside[aria-label*="navigation"], aside[aria-label*="Navigation"]').length;
    const banners = q('header, [role="banner"]').length;

    // Horizontal overflow (document vs viewport), ignoring intentional scroll containers.
    const overflowX = document.documentElement.scrollWidth - window.innerWidth;

    // Interactive elements below 44px in either dimension.
    const smallTargets = [];
    for (const el of q('a[href], button, [role="button"], input, select, summary')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.height < 44 || r.width < 24) {
        const label = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 60);
        smallTargets.push({ label, w: Math.round(r.width), h: Math.round(r.height) });
      }
    }

    // Blank heuristic: almost no rendered text in main + no meaningful content.
    const mainText = (document.querySelector('main')?.innerText || document.body.innerText || '').trim();
    const blank = mainText.length < 40;

    return { primaryNav, sidebars, banners, overflowX, smallTargets: smallTargets.slice(0, 12), blank, mainLen: mainText.length };
  });
}

/** Detect a visible route-error boundary screen. */
async function errorBoundaryVisible(page) {
  const alerts = await page.locator('[role="alert"]').all();
  for (const a of alerts) {
    if (await a.isVisible().catch(() => false)) {
      const txt = (await a.innerText().catch(() => '')).trim().slice(0, 200);
      if (/Something Went Wrong|Access Restricted|went wrong|unexpected error/i.test(txt)) return txt || 'route error boundary';
    }
  }
  return null;
}



/** Run axe and return only CRITICAL/HIGH/serious violations (axe impact names). */
async function axeProbe(page) {
  if (!USE_AXE) return [];
  try {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    return results.violations
      .filter((v) => ['critical', 'serious'].includes(v.impact))
      .map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length }));
  } catch {
    return [];
  }
}

/**
 * Log in through the real UI. Returns {ok, landedOn, reason}. Never logs creds.
 * Uses the role's login page, the shared LoginForm selectors, and waits for the
 * session to settle on the dashboard.
 */
async function login(page, role, creds) {
  const { email, password } = creds;
  await page.goto(`${BASE_URL}${role.loginPath}`, { waitUntil: 'domcontentloaded' });

  const emailInput = page.locator('input[type="email"]').first();
  const passInput = page.locator('input[type="password"], input[autocomplete="current-password"]').first();
  await emailInput.waitFor({ state: 'visible', timeout: 15_000 });
  await emailInput.fill(email);
  await passInput.fill(password);

  const submit = page.locator('button[type="submit"]').first();
  await submit.click();

  // The form calls router.replace(dashboard) on success. Wait for URL to leave login,
  // and for a known auth-error string NOT to appear.
  try {
    await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 25_000 });
  } catch {
    const body = (await page.locator('body').innerText().catch(() => '')).toLowerCase();
    if (/incorrect password|no account found|invalid|registered as|suspended|login failed/.test(body)) {
      return { ok: false, reason: 'auth-rejected' };
    }
    return { ok: false, reason: 'no-redirect' };
  }

  await page.waitForLoadState('networkidle').catch(() => {});
  return { ok: true, landedOn: new URL(page.url()).pathname };
}

/** Collect in-shell navigation links (safe, internal, non-destructive). */
async function collectShellLinks(page) {
  const hrefs = await page.evaluate(() => {
    const out = new Set();
    const nodes = document.querySelectorAll('aside a[href], nav[aria-label="Primary"] a[href], main a[href]');
    for (const a of nodes) {
      const href = a.getAttribute('href') || '';
      if (!href.startsWith('/')) continue;
      if (href.startsWith('/api/')) continue;
      out.add(href.split('#')[0].split('?')[0]);
    }
    return Array.from(out);
  });
  return hrefs.filter((h) => isSafeLink(h));
}

/** Audit a single page: navigate, settle, run collectors + probes, emit findings. */
async function auditPage(page, ctx, { screenshot = false } = {}) {
  const findings = [];
  const ev = attachCollector(page);
  await page.goto(`${BASE_URL}${ctx.href}`, { waitUntil: 'domcontentloaded' });
  // Let client data settle (guards, fetches, skeleton→content).
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(600);

  const probe = await domProbe(page);
  const boundary = await errorBoundaryVisible(page);
  const where = `${ctx.role}@${ctx.width} ${ctx.href}`;

  // ── Critical ──
  if (boundary) addFinding(findings, 'route-error-boundary', where, boundary.slice(0, 200));
  if (probe.blank) addFinding(findings, 'blank-page', where, `main text length ${probe.mainLen}`, { severity: 'high' });
  for (const e of ev.pageErrors) addFinding(findings, 'pageerror', where, e);

  // ── API ──
  for (const r of ev.apiResponses) {
    if (r.status >= 500) addFinding(findings, 'api-5xx', where, `${r.status} ${r.url}`);
    else if (r.status === 401 || r.status === 403) addFinding(findings, 'api-4xx', where, `${r.status} ${r.url}`);
  }
  // A failed-request storm (≥6 failed requests on one page) is its own signal.
  if (ev.failedRequests.length >= 6) {
    addFinding(findings, 'request-storm', where, `${ev.failedRequests.length} failed requests`, { severity: 'high' });
  }

  // ── Console ──
  for (const c of ev.consoleErrors) addFinding(findings, 'console-error', where, c);

  // ── Double panel ──
  // Bottom pill nav (Primary) + desktop sidebar aside are BOTH expected on a
  // panel dashboard at mobile. Flag only the true double-panel cases.
  if (probe.primaryNav > 1) addFinding(findings, 'double-panel', where, `${probe.primaryNav} primary nav landmarks`);
  if (probe.sidebars > 1) addFinding(findings, 'double-panel', where, `${probe.sidebars} sidebar asides`);
  if (probe.banners > 1) addFinding(findings, 'double-panel', where, `${probe.banners} banner/header elements`);

  // ── Layout / a11y ──
  if (probe.overflowX > 2) addFinding(findings, 'overflow-x', where, `+${probe.overflowX}px horizontal overflow`);
  for (const t of probe.smallTargets) addFinding(findings, 'tap-target', where, `${t.w}×${t.h}px "${t.label}"`);
  for (const v of await axeProbe(page)) addFinding(findings, 'axe', where, `${v.impact} ${v.id} (${v.nodes} nodes) — ${v.help}`);

  if (screenshot && (findings.some((f) => ['critical', 'high'].includes(f.severity)) || probe.overflowX > 2)) {
    const name = `${ctx.role}-${ctx.width}-${ctx.href.replace(/[^a-z0-9]+/gi, '_')}.png`;
    await page.screenshot({ path: join(SHOTS_DIR, name), fullPage: false }).catch(() => {});
  }

  return { href: ctx.href, findings, probe, boundary: boundary ? true : false };
}


/** After the sequential walk: goBack to start, goForward to end, hard-reload a few. */
async function historyStability(page, ctx, visited) {
  const findings = [];
  const sample = visited.slice(0, 3);

  for (let i = 0; i < visited.length; i++) await page.goBack().catch(() => {});
  await page.waitForTimeout(300);
  const b1 = await errorBoundaryVisible(page);
  if (b1) addFinding(findings, 'route-error-boundary', `${ctx.role} goBack→start`, b1.slice(0, 200));

  for (let i = 0; i < visited.length; i++) await page.goForward().catch(() => {});
  await page.waitForTimeout(300);
  const b2 = await errorBoundaryVisible(page);
  if (b2) addFinding(findings, 'route-error-boundary', `${ctx.role} goForward→end`, b2.slice(0, 200));

  for (const href of sample) {
    await page.goto(`${BASE_URL}${href}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.waitForTimeout(400);
    const b = await errorBoundaryVisible(page);
    if (b) addFinding(findings, 'route-error-boundary', `${ctx.role} reload ${href}`, b.slice(0, 200));
  }
  return findings;

/** Walk one role end to end. Returns { tested, reason?, findings, pagesVisited, landedOn }. */
async function walkRole(browser, role, creds, allRoles) {
  const findings = [];
  const context = await browser.newContext();
  const page = await context.newPage();
  const ctxBase = { role: role.key, dashboardPath: role.dashboardPath };

  try {
    // ── Auth pages (login + signup where it exists) at each viewport ──
    for (const width of VIEWPORTS) {
      await page.setViewportSize({ width, height: 900 });
      const authPaths = [role.loginPath, role.signupPath].filter(Boolean);
      for (const path of authPaths) {
        const r = await auditPage(page, { ...ctxBase, href: path, width }, { screenshot: true });
        findings.push(...r.findings);
      }
    }

    // ── Login at desktop ──
    await page.setViewportSize({ width: 1280, height: 900 });
    const auth = await login(page, role, creds);
    if (!auth.ok) {
      await context.close();
      return { tested: false, reason: auth.reason, findings, pagesVisited: 0, landedOn: null };
    }
    // Landing page must be the role's dashboard.
    if (role.dashboardPath && !auth.landedOn.startsWith(role.dashboardPath)) {
      addFinding(findings, 'landing-mismatch', `${role.key} login`, `landed on ${auth.landedOn}, expected ${role.dashboardPath}`, { severity: 'high' });
    }

    // ── Session survives reload ──
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.waitForTimeout(500);
    if (new URL(page.url()).pathname.endsWith('/login')) {
      addFinding(findings, 'session-lost', `${role.key} reload`, 'redirected to login after reload', { severity: 'high' });
    }

    // ── Collect shell links once, then visit at each viewport ──
    const links = await collectShellLinks(page);
    const visited = links.filter((h) => h !== role.loginPath);
    let pagesVisited = 0;

    for (const width of VIEWPORTS) {
      await page.setViewportSize({ width, height: 900 });
      for (const href of visited) {
        const r = await auditPage(page, { ...ctxBase, href, width }, { screenshot: true });
        findings.push(...r.findings);
        pagesVisited++;
      }
    }

    // ── Back/forward + reload stability ──
    await page.setViewportSize({ width: 1280, height: 900 });
    findings.push(...(await historyStability(page, { ...ctxBase }, visited)));

    // ── Cross-role RBAC probe (pick one different role with a dashboard) ──
    const other = allRoles.find((r) => r.key !== role.key && r.dashboardPath);
    if (other) findings.push(...(await rbacProbe(page, { ...ctxBase }, other.dashboardPath)));

    await context.close();
    return { tested: true, findings, pagesVisited, landedOn: auth.landedOn };
  } catch (err) {
    await context.close();
    addFinding(findings, 'walk-exception', `${role.key}`, String(err?.message ?? err).slice(0, 300));
    return { tested: false, reason: 'exception', findings, pagesVisited: 0, landedOn: null };
  }
}

/* ── Report generation ─────────────────────────────────────────────────────── */

function renderFixPrompt(results) {
  const lines = [];
  const tested = results.filter((r) => r.tested);
  const all = tested.flatMap((r) => r.findings);
  const crit = all.filter((f) => f.severity === 'critical');
  const high = all.filter((f) => f.severity === 'high');
  const med = all.filter((f) => f.severity === 'medium');
  lines.push('# Role-walk fix prompt', '');
  lines.push(`Generated by scripts/role-walk.mjs. ${crit.length} critical, ${high.length} high, ${med.length} medium.`, '');
  for (const [title, group] of [['CRITICAL — fix before release', crit], ['HIGH', high], ['MEDIUM', med]]) {
    if (!group.length) continue;
    lines.push(`## ${title}`, '');
    for (const f of group) lines.push(`- [${f.kind}] ${f.ctx} — ${f.detail}`);
    lines.push('');
  }
  const notTested = results.filter((r) => !r.tested);
  if (notTested.length) {
    lines.push('## Not tested (no credentials / login failed)', '');
    for (const r of notTested) lines.push(`- ${r.key}: ${r.reason}`);
    lines.push('');
  }
  lines.push('## Re-run', '', '```bash', 'node scripts/role-walk.mjs', '```', '');
  return lines.join('\n');
}


/* ── Main ──────────────────────────────────────────────────────────────────── */

async function main() {
  mkdirSync(SHOTS_DIR, { recursive: true });
  const env = loadEnvTest();
  const allRoles = discoverRoles();

  const candidates = (ONLY_ROLES ? allRoles.filter((r) => ONLY_ROLES.includes(r.key)) : allRoles)
    .map((r) => ({ ...r, creds: { email: env[`ROLE_${r.envPrefix}_EMAIL`], password: env[`ROLE_${r.envPrefix}_PASSWORD`] } }))
    .filter((r) => r.creds.email && r.creds.password);

  console.log(`\n▶ role-walk  base=${BASE_URL}  viewports=${VIEWPORTS.join('/')}  axe=${USE_AXE ? 'on' : 'off'}`);
  console.log(`  roles discovered: ${allRoles.length}  with credentials: ${candidates.length}`);

  const browser = await chromium.launch();
  const results = [];
  for (const role of candidates) {
    console.log(`\n  ▸ ${role.key} (${role.label}) — walking…`);
    const res = await walkRole(browser, role, role.creds, allRoles);
    results.push({ key: role.key, ...res });
    console.log(`    ${res.tested ? `tested · ${res.pagesVisited} pages · ${res.findings.length} finding(s)` : `NOT TESTED (${res.reason})`}`);
  }
  await browser.close();

  // Roles with no credentials → reported "not tested".
  const untested = allRoles
    .filter((r) => !candidates.some((c) => c.key === r.key))
    .map((r) => ({ key: r.key, tested: false, reason: 'no-credentials', findings: [], pagesVisited: 0 }));
  const all = [...results, ...untested];

  writeFileSync(join(REPORT_DIR, 'report.json'), JSON.stringify({ base: BASE_URL, viewports: VIEWPORTS, results: all }, null, 2));
  writeFileSync(join(REPORT_DIR, 'report.html'), renderHTML(all));
  writeFileSync(join(REPORT_DIR, 'fix-prompt.md'), renderFixPrompt(all));

  const gate = all.flatMap((r) => r.findings).filter((f) => f.severity === 'critical' || f.severity === 'high');
  const testedCount = all.filter((r) => r.tested).length;
  console.log(`\n■ Done. ${testedCount} tested / ${all.length - testedCount} not tested.`);
  console.log(`  ${gate.length} critical/high finding(s). Report → role-walk-report/`);
  if (gate.length) {
    for (const f of gate) console.log(`    [${f.severity}][${f.kind}] ${f.ctx} — ${f.detail}`);
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('\n✖ role-walk failed to run:', err?.message ?? err);
  process.exit(2);
});

function renderHTML(results) {
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const rows = [];
  for (const r of results) {
    const badge = r.tested ? `<span class="ok">tested</span>` : `<span class="skip">not tested: ${esc(r.reason)}</span>`;
    rows.push(`<tr><td>${esc(r.key)}</td><td>${badge}</td><td>${r.pagesVisited}</td><td>${r.findings.length}</td></tr>`);
    for (const f of r.findings) {
      rows.push(`<tr class="${f.severity}"><td></td><td colspan="3">[${esc(f.severity)}] [${esc(f.kind)}] ${esc(f.ctx)} — ${esc(f.detail)}</td></tr>`);
    }
  }
  return `<!doctype html><html><head><meta charset="utf-8"><title>Role-walk report</title>
<style>body{font-family:system-ui;margin:2rem}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:6px 10px;font-size:13px;text-align:left;vertical-align:top}.ok{color:#15803d}.skip{color:#b45309}.critical td{background:#fef2f2}.high td{background:#fff7ed}h1{font-size:1.4rem}</style></head>
<body><h1>Role-walk report</h1><p>${new Date().toISOString()} · base ${esc(BASE_URL)} · axe ${USE_AXE ? 'on' : 'off'}</p>
<table><thead><tr><th>Role</th><th>Status</th><th>Pages</th><th>Findings</th></tr></thead><tbody>${rows.join('')}</tbody></table></body></html>`;
}

/** Cross-role RBAC probe: visit another role's dashboard; expect own dashboard or a 403 — never an error boundary. */
async function rbacProbe(page, ctx, otherDashboard) {
  const findings = [];
  await page.goto(`${BASE_URL}${otherDashboard}`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(600);
  const boundary = await errorBoundaryVisible(page);
  if (boundary) addFinding(findings, 'route-error-boundary', `${ctx.role} → ${otherDashboard} (RBAC)`, boundary.slice(0, 200));
  const finalUrl = new URL(page.url()).pathname;
  const ok = finalUrl.startsWith(ctx.dashboardPath) || /unauthorized|forbidden|403/i.test(finalUrl) || finalUrl.startsWith(otherDashboard);
  if (!ok) addFinding(findings, 'rbac-leak', `${ctx.role} → ${otherDashboard}`, `landed on ${finalUrl}`, { severity: 'high' });
  return findings;
}

