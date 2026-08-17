#!/usr/bin/env node
/**
 * locate_bug.mjs — bug localization workflow for the Code Intelligence index.
 *
 * Usage:
 *   node .code-intelligence/scripts/locate_bug.mjs --report "stack trace / error / symptom text"
 *   cat trace.txt | node .code-intelligence/scripts/locate_bug.mjs
 *   node .code-intelligence/scripts/locate_bug.mjs --report-file /path/to/report.txt
 *   node .code-intelligence/scripts/locate_bug.mjs --top 15
 *
 * Produces an investigation bundle in .code-intelligence/bug-investigation/:
 *   report.md, relevant-files.txt, relevant-symbols.json,
 *   relevant-subgraph.json, context.md, verification-plan.md
 *
 * Evidence rules: exact file matches and route matches score highest; symbol and
 * string matches rank next; graph proximity (importers/callers of matched files)
 * boosts candidates. Everything is ranked by evidence, never by guesswork.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const ROOT = process.cwd();
const CI_DIR = join(ROOT, ".code-intelligence");
const DB_PATH = join(CI_DIR, "code-graph.sqlite");
const OUT_DIR = join(CI_DIR, "bug-investigation");

function parseArgs(argv) {
  const opts = { positional: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : true;
      opts.flags[key] = val;
      if (val !== true) i++;
    } else opts.positional.push(a);
  }
  return opts;
}

function readStdin() {
  try {
    return readFileSync(0, "utf8");
  } catch { return ""; }
}

/* ── Evidence extraction ─────────────────────────────────────────────────── */

function extractEvidence(report) {
  const ev = {
    files: new Map(),     // path -> [line numbers]
    routes: new Set(),
    symbols: new Set(),
    exceptions: new Set(),
    strings: new Set(),
    rawLines: report.split("\n"),
  };
  // File paths (with optional :line[:col])
  const fileRe = /([A-Za-z0-9_\-./]+\.(?:tsx?|jsx?|mjs|cjs|py|sql|json))(?::(\d+)(?::\d+)?)?/g;
  let m;
  while ((m = fileRe.exec(report))) {
    const p = m[1].replace(/^[.\/]+/, "");
    if (!ev.files.has(p)) ev.files.set(p, []);
    if (m[2]) ev.files.get(p).push(parseInt(m[2], 10));
  }
  // Routes /api/... /admin/... /login/...
  const routeRe = /(\/(?:api|v1|v2|admin|agency|agent|dispatch|driver|ledger|vendor|creator|creators|influencer|hotel|handyman|nanny|bus|signup|login|dashboard|chat|checkout|settle|wallet|track|status|profile|parcel|food|services|webhook|webhooks|auth|ride|rides|trips|shop|station|realty|offers|faq|terms|privacy|notifications|payout|scan|cart|history|verify|forgot-password|maintenance|unauthorized|session-expired|canceled|service-unavailable|app-entry|launch|blog|contact|cookie-policy|hotels|staff|store|user|travel|internal|health)\/[A-Za-z0-9_\-${}/\[\].]*)/g;
  while ((m = routeRe.exec(report))) ev.routes.add(m[1]);
  // Exception names (XxxError, or CamelCase followed by Error/Exception)
  const excRe = /\b([A-Z][A-Za-z0-9_]*(?:Error|Exception|Failure))\b/g;
  while ((m = excRe.exec(report))) ev.exceptions.add(m[1]);
  // Quoted / distinctive strings
  const strRe = /["'`]([A-Za-z0-9_\- ]{6,80})["'`]/g;
  while ((m = strRe.exec(report))) {
    const s = m[1].trim();
    if (s.length >= 6 && !/^(the|and|this|that|with|from|error|failed|true|false|null)$/i.test(s)) ev.strings.add(s);
  }
  return ev;
}

/* ── Scoring ─────────────────────────────────────────────────────────────── */

function scoreFiles(db, ev, topN, reportText) {
  const scores = new Map(); // path -> {score, reasons: []}
  const bump = (path, pts, reason) => {
    if (!scores.has(path)) scores.set(path, { score: 0, reasons: [] });
    const rec = scores.get(path);
    rec.score += pts;
    if (reason) rec.reasons.push(reason);
  };

  // 1. Exact file matches
  for (const [path, lines] of ev.files) {
    const rec = db.prepare(`SELECT path FROM files WHERE path = ?`).get(path);
    if (rec) {
      bump(path, 50 + Math.min(lines.length * 2, 20), `exact file match${lines.length ? ` (lines ${lines.join(",")})` : ""}`);
    } else {
      // partial path match (basename)
      const base = path.split("/").pop();
      const rows = db.prepare(`SELECT path FROM files WHERE path LIKE ? LIMIT 5`).all("%/" + base);
      for (const r of rows) bump(r.path, 20, `basename match for '${path}'`);
    }
  }

  // 2. Route matches → files defining the route
  for (const route of ev.routes) {
    // normalize dynamic segments: /api/rides/[id]/track
    let norm = route;
    if (!norm.startsWith("/api/") && !norm.startsWith("/v1/") && !norm.startsWith("/v2/")) {
      // UI route — look up page-route nodes too
      norm = route;
    }
    const rows = db.prepare(`SELECT file_id FROM routes WHERE path = ? OR path LIKE ?`).all(norm, norm + "%");
    for (const r of rows) {
      if (r.file_id) bump(r.file_id.slice(5), 40, `route match ${route}`);
    }
    // Also find files that call this route (fetch/api-client refs in analysis)
    const callers = db.prepare(`SELECT path FROM files WHERE analysis LIKE ? LIMIT 20`).all("%" + escapeLike(norm) + "%");
    for (const c of callers) bump(c.path, 15, `calls route ${route}`);
  }

  // 3. Symbol matches
  for (const sym of ev.symbols) {
    const rows = db.prepare(`SELECT DISTINCT file_id FROM symbols WHERE name = ? LIMIT 30`).all(sym);
    for (const r of rows) bump(r.file_id.slice(5), 10, `defines symbol '${sym}'`);
  }
  // symbol-like tokens from report (camelCase idents)
  const identRe = /\b[a-z][A-Za-z0-9_]{3,}(?=\s*[=(])/g;
  let im;
  while ((im = identRe.exec(reportText))) {
    const cand = im[0];
    if (ev.symbols.size < 40) ev.symbols.add(cand);
  }
  for (const sym of ev.symbols) {
    const rows = db.prepare(`SELECT DISTINCT file_id FROM symbols WHERE name = ? LIMIT 30`).all(sym);
    for (const r of rows) bump(r.file_id.slice(5), 10, `defines symbol '${sym}'`);
  }

  // 4. Exception names
  for (const ex of ev.exceptions) {
    const rows = db.prepare(`SELECT DISTINCT file_id FROM symbols WHERE name = ? LIMIT 20`).all(ex);
    for (const r of rows) bump(r.file_id.slice(5), 12, `defines exception '${ex}'`);
    const mentions = db.prepare(`SELECT path FROM files WHERE analysis LIKE ? LIMIT 20`).all("%" + escapeLike(ex) + "%");
    for (const mm of mentions) bump(mm.path, 6, `mentions exception '${ex}'`);
  }

  // 5. Distinctive strings (searched in the stored analysis JSON)
  for (const s of ev.strings) {
    const like = "%" + escapeLike(s) + "%";
    const rows = db.prepare(`SELECT path FROM files WHERE analysis LIKE ? LIMIT 15`).all(like);
    for (const r of rows) bump(r.path, 5, `contains string '${s.slice(0, 40)}'`);
  }

  // 6. Graph proximity: importers of matched files + files importing matched files
  const matched = [...scores.keys()].slice(0, 25);
  for (const path of matched) {
    const importers = db.prepare(`SELECT DISTINCT source FROM edges WHERE type='imports' AND target=?`).all("file:" + path);
    for (const imp of importers) bump(imp.source.slice(5), 3, `imports ${path}`);
    const deps = db.prepare(`SELECT DISTINCT target FROM edges WHERE type='imports' AND source=?`).all("file:" + path);
    for (const d of deps) {
      if (d.target.startsWith("file:")) bump(d.target.slice(5), 1, `imported by ${path}`);
    }
  }

  // 7. Tests covering matched files
  const testHits = new Map();
  for (const path of matched) {
    const tests = db.prepare(`SELECT DISTINCT source FROM edges WHERE type='covers' AND target=?`).all("file:" + path);
    for (const t of tests) {
      bump(t.source.slice(5), 4, `test covers ${path}`);
      testHits.set(t.source.slice(5), (testHits.get(t.source.slice(5)) || 0) + 1);
    }
  }

  const ranked = [...scores.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, topN);
  return ranked;
}

function escapeLike(s) {
  return s.replace(/[%_\\]/g, (c) => "\\" + c);
}

/* ── Bundle writers ──────────────────────────────────────────────────────── */

function readFileLines(path) {
  try {
    return readFileSync(join(ROOT, path), "utf8").split("\n");
  } catch { return []; }
}

function writeBundle(db, ev, ranked, reportText) {
  mkdirSync(OUT_DIR, { recursive: true });
  const topFiles = ranked.map(([p]) => p);

  // relevant-files.txt
  const lines = ["# Relevant files (ranked by evidence)", "",
    "Rank | Score | File | Reasons",
    "-----|-------|------|--------"];
  ranked.forEach(([p, rec], i) => {
    lines.push(`${i + 1} | ${rec.score} | ${p} | ${rec.reasons.slice(0, 4).join("; ")}`);
  });
  writeFileSync(join(OUT_DIR, "relevant-files.txt"), lines.join("\n") + "\n");

  // relevant-symbols.json
  const symbols = [];
  const seen = new Set();
  for (const [p] of ranked) {
    const rows = db.prepare(`SELECT id,name,kind,container,start_line,end_line,exported,signature FROM symbols WHERE file_id=? ORDER BY start_line LIMIT 200`).all("file:" + p);
    for (const r of rows) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      symbols.push({ id: r.id, name: r.name, kind: r.kind, file: p, container: r.container, startLine: r.start_line, endLine: r.end_line, exported: !!r.exported, signature: r.signature });
    }
  }
  writeFileSync(join(OUT_DIR, "relevant-symbols.json"), JSON.stringify({ symbols, count: symbols.length }, null, 2));

  // relevant-subgraph.json — edges among top files + routes/collections
  const nodeSet = new Set(topFiles.map((p) => "file:" + p));
  const subNodes = new Map();
  const subEdges = [];
  for (const p of topFiles) {
    const f = db.prepare(`SELECT * FROM files WHERE id=?`).get("file:" + p);
    if (f) subNodes.set("file:" + p, { id: "file:" + p, name: p, type: "file", category: f.category, package: f.package });
    const edges = db.prepare(`SELECT source,target,type,evidence,confidence FROM edges WHERE source=? OR target=? LIMIT 400`).all("file:" + p, "file:" + p);
    for (const e of edges) {
      const other = e.source === "file:" + p ? e.target : e.source;
      if (other.startsWith("file:") && !nodeSet.has(other)) continue; // only intra-bundle file edges
      subEdges.push(e);
      if (!subNodes.has(other)) {
        let n = null;
        if (other.startsWith("sym:")) n = db.prepare(`SELECT id,name FROM symbols WHERE id=?`).get(other);
        else if (other.startsWith("route:")) n = db.prepare(`SELECT id,path AS name FROM routes WHERE id=?`).get(other);
        else if (other.startsWith("collection:")) n = db.prepare(`SELECT id,name FROM collections WHERE id=?`).get(other);
        else n = db.prepare(`SELECT id,path AS name FROM files WHERE id=?`).get(other);
        if (n) subNodes.set(other, { id: other, name: n.name || other, type: other.startsWith("sym:") ? "symbol" : other.startsWith("route:") ? "route" : other.startsWith("collection:") ? "collection" : "file" });
      }
    }
  }
  writeFileSync(join(OUT_DIR, "relevant-subgraph.json"),
    JSON.stringify({ nodes: [...subNodes.values()], edges: subEdges.slice(0, 2000) }, null, 2));

  // context.md — code windows around matched lines/symbols
  const ctx = ["# Context", "", "Code excerpts for the top-ranked files (evidence windows).", ""];
  for (const [p, rec] of ranked.slice(0, 6)) {
    ctx.push(`## ${p} (score ${rec.score})`, "");
    const fileLines = readFileLines(p);
    const wanted = new Set();
    for (const line of rec.reasons) {
      const lm = line.match(/lines?\s+(\d+)/);
      if (lm) wanted.add(parseInt(lm[1], 10));
    }
    // symbol lines
    const symRows = db.prepare(`SELECT name,start_line,end_line FROM symbols WHERE file_id=? ORDER BY start_line LIMIT 40`).all("file:" + p);
    for (const s of symRows) {
      if (s.start_line) wanted.add(s.start_line);
    }
    // evidence lines from edges
    const edges = db.prepare(`SELECT evidence FROM edges WHERE (source=? OR target=?) AND evidence IS NOT NULL LIMIT 60`).all("file:" + p, "file:" + p);
    for (const e of edges) {
      const lm = (e.evidence || "").match(/line\s+(\d+)/);
      if (lm) wanted.add(parseInt(lm[1], 10));
    }
    const sorted = [...wanted].sort((a, b) => a - b);
    let last = -10;
    let count = 0;
    for (const ln of sorted) {
      if (ln < 1 || ln > fileLines.length || ln - last < 4) continue;
      const from = Math.max(1, ln - 3);
      const to = Math.min(fileLines.length, ln + 4);
      ctx.push(`_Around line ${ln}:_`, "```");
      for (let k = from; k <= to; k++) ctx.push(`${k}: ${fileLines[k - 1]}`);
      ctx.push("```", "");
      last = ln;
      count++;
      if (count >= 12) break;
    }
  }
  writeFileSync(join(OUT_DIR, "context.md"), ctx.join("\n"));

  // verification-plan.md
  const plan = ["# Verification Plan", "",
    "Checks to run before claiming the bug is fixed. Nothing is 'fixed' until these pass.",
    "",
    "## Tests", ""];
  const covered = new Set();
  for (const p of topFiles.slice(0, 10)) {
    const tests = db.prepare(`SELECT DISTINCT source FROM edges WHERE type='covers' AND target=?`).all("file:" + p);
    for (const t of tests) {
      if (!covered.has(t.source)) {
        covered.add(t.source);
        plan.push(`- [ ] Run ${t.source.slice(5)}`);
      }
    }
  }
  if (covered.size === 0) plan.push("- No test files in the index cover the suspected files — consider writing one (see `covers` edges).");
  plan.push("",
    "## Static checks",
    "- [ ] `npm run typecheck` (tsc --noEmit)",
    "- [ ] `npm run lint` (next lint)",
    "",
    "## Runtime verification",
    "- Reproduce the original symptom (endpoint call, job run, socket event, login flow).",
    "- Watch server logs (`src/lib/server-logger.ts` / `error-logger.ts` emit points).",
    "- Confirm the fix does not regress adjacent flows listed in `relevant-subgraph.json`.",
    "");
  writeFileSync(join(OUT_DIR, "verification-plan.md"), plan.join("\n"));

  // report.md
  const report = ["# Bug Investigation Report", "",
    `Generated: ${new Date().toISOString()}`, "",
    "## Input",
    "```",
    reportText.slice(0, 2000),
    "```", "",
    "## Suspected root-cause area",
    ""];
  if (ranked.length) {
    report.push(`1. **${ranked[0][0]}** — top-ranked candidate (score ${ranked[0][1].score}).`);
    report.push(`2. **${ranked[1] ? ranked[1][0] : "(none)"}** — secondary candidate${ranked[1] ? ` (score ${ranked[1][1].score})` : ""}.`);
    report.push(`3. **${ranked[2] ? ranked[2][0] : "(none)"}** — check if it interplays with the above${ranked[2] ? ` (score ${ranked[2][1].score})` : ""}.`);
  } else {
    report.push("No strong matches in the index. The bug may be in an external service, a generated artifact, or beyond the indexed paths.");
  }
  report.push("",
    "## Reasoning (evidence, not guesses)",
    "",
    "- Exact file/route matches carry the most weight; symbol/string matches carry less; graph proximity least.",
    "- **Known (confirmed by syntax):** declarations, imports, in-file calls, route handlers, collection access.",
    "- **Inferred:** string-literal route references, SQL-in-string tables, cross-file member calls, dynamic imports.",
    "- **Requires direct inspection:** the actual runtime values, Firestore document shapes, and external API behavior.",
    "",
    "## Next steps",
    "",
    "1. Open the top-ranked files in `context.md` / `relevant-files.txt`.",
    "2. Trace callers with: `node .code-intelligence/scripts/index_codebase.mjs impact --symbol <name>`",
    "3. Trace flows with: `node .code-intelligence/scripts/index_codebase.mjs trace --from <node> --to <node>`",
    "4. Run `verification-plan.md` before concluding anything is fixed.",
    "");
  writeFileSync(join(OUT_DIR, "report.md"), report.join("\n"));

  return report;
}

/* ── Main ────────────────────────────────────────────────────────────────── */

const opts = parseArgs(process.argv.slice(2));
if (opts.flags.help || opts.flags.h) {
  console.log("Usage: node locate_bug.mjs --report \"<bug report / stack trace>\" [--top N]");
  console.log("   or: cat trace.txt | node locate_bug.mjs");
  console.log("   or: node locate_bug.mjs --report-file trace.txt");
  console.log("   or: node locate_bug.mjs --help");
  process.exit(0);
}
let reportText = "";
if (opts.flags["report-file"]) {
  try { reportText = readFileSync(join(ROOT, String(opts.flags["report-file"])), "utf8"); }
  catch { console.error(`Cannot read report file: ${opts.flags["report-file"]}`); process.exit(1); }
} else if (opts.flags.report) {
  reportText = String(opts.flags.report);
} else if (!process.stdin.isTTY) {
  reportText = readStdin();
} else if (opts.positional.length) {
  reportText = opts.positional.join(" ");
}

if (!reportText || !reportText.trim()) {
  console.log("Usage: node locate_bug.mjs --report \"<bug report / stack trace>\" [--top N]");
  console.log("   or: cat trace.txt | node locate_bug.mjs");
  console.log("   or: node locate_bug.mjs --report-file trace.txt");
  process.exit(1);
}
if (!existsSync(DB_PATH)) {
  console.error("Index not found. Run first: node .code-intelligence/scripts/index_codebase.mjs full");
  process.exit(1);
}

const db = new DatabaseSync(DB_PATH);
const ev = extractEvidence(reportText);
const topN = parseInt(opts.flags.top || "10", 10);
console.log(`[locate] evidence: ${ev.files.size} file(s), ${ev.routes.size} route(s), ${ev.symbols.size} symbol(s), ${ev.exceptions.size} exception(s), ${ev.strings.size} string(s)`);
const ranked = scoreFiles(db, ev, topN, reportText);
if (!ranked.length) {
  console.log("[locate] no ranked candidates — bundle will document the gap.");
}
for (const [p, rec] of ranked) {
  console.log(`  ${rec.score.toString().padStart(4)}  ${p}`);
  for (const r of rec.reasons.slice(0, 3)) console.log(`         • ${r}`);
}
const report = writeBundle(db, ev, ranked, reportText);
db.close();
console.log(`\n[locate] bundle written to ${OUT_DIR}`);
console.log(`[locate] top candidate: ${ranked[0] ? ranked[0][0] + " (score " + ranked[0][1].score + ")" : "none"}`);
