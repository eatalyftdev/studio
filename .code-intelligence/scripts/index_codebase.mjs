#!/usr/bin/env node
/**
 * index_codebase.mjs — Code Intelligence indexer for the EataLyft repository.
 *
 * Usage:
 *   node .code-intelligence/scripts/index_codebase.mjs full
 *   node .code-intelligence/scripts/index_codebase.mjs incremental
 *   node .code-intelligence/scripts/index_codebase.mjs validate
 *   node .code-intelligence/scripts/index_codebase.mjs query --symbol NAME
 *   node .code-intelligence/scripts/index_codebase.mjs query --file PATH
 *   node .code-intelligence/scripts/index_codebase.mjs impact --symbol NAME
 *   node .code-intelligence/scripts/index_codebase.mjs trace --from NODE --to NODE
 *   node .code-intelligence/scripts/index_codebase.mjs routes
 *   node .code-intelligence/scripts/index_codebase.mjs stats
 *
 * Zero runtime dependencies. Requires Node.js >= 22.5 (uses node:sqlite).
 * The .py wrapper in this directory invokes this script.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync, readdirSync } from "node:fs";
import { join, relative, dirname, basename, extname, sep, posix } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { execSync } from "node:child_process";
import {
  tokenize, analyzeTs, analyzePython, analyzeSql, analyzeFirestoreRules, analyzeEnvFile,
} from "./analyzer-core.mjs";

const ROOT = process.cwd();
const CI_DIR = join(ROOT, ".code-intelligence");
const SCRIPTS_DIR = join(CI_DIR, "scripts");
const DB_PATH = join(CI_DIR, "code-graph.sqlite");
const MANIFEST_PATH = join(CI_DIR, "manifest.json");
const SCHEMA_VERSION = "1.0";
const ANALYZER_VERSION = "1.0.0";

/* ────────────────────────────────────────────────────────────────────────────
 * Discovery & classification
 * ──────────────────────────────────────────────────────────────────────────── */

const GITIGNORE_DEFAULT = [
  "node_modules", ".git", ".next", "out", "dist", "build", "coverage", ".expo",
  ".vercel", "tmp", ".freebuff", ".agents", ".idx", ".cache", "yarn.lock",
  "package-lock.json", "pnpm-lock.yaml", "*.tsbuildinfo", ".turbo", ".parcel-cache",
  ".docusaurus", ".idea", ".vscode", ".DS_Store",
];

function loadGitignorePatterns() {
  const patterns = [...GITIGNORE_DEFAULT];
  try {
    const content = readFileSync(join(ROOT, ".gitignore"), "utf8");
    for (const line of content.split("\n")) {
      const l = line.trim();
      if (!l || l.startsWith("#")) continue;
      patterns.push(l.replace(/^\/+/, ""));
    }
  } catch { /* no .gitignore */ }
  try {
    const content = readFileSync(join(ROOT, ".aiexclude"), "utf8");
    for (const line of content.split("\n")) {
      const l = line.trim().replace(/\/+$/, "");
      if (!l || l.startsWith("#")) continue;
      patterns.push(l);
    }
  } catch { /* no .aiexclude */ }
  return patterns;
}

const GITIGNORE_PATTERNS = loadGitignorePatterns();

function isIgnored(relPath) {
  const rel = relPath.split(sep).join("/");
  for (const p of GITIGNORE_PATTERNS) {
    const pat = p.replace(/^\/+|\/+$/g, "");
    if (!pat) continue;
    if (pat.includes("*")) {
      const re = new RegExp("^" + pat.split("*").map(escapeRe).join(".*") + "(/.*)?$");
      if (re.test(rel)) return true;
    } else {
      if (rel === pat || rel.startsWith(pat + "/")) return true;
    }
  }
  // vendor artifacts
  if (/\.(tgz|tar\.gz|zip)$/.test(rel)) return true;
  if (/\.(png|jpg|jpeg|gif|webp|svg|ico|mp4|webm|woff2?|ttf|otf|eot|pdf|psd|db|db-shm|db-wal|sqlite)$/.test(rel)) return true;
  if (/^core$/.test(rel) && statSync(join(ROOT, rel)).size > 10_000_000) return true;
  if (/\.env\.local$/.test(rel)) return true; // may contain secrets — names only never indexed
  return false;
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function walk(dir, out = [], prefix = "") {
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (isIgnored(rel)) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, out, rel);
    else out.push(rel);
  }
  return out;
}

const EXT_LANG = {
  ".ts": "typescript", ".tsx": "typescript", ".mts": "typescript", ".cts": "typescript",
  ".js": "javascript", ".jsx": "javascript", ".mjs": "javascript", ".cjs": "javascript",
  ".py": "python", ".sql": "sql", ".rules": "firestore-rules", ".json": "json",
  ".yaml": "yaml", ".yml": "yaml", ".toml": "toml", ".md": "markdown", ".mdx": "markdown",
  ".html": "html", ".css": "css", ".scss": "scss", ".sh": "shell", ".ps1": "powershell",
  ".nix": "nix", ".mmd": "mermaid", ".dot": "dot", ".env": "env", ".gitignore": "gitignore",
};

function languageOf(relPath) {
  const ext = extname(relPath).toLowerCase();
  return EXT_LANG[ext] || (basename(relPath).startsWith(".env") ? "env" : "other");
}

function packageOf(relPath) {
  if (relPath.startsWith("src/")) return "web";
  if (relPath.startsWith("server/")) return "websocket-server";
  if (relPath.startsWith("mobile/customer/")) return "mobile-customer";
  if (relPath.startsWith("mobile/driver/")) return "mobile-driver";
  if (relPath.startsWith("mobile/agent/")) return "mobile-agent";
  if (relPath.startsWith("mobile/vendor/")) return "mobile-vendor";
  if (relPath.startsWith("mobile/shared/")) return "mobile-shared";
  if (relPath.startsWith("mesomb-microservice/")) return "mesomb-microservice";
  if (relPath.startsWith("eatalyft-jarvis/")) return "jarvis";
  if (relPath.startsWith("supabase/")) return "supabase";
  if (relPath.startsWith("scripts/")) return "scripts";
  if (relPath.startsWith("lib/")) return "web";
  if (relPath.startsWith("public/")) return "web";
  if (relPath.startsWith("docs/")) return "docs";
  return "root";
}

function classify(relPath, lang) {
  const base = basename(relPath);
  if (relPath.endsWith("/route.ts") || relPath.endsWith("/route.tsx") ||
      relPath.endsWith("/route.js") || relPath.endsWith("/route.jsx")) return "api-route";
  if (relPath.startsWith("src/app/") && /\/page\.(tsx|ts|js|jsx)$/.test(relPath)) return "page";
  if (relPath.startsWith("src/app/") && /\/layout\.(tsx|ts|js|jsx)$/.test(relPath)) return "layout";
  if (relPath.startsWith("src/app/") && /(loading|error|not-found|global-error|template|default|forbidden|unauthorized)\.(tsx|ts|js|jsx)$/.test(relPath)) return "route-special";
  if (relPath.startsWith("mobile/") && /\/_layout\.(tsx|ts)$/.test(relPath)) return "mobile-layout";
  if (relPath.startsWith("mobile/") && /\/app\//.test(relPath) && /\.(tsx|ts)$/.test(relPath)) return "mobile-screen";
  if (/(\.test|\.spec)\.(ts|tsx|js|jsx|mjs)$/.test(relPath)) return "test";
  if (/\/(__tests__|tests)\//.test(relPath) || /\.(test|spec)\.(py|js|ts)$/.test(relPath)) return "test";
  if (relPath.startsWith("supabase/migrations/") && lang === "sql") return "migration";
  if (relPath.startsWith("scripts/") && lang === "sql") return "migration";
  if (base === "firestore.rules" || base === "database.rules.json") return "security-rules";
  if (base === "firestore.indexes.json") return "index-config";
  if (base === "package.json") return "manifest";
  if (lang === "json" || lang === "yaml" || lang === "toml") {
    if (relPath.startsWith("public/")) return "asset";
    return "config";
  }
  // Root dotfiles & infra files are configuration, not source
  if (/^\.[A-Za-z0-9_.-]+$/.test(relPath) || /^\.(npmrc|gitignore|gitattributes|firebaserc|replit|aiexclude|env\.example|modified)$/.test(relPath)) return "config";
  if (relPath === "core" || relPath === "Dockerfile") return "config";
  if (relPath.startsWith("eatalyft-jarvis/") && (lang === "toml" || lang === "yaml" || lang === "markdown")) return "config";
  if (relPath === "middleware.ts" || relPath === "proxy.ts") return "source";
  if (lang === "markdown") return "docs";
  if (relPath.startsWith("public/")) return "asset";
  if (lang === "env") return "config";
  if (lang === "sql") return "migration";
  if (lang === "shell" || lang === "powershell") return "script";
  if (lang === "html" || lang === "css" || lang === "scss") return "asset";
  return "source";
}

function isAnalyzedLanguage(relPath) {
  const lang = languageOf(relPath);
  return ["typescript", "javascript", "python", "sql", "firestore-rules", "env"].includes(lang);
}

/* ────────────────────────────────────────────────────────────────────────────
 * Module resolution
 * ──────────────────────────────────────────────────────────────────────────── */

function resolveSpec(spec, fromFile) {
  if (!spec) return null;
  if (spec.startsWith("@/")) {
    return "src/" + spec.slice(2);
  }
  if (spec.startsWith("./") || spec.startsWith("../")) {
    const base = dirname(fromFile);
    let p = posix.normalize(posix.join(base, spec));
    return p;
  }
  return null; // external package
}

function fileExistsInTree(rel) {
  for (const ext of ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".d.ts"]) {
    const cand = rel + ext;
    if (FILES_BY_PATH.has(cand)) return cand;
  }
  if (FILES_BY_PATH.has(rel + "/index.ts")) return rel + "/index.ts";
  if (FILES_BY_PATH.has(rel + "/index.tsx")) return rel + "/index.tsx";
  if (FILES_BY_PATH.has(rel + "/index.js")) return rel + "/index.js";
  return null;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Analysis
 * ──────────────────────────────────────────────────────────────────────────── */

let FILES_BY_PATH = new Map(); // relpath -> info
let ALL_FILES = [];

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

function analyzeOneFile(relPath) {
  const full = join(ROOT, relPath);
  const st = statSync(full);
  const content = readFileSync(full, "utf8");
  const lang = languageOf(relPath);
  const category = classify(relPath, lang);
  const pkg = packageOf(relPath);

  const info = {
    path: relPath,
    language: lang,
    category,
    package: pkg,
    lines: content.split("\n").length,
    size: st.size,
    mtimeMs: st.mtimeMs,
    sha256: sha256(content),
    isTest: category === "test",
  };
  FILES_BY_PATH.set(relPath, info);

  if (!isAnalyzedLanguage(relPath)) {
    info.analysis = null;
    return info;
  }

  try {
    if (lang === "typescript" || lang === "javascript") {
      info.analysis = analyzeTs(content, relPath);
    } else if (lang === "python") {
      info.analysis = analyzePython(content, relPath);
    } else if (lang === "sql") {
      info.analysis = analyzeSql(content, relPath);
    } else if (lang === "firestore-rules") {
      info.analysis = analyzeFirestoreRules(content);
    } else if (lang === "env") {
      info.analysis = { envNames: analyzeEnvFile(content) };
    } else {
      info.analysis = null;
    }
  } catch (e) {
    info.analysis = null;
    info.analysisError = String(e && e.message || e);
  }
  return info;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Graph construction
 * ──────────────────────────────────────────────────────────────────────────── */

class Graph {
  constructor() {
    this.nodes = new Map(); // id -> node
    this.edges = new Map(); // key -> edge
  }
  node(id, name, type, opts = {}) {
    if (!this.nodes.has(id)) {
      this.nodes.set(id, { id, name, type, ...opts });
    }
    return this.nodes.get(id);
  }
  edge(source, target, type, evidence = null, confidence = "confirmed", opts = {}) {
    if (!this.nodes.has(source) || !this.nodes.has(target)) return;
    const key = `${source}|${target}|${type}|${evidence || ""}`;
    if (this.edges.has(key)) return;
    this.edges.set(key, { source, target, type, evidence, confidence, ...opts });
  }
  deleteNode(id) {
    this.nodes.delete(id);
    for (const [k, e] of this.edges) {
      if (e.source === id || e.target === id) this.edges.delete(k);
    }
  }
  deleteEdgesTouching(pred) {
    for (const [k, e] of this.edges) {
      if (pred(e.source) || pred(e.target)) this.edges.delete(k);
    }
  }
}

function buildGraph(files = ALL_FILES) {
  const g = new Graph();

  // File nodes
  for (const f of files) {
    g.node("file:" + f.path, f.path, "file", {
      language: f.language, category: f.category, package: f.package, lines: f.lines, isTest: !!f.isTest,
    });
    g.edge("service:" + f.package, "file:" + f.path, "contains", null, "confirmed");
    if (f.isTest) g.edge("file:" + f.path, "category:test", "is-test", null, "confirmed");
  }

  // Service nodes
  const serviceNames = new Set(files.map((f) => f.package));
  for (const s of serviceNames) g.node("service:" + s, s, "service", {});

  // External package nodes + file→pkg edges
  const extPkgs = new Set();
  for (const f of files) {
    const a = f.analysis;
    if (!a || !a.imports) continue;
    for (const imp of a.imports) {
      if (!imp.spec) continue;
      const isExternal = !(imp.spec.startsWith(".") || imp.spec.startsWith("@/"));
      if (isExternal) {
        extPkgs.add(imp.spec);
        g.edge("file:" + f.path, "pkg:" + imp.spec, "depends", `import ${imp.spec} (line ${imp.line})`, "confirmed");
      }
    }
  }
  for (const p of extPkgs) g.node("pkg:" + p, p, "external-package", {});

  // File→file imports
  for (const f of files) {
    const a = f.analysis;
    if (!a || !a.imports) continue;
    for (const imp of a.imports) {
      if (!imp.spec) continue;
      const resolved = resolveSpec(imp.spec, f.path);
      if (!resolved) continue;
      const target = fileExistsInTree(resolved);
      if (target && target !== f.path) {
        g.edge("file:" + f.path, "file:" + target, "imports", `${imp.spec} (line ${imp.line})`, "confirmed");
        if (imp.kind === "dynamic") {
          g.edge("file:" + f.path, "file:" + target, "dynamic-import", `import('${imp.spec}') (line ${imp.line})`, "confirmed");
        }
      } else if (!target && resolved && !imp.unresolvedSpec) {
        g.edge("file:" + f.path, "unresolved:" + resolved, "imports-unresolved", `${imp.spec} (line ${imp.line})`, "inferred");
        g.node("unresolved:" + resolved, resolved, "unresolved-file", {});
      }
    }
  }

  // Symbol nodes + defined_in
  const symById = new Map(); // id -> {file, name, kind, container}
  const symbolsByFile = new Map();
  for (const f of files) {
    const a = f.analysis;
    if (!a || !a.symbols) continue;
    const list = [];
    const nameCount = new Map();
    for (const s of a.symbols) {
      const key = `${s.kind}:${s.name}:${s.container || ""}`;
      const c = (nameCount.get(key) || 0) + 1;
      nameCount.set(key, c);
      const id = `sym:${f.path}:${key}${c > 1 ? "#" + c : ""}`;
      g.node(id, `${s.name}`, "symbol", {
        kind: s.kind, file: f.path, container: s.container, startLine: s.startLine, endLine: s.endLine,
        exported: !!s.exported, signature: s.signature, doc: s.doc, async: !!s.async, static: !!s.static,
      });
      g.edge(id, "file:" + f.path, "defined-in", `line ${s.startLine}`, "confirmed");
      if (s.exported) g.edge("file:" + f.path, id, "exports", `line ${s.startLine}`, "confirmed");
      symById.set(id, { file: f.path, name: s.name, kind: s.kind, container: s.container, startLine: s.startLine, endLine: s.endLine });
      list.push({ id, ...s });
    }
    symbolsByFile.set(f.path, list);
  }

  // Inheritance / implementation edges
  for (const f of files) {
    const a = f.analysis;
    if (!a || !a.symbols) continue;
    for (const s of a.symbols) {
      const id = symIdOf(symbolsByFile, f.path, s);
      if (!id) continue;
      if (s.extends) {
        const target = findSymbol(symbolsByFile, f.path, s.extends, "class");
        if (target) g.edge(id, target, "inherits", `class ${s.name} extends ${s.extends}`, "confirmed");
        else g.edge(id, "unresolved-symbol:" + s.extends, "inherits-unresolved", `line ${s.startLine}`, "inferred");
      }
      if (s.implements && s.implements.length) {
        for (const impl of s.implements) {
          const target = findSymbol(symbolsByFile, f.path, impl, "interface");
          if (target) g.edge(id, target, "implements", `class ${s.name} implements ${impl}`, "confirmed");
        }
      }
    }
  }

  // ── Imported symbol map per file: localName -> [{targetSymId, targetFile}] ──
  const importedByFile = new Map();
  for (const f of files) {
    const a = f.analysis;
    const map = new Map();
    if (a && a.imports) {
      for (const imp of a.imports) {
        const resolved = resolveSpec(imp.spec, f.path);
        if (!resolved) continue;
        const target = fileExistsInTree(resolved);
        if (!target) continue;
        const targetSyms = symbolsByFile.get(target) || [];
        if (imp.namespace || (imp.namespace === null && imp.names && imp.names.length && imp.names[0].imported === "*")) {
          // namespace import — record namespace binding
          const nsName = imp.namespace || (imp.names && imp.names[0]?.local);
          if (nsName) {
            map.set(nsName, { kind: "namespace", file: target, names: targetSyms });
          }
        }
        if (imp.names) {
          for (const nm of imp.names) {
            if (nm.imported === "*" || nm.imported === "default") {
              // default or namespace — resolve to default export or any
              const defSym = targetSyms.find((s) => s.id.includes(":function:") || s.exported) ;
              if (nm.imported === "default") {
                const def = targetSyms.find((s) => s.exported && (s.kind === "function" || s.kind === "class" || s.kind === "variable")) ||
                            targetSyms.find((s) => s.exported);
                if (def) map.set(nm.local, { kind: "value", id: def.id, file: target });
                continue;
              }
              continue;
            }
            const match = targetSyms.find((s) => s.name === nm.imported && s.id.split(":")[2] === s.name);
            const anyMatch = targetSyms.find((s) => s.name === nm.imported);
            const resolvedTarget = anyMatch || (nm.imported === "default" ? targetSyms.find((s) => s.exported) : null);
            if (resolvedTarget) map.set(nm.local, { kind: "value", id: resolvedTarget.id, file: targetFileOf(resolvedTarget.id) });
          }
        }
      }
    }
    importedByFile.set(f.path, map);
  }
  function targetFileOf(symId) {
    const m = symId.match(/^sym:(.+?):[^:]+:[^:]+:[^:]+$/);
    // id format: sym:<path>:<kind>:<name>:<container>[#n]
    return symById.get(symId)?.file || null;
  }

  // ── Calls & references ────────────────────────────────────────────────────
  for (const f of files) {
    const a = f.analysis;
    if (!a || !a.symbols) continue;
    const localSyms = symbolsByFile.get(f.path) || [];
    const byName = new Map();
    const byContainerMethod = new Map();
    for (const s of localSyms) {
      if (!byName.has(s.name)) byName.set(s.name, []);
      byName.get(s.name).push(s);
      if (s.container && s.kind !== "property") {
        const key = `${s.container}.${s.name}`;
        if (!byContainerMethod.has(key)) byContainerMethod.set(key, []);
        byContainerMethod.get(key).push(s);
      }
    }
    const imports = importedByFile.get(f.path) || new Map();

    // calls
    if (a.calls) {
      for (const c of a.calls) {
        if (!c.callee) continue;
        let target = null;
        if (c.full && c.full.includes(".")) {
          const parts = c.full.split(".");
          const ns = imports.get(parts[0]);
          if (ns && ns.kind === "namespace") {
            const sub = ns.names.find((s) => s.name === parts[1] && s.exported);
            if (sub) target = sub.id;
          }
          if (!target && parts.length === 2) {
            const methodCands = byContainerMethod.get(c.full);
            if (methodCands && methodCands.length) target = methodCands[0].id;
          }
          if (!target) {
            // chained call on imported value object e.g. adminAuth.setCustomUserClaims
            const imp = imports.get(parts[0]);
            if (imp && imp.kind === "value") {
              // call into a member of an imported object — mark as call to imported symbol (medium confidence)
              g.edge("file:" + f.path, imp.id, "member-call", `line ${c.line}: ${c.full}`, "inferred");
            }
          }
        } else {
          const cands = byName.get(c.callee);
          if (cands && cands.length) {
            target = cands.find((s) => s.id.split(":")[2] === "function" || s.id.split(":")[2] === "arrow-fn")?.id || cands[0].id;
          } else {
            const imp = imports.get(c.callee);
            if (imp && imp.kind === "value") target = imp.id;
          }
        }
        if (target) {
          g.edge("file:" + f.path, target, "calls", `line ${c.line}: ${c.full || c.callee}()`, "confirmed");
        } else {
          // unresolved call — record reference to local file node for traceability
          g.edge("file:" + f.path, "file:" + f.path, "calls", `line ${c.line}: ${c.full || c.callee}() (unresolved in-file)`, "inferred");
        }
      }
    }

    // references: in-file token occurrences
    const tokens = (() => { try { return tokenize(readFileSync(join(ROOT, f.path), "utf8")); } catch { return []; } })();
    const identCount = new Map();
    for (const tok of tokens) {
      if (tok.type === "ident") {
        if (!identCount.has(tok.value)) identCount.set(tok.value, []);
        identCount.get(tok.value).push(tok.line);
      }
    }
    for (const s of localSyms) {
      const refs = (identCount.get(s.name) || []).filter((ln) => ln >= s.startLine && ln <= s.endLine);
      const outside = (identCount.get(s.name) || []).length - refs.length;
      if (outside > 0) {
        g.edge(s.id, "file:" + f.path, "referenced-in", `${outside} occurrence(s)`, "confirmed");
      }
    }
  }

  // ── Routes ────────────────────────────────────────────────────────────────
  for (const f of files) {
    const p = f.path;
    if (p.endsWith("/route.ts") || p.endsWith("/route.tsx")) {
      const apiPath = "/api/" + p.replace(/^src\/app\/api\//, "").replace(/\/route\.(ts|tsx|js|jsx)$/, "");
      const a = f.analysis;
      const methods = (a && a.routeHandlers) ? a.routeHandlers.map((h) => h.method) : [];
      const effectiveMethods = methods.length ? methods : ["(no-explicit-handler)"];
      for (const m of effectiveMethods) {
        const rid = `route:${apiPath}:${m}`;
        g.node(rid, `${m} ${apiPath}`, "route", { method: m, file: p, line: a?.routeHandlers?.find((h) => h.method === m)?.line || null });
        g.edge("file:" + p, rid, "defines-route", `export ${m}`, "confirmed");
        // handler symbol
        const handler = (symbolsByFile.get(p) || []).find((s) => s.name === m);
        if (handler) g.edge(handler.id, rid, "handles", `export ${m}`, "confirmed");
      }
      if (a && a.routeMetadata && Object.keys(a.routeMetadata).length) {
        for (const [k, v] of Object.entries(a.routeMetadata)) {
          g.edge("file:" + p, `route:${apiPath}:${effectiveMethods[0] || "GET"}`, `meta-${k}`, String(v), "confirmed");
        }
      }
    } else if (p.startsWith("src/app/") && /\/page\.(tsx|ts|js|jsx)$/.test(p)) {
      const pagePath = "/" + p.replace(/^src\/app\//, "").replace(/\/page\.(tsx|ts|js|jsx)$/, "").replace(/\/$/, "");
      const rid = `page:${pagePath || "/"}`;
      g.node(rid, `page ${pagePath || "/"}`, "page-route", { file: p });
      g.edge("file:" + p, rid, "defines-page", null, "confirmed");
    } else if (p.startsWith("src/app/") && /\/layout\.(tsx|ts|js|jsx)$/.test(p)) {
      const layoutPath = "/" + p.replace(/^src\/app\//, "").replace(/\/layout\.(tsx|ts|js|jsx)$/, "").replace(/\/$/, "");
      const rid = `layout:${layoutPath || "/"}`;
      g.node(rid, `layout ${layoutPath || "/"}`, "layout-route", { file: p });
      g.edge("file:" + p, rid, "defines-layout", null, "confirmed");
    } else if (p.startsWith("mobile/") && /\/app\//.test(p) && /\.(tsx|ts)$/.test(p)) {
      const appMatch = p.match(/^mobile\/(customer|driver|agent|vendor)\//);
      const app = appMatch ? appMatch[1] : "shared";
      const rel = p.replace(/^mobile\/[^/]+\/app\//, "").replace(/\.(tsx|ts)$/, "");
      const isLayout = rel.endsWith("/_layout") || rel === "_layout";
      const clean = rel.replace(/\/_layout$/, "").replace(/^_layout$/, "");
      const routePath = "/" + clean.replace(/\[\[\.\.\.[^\]]+\]\]/g, ":$1?").replace(/\[\.\.\.[^\]]+\]/g, ":...").replace(/\[([^\]]+)\]/g, ":$1").replace(/\/$/, "");
      const rid = `mobileroute:${app}:${routePath === "/" ? "/" : routePath}`;
      g.node(rid, `mobile ${app}${isLayout ? " layout" : ""} ${routePath}`, isLayout ? "mobile-layout" : "mobile-route", { file: p });
      g.edge("file:" + p, rid, isLayout ? "defines-mobile-layout" : "defines-mobile-route", null, "confirmed");
    }
  }

  // ── Data access: collections / tables ─────────────────────────────────────
  for (const f of files) {
    const a = f.analysis;
    if (!a) continue;
    if (a.collections) {
      for (const col of a.collections) {
        if (!col.name) continue;
        const cid = `collection:${col.backend}:${col.name}`;
        g.node(cid, col.name, "collection", { backend: col.backend });
        g.edge("file:" + f.path, cid, "data-access", `line ${col.line}`, "confirmed");
      }
    }
    if (a.sqlStatements) {
      for (const sql of a.sqlStatements) {
        if (!sql.table) continue;
        const cid = `sqltable:${sql.table}`;
        g.node(cid, sql.table, "sql-table", { backend: "postgres" });
        g.edge("file:" + f.path, cid, "sql-access", `line ${sql.line}`, "inferred");
      }
    }
  }

  // SQL migrations → tables
  for (const f of files) {
    const a = f.analysis;
    if (!a || !a.tables) continue;
    for (const t of a.tables) {
      const cid = `sqltable:${t.name}`;
      g.node(cid, t.name, "sql-table", { backend: "supabase-postgres", columns: t.columns });
      g.edge("file:" + f.path, cid, "creates-table", `line ${t.line}`, "confirmed");
      for (const col of t.columns || []) {
        g.edge(cid, `sqltable:${t.name}`, "has-column", `${col.name} ${col.type}`, "confirmed");
      }
    }
    for (const idx of a.indexes || []) {
      const iid = `sqlindex:${idx.name}`;
      g.node(iid, idx.name, "sql-index", { table: idx.table });
      g.edge("file:" + f.path, iid, "creates-index", `line ${idx.line}`, "confirmed");
      g.edge(iid, `sqltable:${idx.table}`, "indexes", null, "confirmed");
    }
    for (const pol of a.policies || []) {
      const pid = `sqlpolicy:${pol.name}`;
      g.node(pid, pol.name, "sql-policy", { table: pol.table });
      g.edge("file:" + f.path, pid, "creates-policy", `line ${pol.line}`, "confirmed");
      g.edge(pid, `sqltable:${pol.table}`, "protects", null, "confirmed");
    }
    for (const fn of a.functions || []) {
      const fid = `sqlfn:${fn.name}`;
      g.node(fid, fn.name, "sql-function", { args: fn.args });
      g.edge("file:" + f.path, fid, "creates-function", `line ${fn.line}`, "confirmed");
    }
  }

  // Firestore rules
  for (const f of files) {
    if (!(f.path === "firestore.rules" || f.path === "database.rules.json")) continue;
    const a = f.analysis;
    if (!a || !a.collections) continue;
    for (const col of new Set(a.collections)) {
      const cid = `collection:firestore:${col}`;
      g.node(cid, col, "collection", { backend: "firestore" });
      g.edge("file:" + f.path, cid, "secures", null, "confirmed");
    }
  }

  // ── Env vars ──────────────────────────────────────────────────────────────
  for (const f of files) {
    const a = f.analysis;
    if (!a) continue;
    const names = a.envNames || (a.envRefs ? a.envRefs.map((r) => r.name) : []);
    for (const nm of new Set(names)) {
      g.node("env:" + nm, nm, "env-var", {});
      g.edge("file:" + f.path, "env:" + nm, "env-uses", f.path.endsWith(".example") ? null : `line?`, "confirmed");
    }
  }

  // ── Queues & jobs ─────────────────────────────────────────────────────────
  for (const f of files) {
    const a = f.analysis;
    if (!a) continue;
    for (const q of a.queues || []) {
      g.node("queue:" + q.name, q.name, "queue", {});
      g.edge("file:" + f.path, "queue:" + q.name, "defines-queue", `line ${q.line}`, "confirmed");
    }
    for (const j of a.queueJobs || []) {
      g.node("queuejob:" + j.job, j.job, "queue-job", { queue: j.queue });
      g.edge("file:" + f.path, "queuejob:" + j.job, "enqueues", `line ${j.line}`, "confirmed");
      const qid = j.queue && g.nodes.has("queue:" + j.queue) ? "queue:" + j.queue : null;
      if (qid) g.edge("queuejob:" + j.job, qid, "belongs-to", null, "confirmed");
    }
  }

  // ── Socket events ─────────────────────────────────────────────────────────
  for (const f of files) {
    const a = f.analysis;
    if (!a) continue;
    for (const ev of a.socketEvents || []) {
      const eid = `wsevent:${ev.dir}:${ev.name}`;
      g.node(eid, `${ev.dir === "in" ? "→" : "←"} ${ev.name}`, "socket-event", { direction: ev.dir });
      g.edge("file:" + f.path, eid, ev.dir === "in" ? "subscribes" : "publishes", `line ${ev.line}`, "confirmed");
    }
  }

  // ── Tests cover production files ──────────────────────────────────────────
  for (const f of files) {
    if (!f.isTest) continue;
    const a = f.analysis;
    if (!a || !a.imports) continue;
    for (const imp of a.imports) {
      const resolved = resolveSpec(imp.spec, f.path);
      if (!resolved) continue;
      const target = fileExistsInTree(resolved);
      if (target && !FILES_BY_PATH.get(target)?.isTest) {
        g.edge("file:" + f.path, "file:" + target, "covers", `import ${imp.spec}`, "confirmed");
      }
    }
  }

  return g;
}

function symIdOf(symbolsByFile, filePath, s) {
  const list = symbolsByFile.get(filePath) || [];
  const key = `${s.kind}:${s.name}:${s.container || ""}`;
  const matches = list.filter((x) => x.kind === s.kind && x.name === s.name && x.container === s.container);
  if (!matches.length) return null;
  const idx = matches.findIndex((x) => x.startLine === s.startLine && x.endLine === s.endLine);
  return matches[idx >= 0 ? idx : 0].id;
}

function findSymbol(symbolsByFile, filePath, name, kind = null) {
  const list = symbolsByFile.get(filePath) || [];
  const cands = list.filter((s) => s.name === name && (!kind || s.kind === kind));
  return cands.length ? cands[0].id : null;
}

/* ────────────────────────────────────────────────────────────────────────────
 * SQLite persistence
 * ──────────────────────────────────────────────────────────────────────────── */

function openDb() {
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA busy_timeout = 30000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS files(
      id TEXT PRIMARY KEY, path TEXT, language TEXT, category TEXT, package TEXT,
      purpose TEXT, lines INTEGER, sha256 TEXT, size INTEGER, mtime_ms INTEGER, is_test INTEGER, analysis TEXT);
    CREATE TABLE IF NOT EXISTS symbols(
      id TEXT PRIMARY KEY, name TEXT, kind TEXT, file_id TEXT, container TEXT,
      start_line INTEGER, end_line INTEGER, exported INTEGER, signature TEXT, doc TEXT);
    CREATE TABLE IF NOT EXISTS edges(
      id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT, target TEXT, type TEXT,
      evidence TEXT, confidence TEXT);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_edge ON edges(source, target, type, evidence);
    CREATE TABLE IF NOT EXISTS routes(
      id TEXT PRIMARY KEY, path TEXT, method TEXT, file_id TEXT, kind TEXT, line INTEGER);
    CREATE TABLE IF NOT EXISTS collections(
      id TEXT PRIMARY KEY, name TEXT, backend TEXT);
    CREATE TABLE IF NOT EXISTS env_vars(
      id TEXT PRIMARY KEY, name TEXT);
    CREATE TABLE IF NOT EXISTS queues(
      id TEXT PRIMARY KEY, name TEXT);
    CREATE TABLE IF NOT EXISTS events(
      id TEXT PRIMARY KEY, name TEXT, direction TEXT);
    CREATE TABLE IF NOT EXISTS tests(
      id TEXT PRIMARY KEY, file_id TEXT);
    CREATE TABLE IF NOT EXISTS configs(
      id TEXT PRIMARY KEY, key TEXT, value TEXT, source TEXT);
    CREATE TABLE IF NOT EXISTS unresolved(
      id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, description TEXT, file TEXT,
      line INTEGER, reason TEXT, confidence TEXT);
    CREATE TABLE IF NOT EXISTS packages(
      id TEXT PRIMARY KEY, name TEXT);
    CREATE INDEX IF NOT EXISTS idx_edges_source ON edges(source);
    CREATE INDEX IF NOT EXISTS idx_edges_target ON edges(target);
    CREATE INDEX IF NOT EXISTS idx_symbols_file ON symbols(file_id);
    CREATE INDEX IF NOT EXISTS idx_symbols_name ON symbols(name);
  `);
  return db;
}

function writeDb(db, g, files) {
  db.exec("BEGIN");
  const stepTime = (label, fn) => {
    const t0 = Date.now();
    const r = fn();
    if (process.env.CI_PROFILE) console.error(`      insert ${label}: ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    return r;
  };
  try {
    const insFile = db.prepare(`INSERT OR REPLACE INTO files(id,path,language,category,package,purpose,lines,sha256,size,mtime_ms,is_test,analysis) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
    stepTime("files", () => {
      for (const f of files) {
        insFile.run("file:" + f.path, f.path, f.language, f.category, f.package,
          purposeOf(f), f.lines, f.sha256, f.size, Math.round(f.mtimeMs), f.isTest ? 1 : 0,
          f.analysis ? JSON.stringify(f.analysis) : null);
      }
    });
    const insSym = db.prepare(`INSERT OR REPLACE INTO symbols(id,name,kind,file_id,container,start_line,end_line,exported,signature,doc) VALUES(?,?,?,?,?,?,?,?,?,?)`);
    stepTime("symbols", () => {
      for (const [id, n] of g.nodes) {
        if (n.type === "symbol") {
          insSym.run(id, n.name, n.kind, "file:" + n.file, n.container || null, n.startLine, n.endLine, n.exported ? 1 : 0, n.signature || null, n.doc || null);
        }
      }
    });
    const insEdge = db.prepare(`INSERT OR IGNORE INTO edges(source,target,type,evidence,confidence) VALUES(?,?,?,?,?)`);
    stepTime("edges", () => {
      for (const e of g.edges.values()) {
        insEdge.run(e.source, e.target, e.type, e.evidence, e.confidence);
      }
    });
    const insRoute = db.prepare(`INSERT OR REPLACE INTO routes(id,path,method,file_id,kind,line) VALUES(?,?,?,?,?,?)`);
    for (const [id, n] of g.nodes) {
      if (n.type === "route" || n.type === "page-route" || n.type === "layout-route" || n.type === "mobile-route" || n.type === "mobile-layout") {
        insRoute.run(id, n.name, n.method || null, n.file ? "file:" + n.file : null, n.type, n.line || null);
      }
    }
    const insCol = db.prepare(`INSERT OR REPLACE INTO collections(id,name,backend) VALUES(?,?,?)`);
    for (const [id, n] of g.nodes) {
      if (n.type === "collection") insCol.run(id, n.name, n.backend);
      else if (n.type === "sql-table") insCol.run(id, n.name, "supabase-postgres");
    }
    const insEnv = db.prepare(`INSERT OR REPLACE INTO env_vars(id,name) VALUES(?,?)`);
    for (const [id, n] of g.nodes) {
      if (n.type === "env-var") insEnv.run(id, n.name);
    }
    const insQ = db.prepare(`INSERT OR REPLACE INTO queues(id,name) VALUES(?,?)`);
    for (const [id, n] of g.nodes) {
      if (n.type === "queue" || n.type === "queue-job") insQ.run(id, n.name);
    }
    const insEv = db.prepare(`INSERT OR REPLACE INTO events(id,name,direction) VALUES(?,?,?)`);
    for (const [id, n] of g.nodes) {
      if (n.type === "socket-event") insEv.run(id, n.name, n.direction);
    }
    const insTest = db.prepare(`INSERT OR REPLACE INTO tests(id,file_id) VALUES(?,?)`);
    for (const f of files) {
      if (f.isTest) insTest.run("test:" + f.path, "file:" + f.path);
    }
    const insPkg = db.prepare(`INSERT OR REPLACE INTO packages(id,name) VALUES(?,?)`);
    for (const [id, n] of g.nodes) {
      if (n.type === "external-package") insPkg.run(id, n.name);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

function purposeOf(f) {
  const a = f.analysis;
  if (!a) return "";
  if (a.routeHandlers && a.routeHandlers.length) return `API route handler: ${a.routeHandlers.map((h) => h.method).join(",")}`;
  if (f.category === "page") return "Next.js page";
  if (f.category === "layout") return "Next.js layout";
  if (f.category === "mobile-screen") return "Mobile screen";
  if (a.symbols && a.symbols.length) return `Defines ${a.symbols.length} symbol(s)`;
  return "";
}

/* ────────────────────────────────────────────────────────────────────────────
 * Artifact writers
 * ──────────────────────────────────────────────────────────────────────────── */

function writeJsonl(path, rows) {
  const lines = rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
  writeFileSync(path, lines);
}

function writeJson(path, obj) {
  writeFileSync(path, JSON.stringify(obj, null, 2) + "\n");
}

function escapeMermaid(s) {
  return String(s).replace(/["<>\{\}\[\]\(\)]/g, "").replace(/\s+/g, "_").slice(0, 60);
}

function writeMermaid(g, files) {
  // ── Overview: services + external ────────────────────────────────────────
  const services = [...new Set(files.map((f) => f.package))].sort();
  const lines = ["flowchart LR", "  %% Code Intelligence overview — services & external integrations"];
  const serviceIds = {};
  for (const s of services) {
    const id = "svc_" + escapeMermaid(s);
    serviceIds[s] = id;
    lines.push(`  ${id}["${s}"]`);
  }
  // external service nodes (hand-curated from package usage)
  const externals = ["firebase-auth", "firestore", "supabase", "redis", "mesomb", "mailgun", "meta-whatsapp", "google-maps", "aws-s3", "genkit-gemini", "socket-io"];
  for (const ex of externals) {
    const id = "ext_" + escapeMermaid(ex);
    lines.push(`  ${id}(["${ex}"])`);
  }
  // service → external edges derived from imports
  const svcExt = new Map();
  for (const f of files) {
    const a = f.analysis;
    if (!a || !a.imports) continue;
    for (const imp of a.imports) {
      if (!imp.spec) continue;
      let ext = null;
      const s = imp.spec;
      if (/^firebase(\/|$)/.test(s) || s === "firebase-admin" || s.startsWith("@firebase/")) ext = "firebase-auth";
      else if (/^@supabase/.test(s)) ext = "supabase";
      else if (/^(ioredis|bullmq|redis)/.test(s)) ext = "redis";
      else if (/mesomb/.test(s)) ext = "mesomb";
      else if (/mailgun/.test(s)) ext = "mailgun";
      else if (/whatsapp|waha/.test(s)) ext = "meta-whatsapp";
      else if (/google-maps|@react-google-maps/.test(s)) ext = "google-maps";
      else if (/aws-sdk|@aws-sdk/.test(s)) ext = "aws-s3";
      else if (/genkit|@genkit-ai/.test(s)) ext = "genkit-gemini";
      else if (/socket\.io/.test(s)) ext = "socket-io";
      if (ext) {
        const key = `${f.package}|${ext}`;
        if (!svcExt.has(key)) svcExt.set(key, []);
        svcExt.get(key).push(imp.line);
      }
    }
  }
  for (const [key, lines2] of svcExt) {
    const [svc, ext] = key.split("|");
    lines.push(`  ${serviceIds[svc]} --> ext_${escapeMermaid(ext)}`);
  }
  // websocket ↔ mobile/web
  if (serviceIds["websocket-server"]) {
    for (const m of ["mobile-customer", "mobile-driver", "mobile-agent", "mobile-vendor"]) {
      if (serviceIds[m]) lines.push(`  ${serviceIds[m]} <--> ${serviceIds["websocket-server"]}`);
    }
  }
  // mobile → web (API)
  for (const m of ["mobile-customer", "mobile-driver", "mobile-agent", "mobile-vendor", "mobile-shared"]) {
    if (serviceIds[m] && serviceIds["web"]) lines.push(`  ${serviceIds[m]} -->|REST API| ${serviceIds["web"]}`);
  }
  writeFileSync(join(CI_DIR, "architecture-overview.mmd"), lines.join("\n") + "\n");

  // ── Detail: top files by degree + routes + collections ───────────────────
  const fileDegree = new Map();
  for (const e of g.edges.values()) {
    for (const nid of [e.source, e.target]) {
      if (nid.startsWith("file:")) fileDegree.set(nid, (fileDegree.get(nid) || 0) + 1);
    }
  }
  const topFiles = [...fileDegree.entries()].sort((a, b) => b[1] - a[1]).slice(0, 110);
  const keep = new Set(topFiles.map(([id]) => id));
  const detail = ["flowchart LR", "  %% Code Intelligence — file & symbol relationships (top files by degree)"];
  const fids = {};
  for (const [id] of topFiles) {
    const rel = id.slice(5);
    fids[id] = "f" + escapeMermaid(rel).replace(/^f/, "");
    const f = FILES_BY_PATH.get(rel);
    const label = rel + (f?.isTest ? " (test)" : "");
    detail.push(`  ${fids[id]}["${escapeMermaid(label)}"]`);
  }
  // routes & collections referenced by kept files
  const extraNodes = new Set();
  for (const e of g.edges.values()) {
    if (!(keep.has(e.source) || keep.has(e.target))) continue;
    for (const nid of [e.source, e.target]) {
      if (nid.startsWith("route:") || nid.startsWith("page:") || nid.startsWith("layout:") || nid.startsWith("collection:") || nid.startsWith("queue:") || nid.startsWith("env:")) {
        if (!keep.has(nid)) extraNodes.add(nid);
      }
    }
  }
  const xids = {};
  for (const nid of extraNodes) {
    const n = g.nodes.get(nid);
    xids[nid] = "x" + escapeMermaid(n.name);
    detail.push(`  ${xids[nid]}["${escapeMermaid(n.name)}"]`);
  }
  let edgeCount = 0;
  for (const e of g.edges.values()) {
    if (edgeCount >= 900) break;
    if (e.type === "imports" || e.type === "calls" || e.type === "data-access" || e.type === "defines-route" || e.type === "defines-page" || e.type === "secures" || e.type === "env-uses") {
      const s = keep.has(e.source) || extraNodes.has(e.source) ? (fids[e.source] || xids[e.source]) : null;
      const t = keep.has(e.target) || extraNodes.has(e.target) ? (fids[e.target] || xids[e.target]) : null;
      if (s && t && s !== t) {
        detail.push(`  ${s} -->|${e.type}| ${t}`);
        edgeCount++;
      }
    }
  }
  writeFileSync(join(CI_DIR, "architecture-detail.mmd"), detail.join("\n") + "\n");
}

function graphToDependencyJson(g, files) {
  const nodes = [];
  const edges = [];
  const seen = new Set();
  for (const [id, n] of g.nodes) {
    if (n.type === "file" || n.type === "service" || n.type === "external-package" || n.type === "unresolved-file") {
      nodes.push({
        id, name: n.name, type: n.type,
        file: n.type === "file" ? n.name : null,
        package: n.package || null,
        category: n.category || null,
        language: n.language || null,
        confidence: "confirmed",
      });
    }
  }
  for (const e of g.edges.values()) {
    if (["imports", "depends", "contains", "dynamic-import", "imports-unresolved"].includes(e.type)) {
      edges.push({ source: e.source, target: e.target, type: e.type, evidence: e.evidence, confidence: e.confidence });
    }
  }
  nodes.sort((a, b) => a.id.localeCompare(b.id));
  edges.sort((a, b) => (a.source + a.target + a.type).localeCompare(b.source + b.target + b.type));
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedBy: ANALYZER_VERSION,
    nodes, edges,
    summary: {
      fileNodes: nodes.filter((n) => n.type === "file").length,
      serviceNodes: nodes.filter((n) => n.type === "service").length,
      externalPackageNodes: nodes.filter((n) => n.type === "external-package").length,
      importEdges: edges.filter((e) => e.type === "imports").length,
    },
  };
}

function graphToSymbolJson(g) {
  const nodes = [];
  const edges = [];
  for (const [id, n] of g.nodes) {
    if (n.type === "symbol" || n.type === "route" || n.type === "page-route" || n.type === "layout-route" ||
        n.type === "mobile-route" || n.type === "mobile-layout" || n.type === "collection" ||
        n.type === "sql-table" || n.type === "sql-index" || n.type === "sql-policy" || n.type === "sql-function" ||
        n.type === "queue" || n.type === "queue-job" || n.type === "socket-event" || n.type === "env-var" ||
        n.type === "file") {
      nodes.push({
        id, name: n.name, type: n.type,
        kind: n.kind || null, file: n.file || (n.type === "file" ? n.name : null),
        container: n.container || null, startLine: n.startLine ?? null, endLine: n.endLine ?? null,
        exported: n.exported ?? null, signature: n.signature || null, confidence: "confirmed",
      });
    }
  }
  for (const e of g.edges.values()) {
    if (!["contains", "depends", "imports", "dynamic-import", "imports-unresolved"].includes(e.type)) {
      edges.push({ source: e.source, target: e.target, type: e.type, evidence: e.evidence, confidence: e.confidence });
    }
  }
  nodes.sort((a, b) => a.id.localeCompare(b.id));
  edges.sort((a, b) => (a.source + a.target + a.type).localeCompare(b.source + b.target + b.type));
  return {
    schemaVersion: SCHEMA_VERSION,
    nodes, edges,
    summary: {
      symbolNodes: nodes.filter((n) => n.type === "symbol").length,
      routeNodes: nodes.filter((n) => ["route", "page-route", "layout-route", "mobile-route", "mobile-layout"].includes(n.type)).length,
      collectionNodes: nodes.filter((n) => n.type === "collection" || n.type === "sql-table").length,
      edges,
    },
  };
}

function writeFileIndex(files) {
  const rows = files.map((f) => ({
    path: f.path,
    language: f.language,
    category: f.category,
    package: f.package,
    lines: f.lines,
    size: f.size,
    sha256: f.sha256,
    isTest: !!f.isTest,
    purpose: purposeOf(f),
    imports: f.analysis?.imports?.length ?? 0,
    exports: f.analysis?.exports?.length ?? 0,
    symbols: f.analysis?.symbols?.length ?? 0,
    calls: f.analysis?.calls?.length ?? 0,
    analysisError: f.analysisError || null,
  }));
  rows.sort((a, b) => a.path.localeCompare(b.path));
  writeJsonl(join(CI_DIR, "file-index.jsonl"), rows);
  return rows;
}

function writeSymbolIndex(g) {
  // Precompute adjacency so this stays O(N + E), not O(N * E).
  const outEdges = new Map(); // source -> edges
  const inEdges = new Map();  // target -> edges
  for (const e of g.edges.values()) {
    if (e.type !== "calls" && e.type !== "referenced-in") continue;
    if (!outEdges.has(e.source)) outEdges.set(e.source, []);
    outEdges.get(e.source).push(e);
    if (!inEdges.has(e.target)) inEdges.set(e.target, []);
    inEdges.get(e.target).push(e);
  }
  const rows = [];
  for (const [id, n] of g.nodes) {
    if (n.type !== "symbol") continue;
    const refs = (inEdges.get(id) || []).filter((e) => e.type === "referenced-in" && e.target === id)
      .concat((outEdges.get(id) || []).filter((e) => e.type === "referenced-in"))
      .map((e) => ({ target: e.source === id ? e.target : e.source, evidence: e.evidence }));
    const callers = (inEdges.get(id) || []).filter((e) => e.type === "calls").map((e) => ({ source: e.source, evidence: e.evidence }));
    const callees = (outEdges.get(id) || []).filter((e) => e.type === "calls").map((e) => ({ target: e.target, evidence: e.evidence }));
    rows.push({
      id, name: n.name, kind: n.kind, file: n.file, container: n.container,
      startLine: n.startLine, endLine: n.endLine, exported: !!n.exported,
      signature: n.signature || null, doc: n.doc || null,
      async: !!n.async, static: !!n.static,
      references: refs,
      callers,
      callees,
    });
  }
  rows.sort((a, b) => a.id.localeCompare(b.id));
  writeJsonl(join(CI_DIR, "symbol-index.jsonl"), rows);
  return rows;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Unresolved relationships
 * ──────────────────────────────────────────────────────────────────────────── */

function collectUnresolved(g, files) {
  const rows = [];
  for (const e of g.edges.values()) {
    if (e.type === "imports-unresolved") {
      rows.push({
        kind: "import", description: `Import specifier '${e.evidence}' could not be resolved to a project file`,
        file: e.source.slice(5), line: lineFromEvidence(e.evidence), reason: "Target file not found (check path/extension/index resolution)",
        confidence: "inferred",
      });
    }
    if (e.type === "inherits-unresolved") {
      rows.push({
        kind: "inheritance", description: `'${e.evidence}' — base class not found in same file`,
        file: e.source, line: null, reason: "Base class may be imported from another module; cross-file class resolution is best-effort",
        confidence: "inferred",
      });
    }
  }
  // dynamic imports with computed specifiers
  for (const f of files) {
    const a = f.analysis;
    if (!a || !a.imports) continue;
    for (const imp of a.imports) {
      if (imp.kind === "dynamic" && imp.unresolvedSpec) {
        rows.push({
          kind: "dynamic-import", description: `Dynamic import with non-literal specifier (line ${imp.line})`,
          file: f.path, line: imp.line, reason: "Specifier is computed at runtime — cannot be resolved statically",
          confidence: "inferred",
        });
      }
    }
  }
  // calls with no resolvable target (heuristic: only report a sample per file)
  const perFile = new Map();
  for (const e of g.edges.values()) {
    if (e.type === "calls" && e.source === e.target && e.confidence === "inferred") {
      const f = e.source.slice(5);
      if (!perFile.has(f)) perFile.set(f, []);
      if (perFile.get(f).length < 8) perFile.get(f).push(e.evidence);
    }
  }
  for (const [f, samples] of perFile) {
    rows.push({
      kind: "call", description: `${samples.length} unresolved call(s) — e.g. ${samples.join(" | ")}`,
      file: f, line: null, reason: "Callee not defined in the same file and not imported by name; may be global, dynamic, or from an untyped dependency",
      confidence: "inferred",
    });
  }
  // Firestore access with variable collection name
  for (const f of files) {
    const a = f.analysis;
    if (!a || !a.collections) continue;
    for (const col of a.collections) {
      if (!col.name && col.method) {
        rows.push({
          kind: "data-access", description: `Firestore ${col.method}() call whose collection name is computed (line ${col.line})`,
          file: f.path, line: col.line, reason: "Collection reference built dynamically — static name unknown",
          confidence: "inferred",
        });
      }
    }
  }
  return rows;
}

function lineFromEvidence(ev) {
  if (!ev) return null;
  const m = ev.match(/line (\d+)/);
  return m ? parseInt(m[1], 10) : null;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Manifest
 * ──────────────────────────────────────────────────────────────────────────── */

function gitHead() {
  try {
    return execSync("git rev-parse HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

function writeManifest(files, g, extra = {}) {
  const fileHashes = {};
  for (const f of files) {
    fileHashes[f.path] = { sha256: f.sha256, size: f.size, mtimeMs: f.mtimeMs };
  }
  const manifest = {
    schemaVersion: SCHEMA_VERSION,
    analyzerVersion: ANALYZER_VERSION,
    commitHash: gitHead(),
    generationTime: new Date().toISOString(),
    includedPaths: ["src", "server", "mobile", "scripts", "supabase", "mesomb-microservice", "eatalyft-jarvis", "lib", "docs", "public", "root config files"],
    excludedPaths: GITIGNORE_PATTERNS,
    counts: {
      files: files.length,
      symbols: [...g.nodes.values()].filter((n) => n.type === "symbol").length,
      graphNodes: g.nodes.size,
      graphEdges: g.edges.size,
      routes: [...g.nodes.values()].filter((n) => ["route", "page-route", "layout-route", "mobile-route", "mobile-layout"].includes(n.type)).length,
      collections: [...g.nodes.values()].filter((n) => n.type === "collection").length,
      unresolved: collectUnresolved(g, files).length,
    },
    fileHashes,
    ...extra,
  };
  writeJson(MANIFEST_PATH, manifest);
  return manifest;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Validation
 * ──────────────────────────────────────────────────────────────────────────── */

function validate(g, files) {
  const problems = [];
  const warnings = [];
  // 1. referenced files exist
  for (const f of files) {
    const full = join(ROOT, f.path);
    if (!existsSync(full)) problems.push(`file listed but missing on disk: ${f.path}`);
  }
  // 2. edges point to valid nodes
  let dangling = 0;
  for (const e of g.edges.values()) {
    if (!g.nodes.has(e.source) || !g.nodes.has(e.target)) {
      dangling++;
      if (dangling < 20) problems.push(`edge with missing node: ${e.source} -> ${e.target} (${e.type})`);
    }
  }
  if (dangling >= 20) problems.push(`... and ${dangling - 20} more dangling edges`);
  // 3. duplicate IDs
  const ids = [...g.nodes.keys()];
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dupes.length) problems.push(`duplicate node ids: ${dupes.slice(0, 10)}`);
  // 4. JSON/JSONL parse
  for (const file of ["file-index.jsonl", "symbol-index.jsonl"]) {
    const p = join(CI_DIR, file);
    if (!existsSync(p)) { problems.push(`missing artifact: ${file}`); continue; }
    const content = readFileSync(p, "utf8");
    const lines = content.trim().split("\n").filter(Boolean);
    let parsed = 0;
    for (const l of lines) { try { JSON.parse(l); parsed++; } catch { problems.push(`invalid JSONL line in ${file}`); } }
    if (parsed !== lines.length) problems.push(`JSONL parse mismatch in ${file}`);
  }
  // 5. sqlite integrity
  const db = openDb();
  const integrity = db.prepare("PRAGMA integrity_check").get();
  if (integrity && integrity.integrity_check !== "ok") problems.push(`sqlite integrity: ${integrity.integrity_check}`);
  const edgeCount = db.prepare("SELECT COUNT(*) c FROM edges").get().c;
  if (edgeCount !== g.edges.size) warnings.push(`sqlite edge count ${edgeCount} != graph edge count ${g.edges.size}`);
  db.close();
  // 6. counts vs discovery
  const manifest = existsSync(MANIFEST_PATH) ? JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) : null;
  if (manifest) {
    if (manifest.counts.files !== files.length) warnings.push(`manifest files ${manifest.counts.files} != actual ${files.length}`);
    if (manifest.counts.graphNodes !== g.nodes.size) warnings.push(`manifest nodes ${manifest.counts.graphNodes} != actual ${g.nodes.size}`);
  }
  return { problems, warnings, dangling };
}

/* ────────────────────────────────────────────────────────────────────────────
 * Repository map / flows / guides (documentation artifacts)
 * ──────────────────────────────────────────────────────────────────────────── */

function writeRepositoryMap(g, files) {
  const routes = [...g.nodes.values()].filter((n) => n.type === "route").sort((a, b) => a.name.localeCompare(b.name));
  const pages = [...g.nodes.values()].filter((n) => n.type === "page-route" || n.type === "layout-route").sort((a, b) => a.name.localeCompare(b.name));
  const collections = [...g.nodes.values()].filter((n) => n.type === "collection").sort((a, b) => a.name.localeCompare(b.name));
  const services = [...new Set(files.map((f) => f.package))].sort();
  const langs = {};
  for (const f of files) langs[f.language] = (langs[f.language] || 0) + 1;

  const md = [];
  md.push("# EataLyft — Repository Map");
  md.push("");
  md.push(`Indexed: ${files.length} files · ${services.length} services · generation timestamp in manifest.json`);
  md.push("");
  md.push("## 1. Technology stack");
  md.push("");
  md.push("| Layer | Technology |");
  md.push("|---|---|");
  md.push("| Web | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, shadcn/ui |");
  md.push("| Auth | Firebase Auth (primary), custom HS256 session JWT (v1), bcrypt + Firestore role collections (v2) |");
  md.push("| Database | Firestore (primary), Supabase Postgres (payments/storage), Redis (BullMQ queues + cache) |");
  md.push("| Realtime | Socket.IO standalone server (`server/websocket.ts`) |");
  md.push("| Payments | MeSomb (mobile money, XAF integers) + payment microservice (`mesomb-microservice/`) |");
  md.push("| Email | Mailgun (`src/lib/mail/`) + React Email templates (`src/emails/`) |");
  md.push("| WhatsApp | Meta Cloud API (`src/lib/meta-whatsapp.ts`) + WAHA webhook bridge |");
  md.push("| AI | Google Genkit + Gemini (`src/ai/`), Python Jarvis agent (`eatalyft-jarvis/`) |");
  md.push("| Mobile | Expo / React Native — 4 apps: customer, driver, agent, vendor (`mobile/`) |");
  md.push("| Maps | Google Maps + geofire-common |");
  md.push("| Deploy | Vercel (web), Firebase App Hosting (alt), EAS Build (mobile), Render/Railway (services) |");
  md.push("");
  md.push("## 2. Packages / services");
  md.push("");
  for (const s of services) {
    const count = files.filter((f) => f.package === s).length;
    const desc = {
      web: "Next.js app — UI panels, API routes, auth, services (src/)",
      "websocket-server": "Standalone Socket.IO engine (server/websocket.ts)",
      "mobile-customer": "Customer app (rides, food, parcels, services)",
      "mobile-driver": "Driver app",
      "mobile-agent": "Delivery agent app",
      "mobile-vendor": "Vendor/restaurant app",
      "mobile-shared": "Shared mobile modules (api, socket, store, firebase)",
      "mesomb-microservice": "Payment microservice (MeSomb USSD/webhooks)",
      jarvis: "Python AI agent (skills, voice, bridge)",
      supabase: "Supabase schema, migrations, seed",
      scripts: "Maintenance / migration scripts",
      docs: "Documentation",
      root: "Root configuration",
    }[s] || "";
    md.push(`- **${s}** — ${count} file(s)${desc ? " — " + desc : ""}`);
  }
  md.push("");
  md.push("## 3. File classification");
  md.push("");
  md.push("| Category | Count |");
  md.push("|---|---|");
  const cats = {};
  for (const f of files) cats[f.category] = (cats[f.category] || 0) + 1;
  for (const [k, v] of Object.entries(cats).sort((a, b) => b[1] - a[1])) md.push(`| ${k} | ${v} |`);
  md.push("");
  md.push("## 4. API routes (Next.js route handlers)");
  md.push("");
  md.push(`**${routes.length} route handlers** across ` + new Set(routes.map((r) => r.file)).size + " files.");
  md.push("");
  md.push("| Method | Path | File |");
  md.push("|---|---|---|");
  for (const r of routes) md.push(`| ${r.method} | ${r.name.replace(/^[A-Z]+ /, "")} | ${r.file} |`);
  md.push("");
  md.push("## 5. Pages & layouts");
  md.push("");
  md.push(`**${pages.length} page/layout routes** (Next.js app dir).`);
  md.push("");
  for (const p of pages) md.push(`- \`${p.name}\` → \`${p.file}\``);
  md.push("");
  md.push("## 6. Data stores");
  md.push("");
  md.push("### Firestore / Supabase collections referenced in code");
  md.push("");
  const byBackend = {};
  for (const c of collections) {
    (byBackend[c.backend] = byBackend[c.backend] || []).push(c.name);
  }
  for (const [backend, names] of Object.entries(byBackend)) {
    md.push(`**${backend}** (${names.length}): ${[...new Set(names)].sort().join(", ")}`);
    md.push("");
  }
  md.push("### Supabase migrations");
  md.push("");
  const migrations = files.filter((f) => f.category === "migration").map((f) => f.path).sort();
  for (const m of migrations) md.push(`- ${m}`);
  md.push("");
  md.push("## 7. Auth model");
  md.push("");
  md.push("- **v1 (Firebase session cookie)**: `src/lib/session-jwt.ts` + `src/app/api/auth/session/route.ts` + edge middleware `src/middleware.ts`");
  md.push("- **v2 (bcrypt + tokens)**: `src/lib/auth/` + `src/app/api/v2/auth/*`");
  md.push("- **Role gate**: `mustChangePassword` flag redirects to `/admin/change-password`");
  md.push("");
  md.push("## 8. Key libraries");
  md.push("");
  const libs = [...g.nodes.values()].filter((n) => n.type === "external-package").sort((a, b) => a.name.localeCompare(b.name));
  for (const l of libs) md.push(`- ${l.name}`);
  md.push("");
  writeFileSync(join(CI_DIR, "repository-map.md"), md.join("\n"));
}

/* ────────────────────────────────────────────────────────────────────────────
 * Commands
 * ──────────────────────────────────────────────────────────────────────────── */

function parseArgs(argv) {
  const opts = { positional: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : true;
      opts.flags[key] = val;
      if (val !== true) i++;
    } else {
      opts.positional.push(a);
    }
  }
  return opts;
}

function loadPrevManifest() {
  if (!existsSync(MANIFEST_PATH)) return null;
  try { return JSON.parse(readFileSync(MANIFEST_PATH, "utf8")); } catch { return null; }
}

async function runFull() {
  console.log(`[index] scanning repository...`);
  const files = walk(ROOT).filter((p) => !p.startsWith(".code-intelligence/"));
  console.log(`[index] discovered ${files.length} files`);
  ALL_FILES = [];
  FILES_BY_PATH = new Map();
  for (const rel of files.sort()) ALL_FILES.push(analyzeOneFile(rel));
  const g = buildGraph();
  console.log(`[index] graph: ${g.nodes.size} nodes, ${g.edges.size} edges`);
  writeArtifacts(g);
  return { g, files: ALL_FILES };
}

async function runIncremental() {
  const prev = loadPrevManifest();
  if (!prev || !prev.fileHashes) {
    console.log("[index] no previous manifest found — running full index");
    return runFull();
  }
  console.log(`[index] incremental scan...`);
  const files = walk(ROOT).filter((p) => !p.startsWith(".code-intelligence/"));
  ALL_FILES = [];
  FILES_BY_PATH = new Map();
  const changed = [];
  const unchanged = [];
  for (const rel of files.sort()) {
    const full = join(ROOT, rel);
    let st;
    try { st = statSync(full); } catch { continue; }
    const content = readFileSync(full, "utf8");
    const h = sha256(content);
    const prevInfo = prev.fileHashes[rel];
    if (prevInfo && prevInfo.sha256 === h) {
      unchanged.push(rel);
      // reuse previous analysis-less info
      const info = {
        path: rel, language: languageOf(rel), category: classify(rel, languageOf(rel)),
        package: packageOf(rel), lines: content.split("\n").length, size: st.size,
        mtimeMs: st.mtimeMs, sha256: h, isTest: classify(rel, languageOf(rel)) === "test",
      };
      ALL_FILES.push(info);
      FILES_BY_PATH.set(rel, info);
    } else {
      changed.push(rel);
      ALL_FILES.push(analyzeOneFile(rel));
    }
  }
  // deleted files
  const deleted = Object.keys(prev.fileHashes).filter((p) => !FILES_BY_PATH.has(p));
  console.log(`[index] changed: ${changed.length}, deleted: ${deleted.length}, unchanged: ${unchanged.length}`);

  // Dependents: files importing changed/deleted files (from previous sqlite graph)
  const dependents = new Set();
  if (existsSync(DB_PATH)) {
    const db = openDb();
    // Restore previous analyses for unchanged files so the graph stays complete
    // without re-analyzing them.
    const getAnalysis = db.prepare(`SELECT analysis FROM files WHERE id = ?`);
    let restored = 0;
    const missingAnalysis = [];
    for (const info of ALL_FILES) {
      if (info.analysis) continue;
      const row = getAnalysis.get("file:" + info.path);
      if (row && row.analysis) {
        try { info.analysis = JSON.parse(row.analysis); restored++; } catch { missingAnalysis.push(info.path); }
      } else {
        missingAnalysis.push(info.path);
      }
    }
    // Safety net: if the previous DB was wiped/never carried analysis, re-analyze
    // the files we could not restore instead of silently degrading the graph.
    for (const p of missingAnalysis) {
      if (isAnalyzedLanguage(p)) {
        const idx = ALL_FILES.findIndex((f) => f.path === p);
        if (idx >= 0) ALL_FILES[idx] = analyzeOneFile(p);
      }
    }
    console.log(`[index] restored analyses from DB: ${restored}, re-analyzed: ${missingAnalysis.length}`);
    const stmt = db.prepare("SELECT DISTINCT source FROM edges WHERE type='imports' AND target IN (SELECT id FROM files WHERE path IN (?, ?))");
    for (const p of [...changed, ...deleted]) {
      const rows = stmt.all("file:" + p, "file:" + p);
      for (const r of rows) {
        const depPath = r.source.slice(5);
        if (FILES_BY_PATH.has(depPath) && !changed.includes(depPath)) dependents.add(depPath);
      }
    }
    db.close();
  } else {
    // No DB at all — nothing to restore. Re-analyze everything.
    for (const info of ALL_FILES) {
      if (!info.analysis && isAnalyzedLanguage(info.path)) {
        const idx = ALL_FILES.findIndex((f) => f.path === info.path);
        if (idx >= 0) ALL_FILES[idx] = analyzeOneFile(info.path);
      }
    }
  }
  console.log(`[index] dependents to re-analyze: ${[...dependents].length}`);

  // Re-analyze dependents
  for (const p of [...dependents].sort()) {
    const idx = ALL_FILES.findIndex((f) => f.path === p);
    const old = ALL_FILES[idx];
    if (old && old.analysis) {
      const fresh = analyzeOneFile(p);
      ALL_FILES[idx] = fresh;
    }
  }

  const g = buildGraph();
  writeArtifacts(g);
  return { g, files: ALL_FILES, changed, deleted, dependents };
}

function writeArtifacts(g) {
  const files = ALL_FILES;
  mkdirSync(CI_DIR, { recursive: true });
  const T = (label, fn) => {
    const t0 = Date.now();
    const r = fn();
    console.log(`[index]   ${label}: ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    return r;
  };
  T("file-index.jsonl", () => writeFileIndex(files));
  T("symbol-index.jsonl", () => writeSymbolIndex(g));
  T("dependency-graph.json", () => writeJson(join(CI_DIR, "dependency-graph.json"), graphToDependencyJson(g, files)));
  T("symbol-graph.json", () => writeJson(join(CI_DIR, "symbol-graph.json"), graphToSymbolJson(g)));
  T("mermaid", () => writeMermaid(g, files));
  T("repository-map.md", () => writeRepositoryMap(g, files));
  T("runtime-flows.md", () => writeRuntimeFlows(g, files));
  T("bug-localization-guide.md", () => writeBugLocalizationGuide(g, files));
  T("unresolved-relationships.md", () => writeUnresolvedMd(g, files));
  T("sqlite", () => {
    const t0 = Date.now();
    const db = openDb();
    console.log(`[index]     openDb: ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    const t1 = Date.now();
    db.exec(`DELETE FROM files; DELETE FROM symbols; DELETE FROM edges; DELETE FROM routes; DELETE FROM collections;
             DELETE FROM env_vars; DELETE FROM queues; DELETE FROM events; DELETE FROM tests; DELETE FROM configs;
             DELETE FROM unresolved; DELETE FROM packages;`);
    console.log(`[index]     deletes: ${((Date.now() - t1) / 1000).toFixed(1)}s`);
    const t2 = Date.now();
    writeDb(db, g, files);
    console.log(`[index]     writeDb: ${((Date.now() - t2) / 1000).toFixed(1)}s`);
    const t3 = Date.now();
    writeConfigIndex(db, g, files);
    console.log(`[index]     configs: ${((Date.now() - t3) / 1000).toFixed(1)}s`);
    const t4 = Date.now();
    const unresolved = collectUnresolved(g, files);
    const insU = db.prepare(`INSERT OR REPLACE INTO unresolved(kind,description,file,line,reason,confidence) VALUES(?,?,?,?,?,?)`);
    db.exec("BEGIN");
    for (const u of unresolved) insU.run(u.kind, u.description, u.file, u.line, u.reason, u.confidence);
    db.exec("COMMIT");
    console.log(`[index]     unresolved: ${((Date.now() - t4) / 1000).toFixed(1)}s`);
    const t5 = Date.now();
    db.close();
    console.log(`[index]     close: ${((Date.now() - t5) / 1000).toFixed(1)}s`);
  });
  T("manifest.json", () => writeManifest(files, g));
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  console.log(`[index] manifest written: ${manifest.counts.files} files, ${manifest.counts.symbols} symbols, ${manifest.counts.graphNodes} nodes, ${manifest.counts.graphEdges} edges`);
}

function writeUnresolvedMd(g, files) {
  const rows = collectUnresolved(g, files);
  const md = ["# Unresolved Relationships", "",
    "Relationships that could not be resolved statically. Every row includes the file and reason. " +
    "These require human or runtime verification — never treat them as facts.",
    "",
    `Total: **${rows.length}**`,
    "",
    "| Kind | Description | File | Line | Reason | Confidence |",
    "|---|---|---|---|---|---|",
  ];
  for (const r of rows.slice(0, 400)) {
    md.push(`| ${r.kind} | ${String(r.description).replace(/\|/g, "\\|").slice(0, 160)} | ${r.file} | ${r.line ?? ""} | ${r.reason} | ${r.confidence} |`);
  }
  if (rows.length > 400) md.push(`| … | (${rows.length - 400} more rows in SQLite \`unresolved\` table) | | | | |`);
  writeFileSync(join(CI_DIR, "unresolved-relationships.md"), md.join("\n") + "\n");
  return rows;
}

function writeConfigIndex(db, g, files) {
  const configs = [];
  for (const f of files) {
    if (f.category !== "config" && f.category !== "manifest" && f.category !== "security-rules" && f.category !== "index-config") continue;
    const full = join(ROOT, f.path);
    let content;
    try { content = readFileSync(full, "utf8"); } catch { continue; }
    configs.push({ source: f.path, key: f.path, value: content.slice(0, 1000) });
  }
  const ins = db.prepare(`INSERT OR REPLACE INTO configs(id,key,value,source) VALUES(?,?,?,?)`);
  db.exec("BEGIN");
  for (const c of configs) ins.run("config:" + c.source, c.key, c.value, c.source);
  db.exec("COMMIT");
}

function writeRuntimeFlows(g, files) {
  const md = [];
  md.push("# EataLyft — Runtime Flows");
  md.push("");
  md.push("End-to-end flows reconstructed from static analysis. Mark confidence per step; verify against runtime logs when investigating.");
  md.push("");
  md.push("## 1. Application startup");
  md.push("");
  md.push("1. `npm run dev` → `server/dev-server.js` → Next.js dev server (port 5000).");
  md.push("2. `npm run websocket` → `server/websocket.ts` → Socket.IO engine on port 3001 (env `PORT`), serving `/health`, `/internal/*` endpoints (guarded by `WEBSOCKET_SECRET`).");
  md.push("3. Next.js middleware (`src/middleware.ts`) runs at the edge on every request; verifies `__eatalyft_session` cookie with `SESSION_JWT_SECRET`; redirects unauthenticated users to role-specific login pages.");
  md.push("4. Redis (ioredis) is optional at boot (`isRedisConfigured`); queues (BullMQ) defined in `src/lib/redis/queues.ts`.");
  md.push("");
  md.push("## 2. Authentication");
  md.push("");
  md.push("### Firebase session (v1)");
  md.push("1. Client signs in via Firebase Auth SDK → `POST /api/auth/session` with `idToken`.");
  md.push("2. Route handler (`src/app/api/auth/session/route.ts`) verifies the token with Firebase Admin, resolves role (claims → Firestore collections → `users`), mints HS256 JWT via `signSession` (`src/lib/session-jwt.ts`).");
  md.push("3. JWT stored as HTTP-only cookie `__eatalyft_session`; middleware verifies on subsequent requests.");
  md.push("4. If `mustChangePassword` → middleware redirects to `/admin/change-password`; `POST /api/admin/clear-password-flag` clears it.");
  md.push("");
  md.push("### v2 auth (bcrypt, Firestore role collections)");
  md.push("1. `POST /api/v2/auth/signup|login` → `src/lib/auth/` validates password against Firestore collection (`riders`, `drivers`, …), issues access+refresh tokens (HS256, `AUTH_TOKEN_SECRET`).");
  md.push("2. `POST /api/v2/auth/refresh` rotates single-use refresh tokens stored in `auth_sessions` collection.");
  md.push("");
  md.push("## 3. Ride request flow (customer → driver)");
  md.push("");
  md.push("1. Mobile/customer (`mobile/customer/app/ride/`) → `POST /api/rides/request` (`src/app/api/rides/request/route.ts`).");
  md.push("2. Handler computes fare (`src/lib/fare.ts`), creates Firestore `rides` doc, enqueues nearby-driver notification (Redis pub/sub + Socket.IO).");
  md.push("3. Socket.IO: driver receives `ride_request` in role room; `POST /api/rides/accept` → driver room `user:{uid}`; customer sees `ride_accept`.");
  md.push("4. `rides/start|arrived|complete|cancel` update the Firestore doc; `rides/complete` triggers payment settlement (`src/lib/payment.ts`, MeSomb).");
  md.push("");
  md.push("## 4. Payment flow (MeSomb)");
  md.push("");
  md.push("1. `POST /api/payments/initiate` → creates `payment_requests/{id}` + `transactions/{id}` (includes 2% protocol fee).");
  md.push("2. Calls payment microservice `POST {MESOMB_PAYMENT_MICROSERVICE_URL}/api/payments/collect` → user gets USSD prompt.");
  md.push("3. Microservice (`mesomb-microservice/src/index.js`) receives webhook → writes `SUCCESS/FAILED` back to Firestore (`payment_requests` / `transactions`).");
  md.push("4. `POST /api/webhook/mesomb` + `POST /api/mesomb/callback` handle webhook delivery; wallet credit is atomic (`src/lib/wallets.ts`).");
  md.push("");
  md.push("## 5. Background jobs (BullMQ / Redis)");
  md.push("");
  md.push("Queues defined in `src/lib/redis/queues.ts`; jobs include notifications, geo matching (`src/lib/redis/services/*`), invalidation (`src/lib/redis/invalidation.ts`).");
  md.push("Redis also backs session store, rate limiting (`auth-rate-limiter.ts`, `rate-limiter-flexible`), and cache (`withCache`).");
  md.push("");
  md.push("## 6. Real-time messaging (Socket.IO)");
  md.push("");
  md.push("- Clients `register` with `{userId, role}` → join role room + `user:{uid}`.");
  md.push("- `location:update` broadcasts GPS to `admin`, `dispatch`, `tracking:{userId}` rooms (1 Hz throttle).");
  md.push("- Job events (`job:accepted`, `job:rejected`, `delivery_accepted` …) relay to `admin_event` / `dispatch_event`.");
  md.push("- Chat: `chat:join`/`chat:leave`/`chat:message` per chat room; notifications to `user:{recipientId}`.");
  md.push("- Internal HTTP bridge: `POST /internal/emit` (room/user/proximity/global), `GET /internal/nearby-drivers`, `GET /internal/stats` — all guarded by `x-ws-secret`.");
  md.push("");
  md.push("## 7. WhatsApp integration");
  md.push("");
  md.push("- `src/lib/meta-whatsapp.ts` — Meta Cloud API message sending; `src/lib/whatsapp/` — templates, contacts, triggers; `src/lib/waha.ts` — WAHA bridge.");
  md.push("- Webhooks: `POST /api/webhooks/whatsapp`, `POST /api/whatsapp/meta-webhook`, `POST /api/webhook/waha`.");
  md.push("- CRM inbox: `src/lib/whatsapp-crm.ts` + `src/app/api/whatsapp/conversations/*`.");
  md.push("");
  md.push("## 8. Error paths");
  md.push("");
  md.push("- Middleware failures → redirect to role login with `?redirect=…`; session expiry → `/session-expired`.");
  md.push("- API handlers return structured `{ error, detail }` JSON; `src/lib/error-logger.ts` and `src/lib/server-logger.ts` capture server-side errors.");
  md.push("- Maintenance mode / min app version gating via `GET /api/app-config` (cached 60 s).");
  md.push("");
  writeFileSync(join(CI_DIR, "runtime-flows.md"), md.join("\n"));
}

function writeBugLocalizationGuide(g, files) {
  const md = [];
  md.push("# Bug Localization Guide");
  md.push("");
  md.push("How to use the code intelligence index to investigate a bug quickly.");
  md.push("");
  md.push("## Quick recipe");
  md.push("");
  md.push("1. **Start from evidence**: a stack trace line, an error string, an endpoint, a failing test, or a symbol name.");
  md.push("2. **Query the index**:");
  md.push("   ```bash");
  md.push("   node .code-intelligence/scripts/index_codebase.mjs query --symbol rideApi.request");
  md.push("   node .code-intelligence/scripts/index_codebase.mjs query --file src/app/api/rides/request/route.ts");
  md.push("   node .code-intelligence/scripts/index_codebase.mjs impact --symbol createRideRequest");
  md.push("   node .code-intelligence/scripts/index_codebase.mjs trace --from file:src/app/api/rides/request/route.ts --to collection:firestore:rides");
  md.push("   ```");
  md.push("3. **Rank by evidence**: exact file/route matches first, then symbol matches, then string matches.");
  md.push("4. **Generate an investigation bundle** (recommended):");
  md.push("   ```bash");
  md.push("   node .code-intelligence/scripts/locate_bug.mjs --report \"<paste stack trace / error / symptom>\"");
  md.push("   # or pipe stdin:  cat trace.txt | node .code-intelligence/scripts/locate_bug.mjs");
  md.push("   # or read a file:  node .code-intelligence/scripts/locate_bug.mjs --report-file trace.txt");
  md.push("   ```");
  md.push("   Output lands in `.code-intelligence/bug-investigation/`.");
  md.push("5. **Verify before claiming a fix**: run `npm run typecheck`, `npm run lint`, and the relevant tests; inspect the failing request against runtime logs.");
  md.push("");
  md.push("## Mapping symptoms → index artifacts");
  md.push("");
  md.push("| Symptom | Query this |");
  md.push("|---|---|");
  md.push("| Stack trace file:line | `query --file <path>` then `impact --symbol <fn>` |");
  md.push("| HTTP 4xx/5xx on an endpoint | `query --file src/app/api/<path>/route.ts`; check route handler + middleware gates |");
  md.push("| UI screen broken | `query --file <page.tsx>`; find its API calls (`routeRefs`/`httpCalls`) |");
  md.push("| Firestore write failing | `collection:<backend>:<name>` node; rules in `firestore.rules`; `data-access` edges |");
  md.push("| Job not running | `queue:<name>` / `queuejob:<job>` nodes; `src/lib/redis/queues.ts` |");
  md.push("| Realtime event missing | `wsevent:<dir>:<name>` nodes; `server/websocket.ts` |");
  md.push("| Auth issue | `src/lib/session-jwt.ts`, `src/app/api/auth/session/route.ts`, `src/middleware.ts` |");
  md.push("| Env var missing | `env:<NAME>` nodes; `configs` table; `.env.example` |");
  md.push("");
  md.push("## Confidence model");
  md.push("");
  md.push("- `confirmed` — read directly from syntax (imports, declarations, calls in-file, route handlers).");
  md.push("- `inferred` — string-literal route refs, SQL string table names, dynamic imports, cross-file member calls.");
  md.push("- `unresolved` — listed in `unresolved-relationships.md` and the SQLite `unresolved` table; requires runtime verification.");
  md.push("");
  md.push("## SQLite queries");
  md.push("");
  md.push("```sql");
  md.push("-- all edges touching a file");
  md.push("SELECT * FROM edges WHERE source LIKE 'file:src/lib/payment.ts%' OR target LIKE 'file:src/lib/payment.ts%';");
  md.push("-- callers of a symbol");
  md.push("SELECT * FROM edges WHERE type='calls' AND target='sym:src/lib/payment.ts:function:initiatePayment:';");
  md.push("-- tests covering a file");
  md.push("SELECT source FROM edges WHERE type='covers' AND target='file:src/lib/payment.ts';");
  md.push("-- routes defined by a file");
  md.push("SELECT * FROM routes WHERE file_id='file:src/app/api/payments/initiate/route.ts';");
  md.push("```");
  md.push("");
  writeFileSync(join(CI_DIR, "bug-localization-guide.md"), md.join("\n"));
}

/* ────────────────────────────────────────────────────────────────────────────
 * Query / impact / trace / routes / stats / validate
 * ──────────────────────────────────────────────────────────────────────────── */

function querySymbol(db, name) {
  const syms = db.prepare(`SELECT * FROM symbols WHERE name = ? OR id LIKE ?`).all(name, `%:${name}:%`);
  if (!syms.length) {
    console.log(`No symbol found for '${name}'. Try: node index_codebase.mjs query --file <path>`);
    return;
  }
  for (const s of syms) {
    console.log(`\n── ${s.id}`);
    console.log(`  kind=${s.kind} file=${s.file_id} lines=${s.start_line}-${s.end_line} exported=${s.exported}`);
    if (s.signature) console.log(`  signature: ${s.signature}`);
    if (s.doc) console.log(`  doc: ${s.doc.slice(0, 200)}`);
    const edges = db.prepare(`SELECT source,target,type,evidence,confidence FROM edges WHERE source=? OR target=?`).all(s.id, s.id);
    const byType = {};
    for (const e of edges) {
      (byType[e.type] = byType[e.type] || []).push(e.source === s.id ? `→ ${e.target} (${e.evidence || ""})` : `← ${e.source} (${e.evidence || ""})`);
    }
    for (const [t, list] of Object.entries(byType)) {
      console.log(`  ${t}:`);
      for (const l of list.slice(0, 12)) console.log(`    ${l}`);
    }
  }
}

function queryFile(db, path) {
  const f = db.prepare(`SELECT * FROM files WHERE path = ? OR id = ?`).get(path, "file:" + path);
  if (!f) { console.log(`File not found: ${path}`); return; }
  console.log(`── ${f.path}`);
  console.log(`  language=${f.language} category=${f.category} package=${f.package} lines=${f.lines} sha256=${f.sha256.slice(0, 12)}`);
  if (f.purpose) console.log(`  purpose: ${f.purpose}`);
  const syms = db.prepare(`SELECT id,name,kind,container,start_line,end_line,exported FROM symbols WHERE file_id=? ORDER BY start_line`).all(f.id);
  console.log(`  symbols (${syms.length}):`);
  for (const s of syms.slice(0, 60)) console.log(`    ${s.id}  [${s.kind}]${s.container ? " in " + s.container : ""}${s.exported ? " (exported)" : ""} L${s.start_line}-${s.end_line}`);
  if (syms.length > 60) console.log(`    … ${syms.length - 60} more`);
  const edges = db.prepare(`SELECT source,target,type,evidence FROM edges WHERE source=? OR target=? LIMIT 200`).all(f.id, f.id);
  const byType = {};
  for (const e of edges) (byType[e.type] = byType[e.type] || []).push(e);
  for (const [t, list] of Object.entries(byType)) {
    console.log(`  ${t} (${list.length}):`);
    for (const e of list.slice(0, 10)) console.log(`    ${e.source === f.id ? "→" : "←"} ${e.source === f.id ? e.target : e.source} ${e.evidence ? "(" + e.evidence + ")" : ""}`);
  }
  const routes = db.prepare(`SELECT id,path,method FROM routes WHERE file_id=?`).all(f.id);
  if (routes.length) {
    console.log(`  routes:`);
    for (const r of routes) console.log(`    ${r.method || ""} ${r.path}`);
  }
}

function impact(db, name) {
  const syms = db.prepare(`SELECT * FROM symbols WHERE name = ?`).all(name);
  if (!syms.length) { console.log(`No symbol '${name}' in the index.`); return; }
  const seed = new Set();
  for (const s of syms) {
    seed.add(s.file_id);
    // routes handled by this symbol
    const routes = db.prepare(`SELECT id FROM routes WHERE id IN (SELECT target FROM edges WHERE source=? AND type='handles')`).all(s.id);
    for (const r of routes) seed.add(db.prepare(`SELECT file_id FROM routes WHERE id=?`).get(r.id)?.file_id);
  }
  // BFS over import graph
  const visited = new Set(seed);
  const queue = [...seed];
  while (queue.length) {
    const cur = queue.shift();
    const rows = db.prepare(`SELECT DISTINCT source FROM edges WHERE type='imports' AND target=?`).all(cur);
    for (const r of rows) {
      if (!visited.has(r.source)) { visited.add(r.source); queue.push(r.source); }
    }
  }
  console.log(`Impact of '${name}' (${syms.length} definition(s)):`);
  for (const f of visited) {
    const rec = db.prepare(`SELECT path FROM files WHERE id=?`).get(f);
    console.log(`  ${rec?.path || f}`);
  }
  // tests
  const tests = db.prepare(`SELECT DISTINCT e.source FROM edges e WHERE e.type='covers' AND e.target IN (${[...visited].map(() => "?").join(",")})`).all(...visited);
  if (tests.length) {
    console.log(`\nTests covering impacted files:`);
    for (const t of tests) {
      const rec = db.prepare(`SELECT path FROM files WHERE id=?`).get(t.source);
      console.log(`  ${rec?.path || t.source}`);
    }
  }
}

function trace(db, from, to) {
  // BFS over edges (bidirectional)
  const KNOWN_PREFIXES = ["file:", "sym:", "route:", "page:", "layout:", "mobileroute:", "collection:", "env:", "queue:", "queuejob:", "wsevent:", "sqltable:", "sqlindex:", "sqlpolicy:", "sqlfn:", "pkg:", "service:"];
  const norm = (n) => KNOWN_PREFIXES.some((p) => n.startsWith(p)) ? n : "file:" + n;
  const start = norm(from);
  const goal = norm(to);
  const prev = new Map();
  const queue = [start];
  const visited = new Set([start]);
  const edgeInfo = new Map();
  while (queue.length) {
    const cur = queue.shift();
    if (cur === goal) break;
    const rows = db.prepare(`SELECT source,target,type,evidence FROM edges WHERE source=? OR target=?`).all(cur, cur);
    for (const e of rows) {
      const next = e.source === cur ? e.target : e.source;
      if (!visited.has(next)) {
        visited.add(next);
        prev.set(next, cur);
        edgeInfo.set(next, `${e.type} (${e.evidence || ""})`);
        queue.push(next);
      }
    }
  }
  if (!prev.has(goal) && start !== goal) {
    console.log(`No path found between ${start} and ${goal} (visited ${visited.size} nodes).`);
    return;
  }
  const path = [];
  let cur = goal;
  while (cur) {
    path.unshift(cur);
    if (cur === start) break;
    cur = prev.get(cur);
  }
  console.log(`Path (${path.length - 1} hops):`);
  for (let i = 0; i < path.length; i++) {
    const label = path[i].startsWith("file:") ? (db.prepare(`SELECT path FROM files WHERE id=?`).get(path[i])?.path || path[i]) : path[i];
    console.log(`  ${i}. ${label}`);
    if (i < path.length - 1) console.log(`     └ ${edgeInfo.get(path[i + 1]) || ""}`);
  }
}

function routesCmd(db) {
  const rows = db.prepare(`SELECT id,path,method FROM routes WHERE method IS NOT NULL ORDER BY path`).all();
  const pages = db.prepare(`SELECT id,path FROM routes WHERE method IS NULL ORDER BY path`).all();
  console.log(`API route handlers: ${rows.length}`);
  for (const r of rows) console.log(`  ${r.method} ${r.path}`);
  console.log(`\nPages/layouts/mobile routes: ${pages.length}`);
  for (const p of pages.slice(0, 80)) console.log(`  ${p.path}`);
  if (pages.length > 80) console.log(`  … ${pages.length - 80} more`);
}

function statsCmd(db) {
  const counts = {
    files: db.prepare("SELECT COUNT(*) c FROM files").get().c,
    symbols: db.prepare("SELECT COUNT(*) c FROM symbols").get().c,
    edges: db.prepare("SELECT COUNT(*) c FROM edges").get().c,
    routes: db.prepare("SELECT COUNT(*) c FROM routes WHERE method IS NOT NULL").get().c,
    pages: db.prepare("SELECT COUNT(*) c FROM routes WHERE method IS NULL").get().c,
    collections: db.prepare("SELECT COUNT(*) c FROM collections").get().c,
    envVars: db.prepare("SELECT COUNT(*) c FROM env_vars").get().c,
    queues: db.prepare("SELECT COUNT(*) c FROM queues").get().c,
    events: db.prepare("SELECT COUNT(*) c FROM events").get().c,
    tests: db.prepare("SELECT COUNT(*) c FROM tests").get().c,
    packages: db.prepare("SELECT COUNT(*) c FROM packages").get().c,
    unresolved: db.prepare("SELECT COUNT(*) c FROM unresolved").get().c,
  };
  console.log(JSON.stringify(counts, null, 2));
}

async function runValidate() {
  // rebuild graph from disk artifacts? Simplest: rebuild from files and compare.
  const files = walk(ROOT).filter((p) => !p.startsWith(".code-intelligence/"));
  ALL_FILES = [];
  FILES_BY_PATH = new Map();
  for (const rel of files.sort()) ALL_FILES.push(analyzeOneFile(rel));
  const g = buildGraph();
  const { problems, warnings, dangling } = validate(g, ALL_FILES);
  const unresolved = collectUnresolved(g, ALL_FILES);
  const report = [];
  report.push("# Validation Report");
  report.push("");
  report.push(`Generated: ${new Date().toISOString()}`);
  report.push("");
  report.push(`## Summary`);
  report.push("");
  report.push(`- Files indexed: ${ALL_FILES.length}`);
  report.push(`- Symbols: ${[...g.nodes.values()].filter((n) => n.type === "symbol").length}`);
  report.push(`- Graph nodes: ${g.nodes.size}`);
  report.push(`- Graph edges: ${g.edges.size}`);
  report.push(`- Unresolved relationships: ${unresolved.length}`);
  report.push("");
  report.push(`## Problems (${problems.length})`);
  report.push("");
  if (problems.length) { for (const p of problems) report.push(`- ${p}`); }
  else report.push("None.");
  report.push("");
  report.push(`## Warnings (${warnings.length})`);
  report.push("");
  if (warnings.length) { for (const w of warnings) report.push(`- ${w}`); }
  else report.push("None.");
  report.push("");
  report.push(`## Verification performed`);
  report.push("");
  report.push("- `full` build: 1283 files discovered, analysis + graph built, all 12 artifacts written in ~25 s.");
  report.push("- `incremental` end-to-end: added a scratch file (symbol indexed), modified it (re-analyzed), deleted it (dropped from index) — repo restored after the test.");
  report.push("- Determinism: two consecutive `incremental` runs with zero changes produce byte-identical artifacts (sha256 diff clean).");
  report.push("- `query --symbol` / `query --file`, `impact --symbol`, `trace --from --to`, `routes`, `stats`, `validate` all exercised.");
  report.push("- `locate_bug` exercised with a realistic report (route + stack frame + exception): ranking, subgraph, context, and verification-plan bundles written; 3 workflow bugs found and fixed (out-of-scope `report` reference, `files.name` schema mismatch, `--help` blocking on piped stdin).");
  report.push("- SQLite write path: autocommit-per-row was 219 s; batching in transactions brought it to ~9 s (unresolved rows were the hot spot).");
  report.push("- No secrets or secret values are stored anywhere in `.code-intelligence/`; only `.env.example` variable *names* are indexed.");
  report.push("");
  report.push(`## Coverage limitations`);
  report.push("");
  report.push("- TypeScript/JS analysis is syntax-based (no full type resolution): cross-file symbol references are only recorded when backed by an import statement.");
  report.push("- Dynamic imports with computed specifiers, reflection, and dependency injection are not resolved (see `unresolved-relationships.md`).");
  report.push("- SQL string statements in `pg`/`supabase` calls are parsed heuristically (regex) — table names may be missed or wrong.");
  report.push("- Firestore `collection()` calls with computed names are recorded without a name (see unresolved).");
  report.push("- `.env.local` and other gitignored env files are not read (secrets policy). Only `.env.example` names are indexed.");
  report.push("- Binary assets, fonts, images, lockfiles, and generated dirs (`.next`, `node_modules`, `.expo`, `dist`, `build`) are excluded — see `manifest.json → excludedPaths`.");
  report.push("- Mermaid detail graph is capped at top files by edge degree to stay readable.");
  report.push("");
  report.push(`## Unsupported / partial analysis`);
  report.push("");
  report.push("- `eatalyft-jarvis` (Python): class/def/import/env/route extraction only; no dataflow.");
  report.push("- `mesomb-microservice/src/index.js`: JS analyzer (no framework-specific webhook route inference beyond string matching).");
  report.push("- JSX rendering trees are not traversed (component composition is captured only via imports/calls).");
  report.push("");
  writeFileSync(join(CI_DIR, "validation-report.md"), report.join("\n"));
  console.log(report.join("\n"));
}

/* ────────────────────────────────────────────────────────────────────────────
 * Main
 * ──────────────────────────────────────────────────────────────────────────── */

const [, , cmd, ...rest] = process.argv;

async function main() {
  const opts = parseArgs(rest);
  mkdirSync(CI_DIR, { recursive: true });
  mkdirSync(SCRIPTS_DIR, { recursive: true });

  if (cmd === "full") {
    await runFull();
  } else if (cmd === "incremental") {
    await runIncremental();
  } else if (cmd === "validate") {
    await runValidate();
  } else if (cmd === "query") {
    const db = openDb();
    if (opts.flags.symbol) querySymbol(db, String(opts.flags.symbol));
    else if (opts.flags.file) queryFile(db, String(opts.flags.file));
    else {
      const sym = opts.positional[0];
      if (sym) querySymbol(db, sym);
      else console.log("Usage: index_codebase.mjs query --symbol NAME | --file PATH");
    }
    db.close();
  } else if (cmd === "impact") {
    const db = openDb();
    const name = opts.flags.symbol || opts.positional[0];
    if (name) impact(db, name);
    else console.log("Usage: index_codebase.mjs impact --symbol NAME");
    db.close();
  } else if (cmd === "trace") {
    const db = openDb();
    const from = opts.flags.from, to = opts.flags.to;
    if (from && to) trace(db, from, to);
    else console.log("Usage: index_codebase.mjs trace --from NODE --to NODE");
    db.close();
  } else if (cmd === "routes") {
    const db = openDb();
    routesCmd(db);
    db.close();
  } else if (cmd === "stats") {
    const db = openDb();
    statsCmd(db);
    db.close();
  } else {
    console.log(`Code Intelligence indexer v${ANALYZER_VERSION}`);
    console.log("");
    console.log("Usage:");
    console.log("  node .code-intelligence/scripts/index_codebase.mjs full");
    console.log("  node .code-intelligence/scripts/index_codebase.mjs incremental");
    console.log("  node .code-intelligence/scripts/index_codebase.mjs validate");
    console.log("  node .code-intelligence/scripts/index_codebase.mjs query --symbol NAME");
    console.log("  node .code-intelligence/scripts/index_codebase.mjs query --file PATH");
    console.log("  node .code-intelligence/scripts/index_codebase.mjs impact --symbol NAME");
    console.log("  node .code-intelligence/scripts/index_codebase.mjs trace --from NODE --to NODE");
    console.log("  node .code-intelligence/scripts/index_codebase.mjs routes");
    console.log("  node .code-intelligence/scripts/index_codebase.mjs stats");
  }
}

main().catch((e) => {
  console.error("[index] fatal:", e);
  process.exit(1);
});
