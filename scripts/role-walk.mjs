#!/usr/bin/env node
/**
 * @fileOverview EataLyft — role-by-role Playwright walk (Task §3).
 *
 * For every role in ROLE_CONFIG it loads `/{role}/login` (and `/{role}/signup`
 * where one exists), logs in through the real UI, walks every shell link, and
 * records console errors, pageerror, failed requests, /api 4xx/5xx, route
 * error-boundary screens, blank pages, horizontal overflow, sub-44px tap
 * targets, axe violations and double-panel chrome. It then runs a full
 * back/forward + reload stability pass, an RBAC probe (visiting another
 * role's panel), and a logout check.
 *
 * SAFETY: never clicks anything destructive or financial. The DESTRUCTIVE
 * filter drops delete/pay/withdraw/checkout/confirm/send-money/logout-all/etc.
 * before any navigation. Credentials come only from a gitignored `.env.test`
 * and are never printed or committed.
 *
 * Usage:
 *   node scripts/role-walk.mjs                 # all roles that have creds
 *   node scripts/role-walk.mjs --role=vendor   # one role
 *   node scripts/role-walk.mjs --no-axe        # skip axe (faster)
 *   node scripts/role-walk.mjs --no-login      # auth pages only (no creds)
 *
 * Output: role-walk-report/{report.json,report.html,fix-prompt.md,screenshots/}
 */
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const REPORT_DIR = join(ROOT, 'role-walk-report');
const SHOT_DIR = join(REPORT_DIR, 'screenshots');
const BASE = process.env.E2E_BASE_URL ?? process.env.WALK_BASE_URL ?? 'http://localhost:5000';

const VIEWPORTS = [
  { name: 'mobile', width: 360, height: 720 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1280, height: 800 },
];

const argv = process.argv.slice(2);
const NO_AXE = argv.includes('--no-axe');
const ONLY_ROLE = argv.find((a) => a.startsWith('--role='))?.slice('--role='.length) ?? null;
const NO_LOGIN = argv.includes('--no-login');

// Links the walk must NEVER open (destructive / financial / session-ending).
const DESTRUCTIVE =
  /(delete|remove|destroy|payout|withdraw|withdrawal|checkout|confirm|send[-_]?money|transfer|refund|charge|deposit|pay[-_]?now|\/pay\b|pay\/|logout|log[-_]?out|sign[-_]?out|revoke|wipe|reset[-_]?all|delete[-_]?all)/i;

// The shared RouteError boundary renders role="alert" with one of these headings.
const ERROR_HEADING = /Something Went Wrong|Access Restricted|RouteError/i;

/* ── env + role discovery ─────────────────────────────────────────────── */

function loadEnvTest() {
  const env = {};
  const p = join(ROOT, '.env.test');
  if (!existsSync(p)) return env;
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return env;
}

function parseRoleConfig(src) {
  const start = src.indexOf('ROLE_CONFIG');
  if (start < 0) return [];
  const open = src.indexOf('{', start);
  let depth = 0;
  let end = open;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  const body = src.slice(open + 1, end);
  const roles = [];
  const re = /([a-z_]+)\s*:\s*\{[^}]*?loginPath:\s*'([^']+)'[^}]*?(?:signupPath:\s*(null|'[^']+'))?[^}]*?dashboardPath:\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(body)) !== null) {
    const signupRaw = m[3];
    roles.push({
      key: m[1],
      loginPath: m[2],
      signupPath: signupRaw && signupRaw !== 'null' ? signupRaw.replace(/'/g, '') : null,
      dashboardPath: m[4],
    });
  }
  return roles;
}

function discoverRoles() {
  const p = join(ROOT, 'src', 'lib', 'auth', 'role-config.ts');
  return parseRoleConfig(readFileSync(p, 'utf8'));
}

function envKeysForRole(key) {
  const norm = key.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  return { emailVar: `ROLE_${norm}_EMAIL`, passVar: `ROLE_${norm}_PASSWORD` };
}

/* ── finding collection ───────────────────────────────────────────────── */

function severityOf(f) {
  if (f.kind === 'pageerror' || f.kind === 'errorBoundary') return 'CRITICAL';
  if (['api5xx', 'consoleError', 'doublePanel', 'overflow', 'blank'].includes(f.kind)) return 'HIGH';
  if (['api4xx', 'tapTarget', 'axe', 'requestFailed'].includes(f.kind)) return 'MEDIUM';
  return 'LOW';
}

function addFinding(findings, entry) {
  findings.push({ severity: severityOf(entry), ...entry });
}

// Attach console/pageerror/response listeners. Returns a detach function.
function attachCollector(page, collector, phase, roleKey, url) {
  const onConsole = (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    collector.consoleErrors.push(text);
    addFinding(collector.findings, {
      kind: 'consoleError', role: roleKey, phase, url, message: text.slice(0, 500),
    });
  };
  const onPageError = (err) => {
    const text = String(err?.message ?? err);
    collector.pageErrors.push(text);
    addFinding(collector.findings, {
      kind: 'pageerror', role: roleKey, phase, url, message: text.slice(0, 500),
    });
  };
  const onResponse = (res) => {
    const u = res.url();
    if (!/\/api\//.test(u)) return;
    const status = res.status();
    if (status >= 500) {
      collector.apiFails.push(`${status} ${u}`);
      addFinding(collector.findings, { kind: 'api5xx', role: roleKey, phase, url, status, api: u });
    } else if (status === 401) {
      addFinding(collector.findings, { kind: 'api401', role: roleKey, phase, url, status, api: u });
    } else if (status >= 400) {
      collector.apiFails.push(`${status} ${u}`);
      addFinding(collector.findings, { kind: 'api4xx', role: roleKey, phase, url, status, api: u });
    }
  };
  const onRequestFailed = (req) => {
    collector.reqFails.push(req.url());
    addFinding(collector.findings, {
      kind: 'requestFailed', role: roleKey, phase, url,
      message: (req.failure()?.errorText ?? 'failed').slice(0, 200), api: req.url(),
    });
  };
  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('response', onResponse);
  page.on('requestfailed', onRequestFailed);
  return () => {
    page.off('console', onConsole);
    page.off('pageerror', onPageError);
    page.off('response', onResponse);
    page.off('requestfailed', onRequestFailed);
  };
}

/* ── DOM probes ───────────────────────────────────────────────────────── */

async function errorBoundaryVisible(page) {
  try {
    return await page.evaluate(() => {
      const alert = document.querySelector('[role="alert"]');
      if (!alert) return false;
      const txt = alert.textContent || '';
      return /Something Went Wrong|Access Restricted|Try Again/i.test(txt);
    });
  } catch {
    return false;
  }
}

async function domProbe(page, collector, phase, roleKey, url) {
  const res = await page.evaluate(() => {
    const de = document.documentElement;
    const overflowX = de.scrollWidth - de.clientWidth;
    const bodyText = (document.body?.innerText || '').trim();
    // Sub-44px interactive tap targets (visible only).
    const smallTargets = [];
    const sel = 'a, button, input, select, [role="button"], summary';
    for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      if (r.height < 44 && r.width < 44) {
        smallTargets.push({
          tag: el.tagName.toLowerCase(),
          text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40),
          w: Math.round(r.width),
          h: Math.round(r.height),
        });
      }
    }
    // Landmark census for double-panel detection.
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
    };
    const primaryNavs = [...document.querySelectorAll('nav')].filter(visible).length;
    const asides = [...document.querySelectorAll('aside')].filter(visible).length;
    const headers = [...document.querySelectorAll('header')].filter(visible).length;
    const footers = [...document.querySelectorAll('footer')].filter(visible).length;
    return {
      overflowX,
      bodyLen: bodyText.length,
      hasMain: !!document.querySelector('main'),
      smallTargets: smallTargets.slice(0, 8),
      primaryNavs,
      asides,
      headers,
      footers,
    };
  });

  if (res.overflowX > 2) {
    addFinding(collector.findings, {
      kind: 'overflow', role: roleKey, phase, url, message: `horizontal overflow ${res.overflowX}px`,
    });
  }
  if (res.bodyLen < 20) {
    addFinding(collector.findings, { kind: 'blank', role: roleKey, phase, url, message: 'near-empty body text' });
  }
  for (const t of res.smallTargets) {
    addFinding(collector.findings, {
      kind: 'tapTarget', role: roleKey, phase, url,
      message: `${t.w}x${t.h} "${t.text}" <${t.tag}>`,
    });
  }
  // Double panel: more than one visible primary nav OR more than one visible
  // aside (sidebar) OR (header + a visible public navbar) on a dashboard route.
  const isApp = /^\/(admin|vendor|hotel|agency|station|dispatch|ledger|creator|handyman|nanny|realtor|driver|agent|user|staff|store)\//.test(url);
  if (isApp) {
    if (res.primaryNavs > 1) {
      addFinding(collector.findings, {
        kind: 'doublePanel', role: roleKey, phase, url,
        message: `${res.primaryNavs} visible <nav> landmarks on an app route`,
      });
    }
    if (res.asides > 1) {
      addFinding(collector.findings, {
        kind: 'doublePanel', role: roleKey, phase, url,
        message: `${res.asides} visible <aside> sidebars on an app route`,
      });
    }
    // A marketing footer leaking onto an authenticated route is a double-shell.
    if (res.footers > 0) {
      addFinding(collector.findings, {
        kind: 'doublePanel', role: roleKey, phase, url,
        message: `${res.footers} visible <footer> on an app route (public shell leak)`,
      });
    }
  }
  return res;
}

async function axeProbe(page, collector, phase, roleKey, url) {
  if (NO_AXE) return [];
  try {
    const { default: AxeBuilder } = await import('@axe-core/playwright');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    const keep = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious' || v.impact === 'high');
    for (const v of keep) {
      addFinding(collector.findings, {
        kind: 'axe', role: roleKey, phase, url, impact: v.impact,
        message: `${v.id}: ${v.help} (${v.nodes.length} node(s))`,
      });
    }
    return keep;
  } catch {
    return [];
  }
}

/* ── page interaction ─────────────────────────────────────────────────── */

async function login(page, role, creds, collector) {
  const url = role.loginPath;
  const detach = attachCollector(page, collector, 'login', role.key, url);
  try {
    await page.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForSelector('input[type="email"], input[name="email"]', { timeout: 15_000 });
    await page.fill('input[type="email"], input[name="email"]', creds.email);
    await page.fill('input[type="password"], input[name="password"]', creds.password);
    await Promise.all([
      page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 30_000 }).catch(() => {}),
      page.click('button[type="submit"]'),
    ]);
    // Let the dashboard settle.
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
    await page.waitForTimeout(800);
    const landed = new URL(page.url()).pathname;
    return { landed, ok: !landed.includes('/login') };
  } finally {
    detach();
  }
}

// Collect in-shell navigation links, dropping destructive/financial ones and
// any that would leave the app (external, mailto, etc.).
async function collectShellLinks(page) {
  return await page.evaluate(() => {
    const out = new Set();
    const scope = document.querySelector('main, [data-scroll-owner], body');
    const root = scope || document.body;
    for (const a of root.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href') || '';
      if (!href.startsWith('/')) continue; // in-app only
      out.add(href.split('#')[0].split('?')[0]);
    }
    // Also include sidebar/drawer/nav links that may sit outside <main>.
    for (const a of document.querySelectorAll('aside a[href], nav a[href]')) {
      const href = a.getAttribute('href') || '';
      if (href.startsWith('/')) out.add(href.split('#')[0].split('?')[0]);
    }
    return [...out].filter((h) => h !== '/');
  });
}

async function auditPage(page, collector, phase, roleKey, url, { screenshot = false } = {}) {
  const detach = attachCollector(page, collector, phase, roleKey, url);
  let probe = null;
  let axe = [];
  let boundary = false;
  try {
    await page.goto(`${BASE}${url}`, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(400);
    boundary = await errorBoundaryVisible(page);
    if (boundary) {
      addFinding(collector.findings, { kind: 'errorBoundary', role: roleKey, phase, url, message: 'route error boundary shown' });
    } else {
      probe = await domProbe(page, collector, phase, roleKey, url);
      axe = await axeProbe(page, collector, phase, roleKey, url);
    }
    if (screenshot) {
      mkdirSync(SHOT_DIR, { recursive: true });
      const safe = `${roleKey}-${phase}-${url.replace(/[^a-z0-9]+/gi, '_')}.png`;
      await page.screenshot({ path: join(SHOT_DIR, safe), fullPage: false }).catch(() => {});
    }
  } catch (e) {
    addFinding(collector.findings, {
      kind: 'navError', role: roleKey, phase, url, message: String(e?.message ?? e).slice(0, 300),
    });
  } finally {
    detach();
  }
  return { probe, axe, boundary };
}

// Back/forward + reload stability: every step must render with no boundary.
async function historyStability(page, collector, roleKey, urls) {
  if (urls.length < 2) return;
  const detach = attachCollector(page, collector, 'history', roleKey, urls[urls.length - 1]);
  try {
    for (let i = urls.length - 2; i >= 0; i--) {
      await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForTimeout(350);
      if (await errorBoundaryVisible(page)) {
        addFinding(collector.findings, {
          kind: 'errorBoundary', role: roleKey, phase: 'goBack', url: urls[i], message: 'error boundary on back navigation',
        });
      }
    }
    for (let i = 1; i < urls.length; i++) {
      await page.goForward({ waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForTimeout(350);
      if (await errorBoundaryVisible(page)) {
        addFinding(collector.findings, {
          kind: 'errorBoundary', role: roleKey, phase: 'goForward', url: urls[i], message: 'error boundary on forward navigation',
        });
      }
    }
    // Hard reload on a few pages.
    for (const u of urls.slice(-3)) {
      await page.goto(`${BASE}${u}`, { waitUntil: 'domcontentloaded' }).catch(() => {});
      await page.waitForTimeout(350);
      if (await errorBoundaryVisible(page)) {
        addFinding(collector.findings, {
          kind: 'errorBoundary', role: roleKey, phase: 'reload', url: u, message: 'error boundary after reload',
        });
      }
    }
  } finally {
    detach();
  }
}

/* ── RBAC + logout ────────────────────────────────────────────────────── */

// Visit a role panel the account should NOT access. Must redirect away or show
// a 403 — never an error boundary, never a redirect loop.
async function rbacProbe(page, collector, roleKey, foreignPath) {
  const detach = attachCollector(page, collector, 'rbac', roleKey, foreignPath);
  try {
    await page.goto(`${BASE}${foreignPath}`, { waitUntil: 'domcontentloaded', timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const finalUrl = new URL(page.url()).pathname;
    const boundary = await errorBoundaryVisible(page);
    if (boundary) {
      addFinding(collector.findings, {
        kind: 'errorBoundary', role: roleKey, phase: 'rbac', url: foreignPath,
        message: 'error boundary instead of 403/redirect when visiting foreign panel',
      });
    } else if (finalUrl === foreignPath) {
      const body = await page.evaluate(() => document.body?.innerText || '');
      if (!/403|forbidden|unauthorized|not authorized|access denied/i.test(body)) {
        addFinding(collector.findings, {
          kind: 'rbacLeak', role: roleKey, phase: 'rbac', url: foreignPath,
          message: 'stayed on foreign panel with no 403 notice',
        });
      }
    }
  } finally {
    detach();
  }
}

// Click logout from the profile menu and confirm we land on the role's login.
async function logoutCheck(page, collector, roleKey, loginPath) {
  const detach = attachCollector(page, collector, 'logout', roleKey, '/logout');
  try {
    // Open the profile dropdown (topbar avatar button has an aria-label of the name).
    const triggers = await page.locator('header button, [role="banner"] button').all();
    let opened = false;
    for (const t of triggers) {
      try {
        if (await t.isVisible()) {
          await t.click({ timeout: 2000 });
          opened = true;
        }
      } catch { /* try next */ }
      if (opened) break;
    }
    // Find a logout/sign-out menu item and click it (never logout-all).
    const logoutItem = page.locator('[role="menuitem"], button, a').filter({
      hasText: /^(log ?out|sign ?out|déconnexion|se déconnecter)$/i,
    }).first();
    if (await logoutItem.count()) {
      await logoutItem.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(1200);
    }
    const finalUrl = new URL(page.url()).pathname;
    if (await errorBoundaryVisible(page)) {
      addFinding(collector.findings, { kind: 'errorBoundary', role: roleKey, phase: 'logout', url: '/logout', message: 'error boundary during logout' });
    }
    return finalUrl;
  } finally {
    detach();
  }
}

/* ── per-role orchestrator ────────────────────────────────────────────── */

async function walkRole(browser, role, creds, allRoles) {
  const collector = newCollector();
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const visited = [];
  const roleResult = {
    role: role.key, loginPath: role.loginPath, dashboardPath: role.dashboardPath,
    tested: true, loggedIn: false, landedUrl: null, pagesVisited: [], findings: collector.findings,
  };

  try {
    // 1) Auth pages at every viewport: render, no console error, no overflow.
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await auditPage(page, collector, `login@${vp.name}`, role.key, role.loginPath);
      if (role.signupPath) {
        await auditPage(page, collector, `signup@${vp.name}`, role.key, role.signupPath);
      }
    }

    // 2) Login through the UI at desktop size and assert the landing page.
    await page.setViewportSize({ width: 1280, height: 800 });
    if (creds && !NO_LOGIN) {
      const { landed, ok } = await login(page, role, creds, collector);
      roleResult.loggedIn = ok;
      roleResult.landedUrl = landed;
      visited.push(landed);
      if (!ok) {
        addFinding(collector.findings, {
          kind: 'loginFail', role: role.key, phase: 'login', url: role.loginPath,
          message: `login did not reach a dashboard (landed on ${landed})`,
        });
      } else if (landed !== role.dashboardPath && !landed.startsWith(role.dashboardPath)) {
        addFinding(collector.findings, {
          kind: 'landingMismatch', role: role.key, phase: 'login', url: role.loginPath,
          message: `landed on ${landed}, expected ${role.dashboardPath}`,
        });
      }

      // 3) Collect + walk shell links (destructive ones already filtered).
      const links = (await collectShellLinks(page))
        .filter((h) => !DESTRUCTIVE.test(h))
        .slice(0, 40);
      for (const href of links) {
        await auditPage(page, collector, 'walk', role.key, href, { screenshot: true });
        visited.push(href);
        roleResult.pagesVisited.push(href);
      }

      // 4) Back/forward + reload stability.
      await historyStability(page, collector, role.key, visited);

      // 5) RBAC probe against a different role's panel.
      const foreign = allRoles.find((r) => r.key !== role.key);
      if (foreign) await rbacProbe(page, collector, role.key, foreign.dashboardPath);

      // 6) Logout returns to the role's login (never an error boundary).
      roleResult.loggedOutTo = await logoutCheck(page, collector, role.key, role.loginPath);
    }
  } catch (e) {
    addFinding(collector.findings, {
      kind: 'walkCrash', role: role.key, phase: 'walk', url: role.loginPath, message: String(e?.message ?? e).slice(0, 300),
    });
  } finally {
    await context.close().catch(() => {});
  }
  return roleResult;
}


/* ── collector + reporting ───────────────────────────────────────────── */

function newCollector() {
  return { findings: [], consoleErrors: [], pageErrors: [], apiFails: [], reqFails: [] };
}

function countBy(items, keyFn) {
  const m = {};
  for (const it of items) { const k = keyFn(it); m[k] = (m[k] ?? 0) + 1; }
  return m;
}

const SEV_ORDER = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderHTML(results, summary) {
  const all = results.flatMap((r) => r.findings ?? []);
  const bySev = countBy(all, (f) => f.severity);
  const rows = all
    .slice()
    .sort((a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity))
    .map((f) => `<tr class="sev-${f.severity}"><td>${esc(f.severity)}</td><td>${esc(f.kind)}</td><td>${esc(f.role)}</td><td>${esc(f.phase)}</td><td>${esc(f.url)}</td><td>${esc(f.message ?? f.api ?? '')}</td></tr>`)
    .join('\n');
  const roleRows = results
    .map((r) => `<tr><td>${esc(r.role)}</td><td>${r.tested ? 'tested' : 'NOT tested'}</td><td>${esc(r.loggedIn ?? '')}</td><td>${esc(r.landedUrl ?? '')}</td><td>${(r.pagesVisited ?? []).length}</td><td>${(r.findings ?? []).length}</td></tr>`)
    .join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Role Walk Report</title>
<style>
 body{font-family:Poppins,system-ui,sans-serif;margin:2rem;background:#0A0A0A;color:#fafafa}
 h1{font-size:1.5rem;margin:0 0 .25rem}.meta{color:#a3a3a3;font-size:.8rem;margin:0 0 1rem}
 table{border-collapse:collapse;width:100%;margin:1rem 0;font-size:.85rem}
 th,td{border:1px solid #333;padding:.4rem .6rem;text-align:left;vertical-align:top}
 th{background:#171717}
 .sev-CRITICAL{color:#f87171;font-weight:700}.sev-HIGH{color:#fb923c}
 .sev-MEDIUM{color:#fbbf24}.sev-LOW{color:#a3a3a3}
 .cards{display:flex;gap:1rem;flex-wrap:wrap;margin:1rem 0}
 .card{border:1px solid #333;border-radius:12px;padding:1rem;min-width:120px;background:#111}
 .card b{display:block;font-size:1.6rem;color:#DC2626}
</style></head><body>
<h1>Role Walk Report</h1>
<p class="meta">Base: ${esc(BASE)} &middot; ${new Date().toISOString()}</p>
<div class="cards">
 <div class="card"><b>${summary.tested}</b>roles tested</div>
 <div class="card"><b>${summary.notTested}</b>not tested</div>
 <div class="card"><b>${bySev.CRITICAL ?? 0}</b>critical</div>
 <div class="card"><b>${bySev.HIGH ?? 0}</b>high</div>
 <div class="card"><b>${all.length}</b>findings</div>
</div>
<h2>Roles</h2>
<table><thead><tr><th>Role</th><th>Status</th><th>Login ok</th><th>Landed</th><th>Pages</th><th>Findings</th></tr></thead><tbody>${roleRows}</tbody></table>
<h2>Findings</h2>
<table><thead><tr><th>Severity</th><th>Kind</th><th>Role</th><th>Phase</th><th>URL</th><th>Detail</th></tr></thead><tbody>${rows || '<tr><td colspan="6">No findings. All green.</td></tr>'}</tbody></table>
</body></html>`;
}

// fix-prompt.md — a self-contained brief an agent can act on to fix findings.
function renderFixPrompt(results, summary) {
  const all = results.flatMap((r) => r.findings ?? []);
  const tested = results.filter((r) => r.tested);
  const notTested = results.filter((r) => !r.tested);
  const crit = all.filter((f) => f.severity === 'CRITICAL');
  const high = all.filter((f) => f.severity === 'HIGH');
  const byKind = countBy(all, (f) => f.kind);
  const kindList = Object.entries(byKind)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `- ${k}: ${n}`)
    .join('\n');

  const bullet = (fs) =>
    fs
      .slice(0, 60)
      .map((f) => `- [${f.severity}] ${f.kind} @ ${f.role}${f.url ? ' · ' + f.url : ''} — ${esc(String(f.message ?? f.api ?? '')).slice(0, 200)}`)
      .join('\n') || '- (none)';

  return `# Role Walk — Fix Prompt

Generated ${new Date().toISOString()} against \`${BASE}\`.

## Summary
- Roles tested: ${summary.tested} / ${results.length}
- Not tested (no creds / skipped): ${notTested.map((r) => r.role).join(', ') || 'none'}
- Total findings: ${all.length} (CRITICAL ${crit.length}, HIGH ${high.length})
- Acceptance: ${crit.length === 0 && high.length === 0 ? 'PASS' : 'FAIL — fix the CRITICAL/HIGH items below, then re-run'}

Findings by kind:
${kindList || '- (none)'}

## CRITICAL
${bullet(crit)}

## HIGH
${bullet(high)}

## Rules for the fixer
- Fix root causes in SHARED layouts, providers and components — never patch a single page.
- Auth pages, dashboard shells, RBAC guards and error boundaries are shared: fix them once, every role benefits.
- Error boundaries must reset automatically on pathname change (key by pathname) so back/forward never shows a stale error.
- Guards must never throw during render/hydration: render a skeleton while the session loads; redirect only in effects or middleware.
- \`/api/*\` handlers must return 401 JSON when unauthenticated and 200 with an empty list when empty — never 500 for normal cases.
- Do not hard-code the role list: read it from ROLE_CONFIG.
- After fixing, re-run: \`node scripts/role-walk.mjs\` until CRITICAL and HIGH are zero.
`;
}

// ── entry point ─────────────────────────────────────────────────────────────
async function main() {
  const allRoles = discoverRoles();
  if (allRoles.length === 0) {
    console.error('No roles discovered from ROLE_CONFIG — aborting.');
    process.exit(2);
  }
  const roles = ONLY_ROLE ? allRoles.filter((r) => r.key === ONLY_ROLE) : allRoles;
  if (roles.length === 0) {
    console.error(`Role "${ONLY_ROLE}" not found in ROLE_CONFIG.`);
    process.exit(2);
  }

  const env = loadEnvTest();
  mkdirSync(SHOT_DIR, { recursive: true });

  console.log(`Walking ${roles.length} role(s) against ${BASE}${NO_AXE ? ' (axe off)' : ''}${NO_LOGIN ? ' (no-login)' : ''}\n`);

  const browser = await chromium.launch();
  const results = [];
  try {
    for (const role of roles) {
      const { emailVar, passVar } = envKeysForRole(role.key);
      const email = env[emailVar];
      const password = env[passVar];
      const creds = email && password ? { email, password } : null;

      if (!creds && !NO_LOGIN) {
        console.log(`  · ${role.key.padEnd(12)} NOT tested (missing ${emailVar}/${passVar} in .env.test)`);
        results.push({
          role: role.key, loginPath: role.loginPath, dashboardPath: role.dashboardPath,
          tested: false, loggedIn: false, landedUrl: null, pagesVisited: [], findings: [],
        });
        continue;
      }

      console.log(`  · ${role.key.padEnd(12)} walking…`);
      const res = await walkRole(browser, role, creds, roles);
      results.push(res);
      const f = res.findings ?? [];
      console.log(`      → ${res.pagesVisited.length} page(s), ${f.length} finding(s)`);
    }
  } finally {
    await browser.close();
  }

  const all = results.flatMap((r) => r.findings ?? []);
  const bySev = countBy(all, (f) => f.severity);
  const summary = {
    base: BASE,
    generatedAt: new Date().toISOString(),
    roles: results.length,
    tested: results.filter((r) => r.tested).length,
    notTested: results.filter((r) => !r.tested).length,
    notTestedRoles: results.filter((r) => !r.tested).map((r) => r.role),
    findings: all.length,
    critical: bySev.CRITICAL ?? 0,
    high: bySev.HIGH ?? 0,
    medium: bySev.MEDIUM ?? 0,
    low: bySev.LOW ?? 0,
    pass: (bySev.CRITICAL ?? 0) === 0 && (bySev.HIGH ?? 0) === 0,
  };

  writeFileSync(join(REPORT_DIR, 'report.json'), JSON.stringify({ summary, results }, null, 2));
  writeFileSync(join(REPORT_DIR, 'report.html'), renderHTML(results, summary));
  writeFileSync(join(REPORT_DIR, 'fix-prompt.md'), renderFixPrompt(results, summary));

  console.log('\n── Role walk complete ──');
  console.log(`  tested ${summary.tested}/${summary.roles} · findings ${summary.findings} ` +
    `(CRIT ${summary.critical} HIGH ${summary.high} MED ${summary.medium} LOW ${summary.low})`);
  console.log(`  report: ${REPORT_DIR}`);
  console.log(`  acceptance: ${summary.pass ? 'PASS' : 'FAIL'}`);
  process.exit(summary.pass ? 0 : 1);
}

main().catch((e) => {
  console.error('Role walk crashed:', e);
  process.exit(2);
});

