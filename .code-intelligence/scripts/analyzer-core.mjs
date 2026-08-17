/**
 * analyzer-core.mjs — zero-dependency static analysis core for the Code Intelligence index.
 *
 * Implements:
 *   - tokenize(src)           — string/comment/template-aware lexer
 *   - analyzeTs(src, path)    — declarations, imports, exports, calls, patterns
 *   - analyzePython(src,path) — classes, defs, imports, routes, env refs
 *   - analyzeSql(src,path)    — tables, columns, indexes, policies, functions
 *   - analyzeFirestoreRules(src) — match paths + allow rules
 *
 * Everything is conservative: only facts that can be read directly from syntax
 * are recorded, each with a confidence level and an evidence location.
 */

const IDENT_RE = /[A-Za-z_$][A-Za-z0-9_$]*/y;
const NUMBER_RE = /(?:0[xX][0-9a-fA-F]+|0[bB][01]+|0[oO][0-7]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y;
const PUNCT3 = [">>>"];
const PUNCT2 = ["=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<", ">>", "**", "..."];
const PUNCT1 = "(){}[];,:.<>+-*/%&|^!?=~@#";

/** Keywords after which a `/` starts a regex literal, not division. */
const REGEX_PRECEDING_KEYWORDS = new Set([
  "return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw",
  "case", "do", "else", "yield", "await", "extends", "implements",
]);

function computeLineStarts(src) {
  const starts = [0];
  for (let i = 0; i < src.length; i++) {
    if (src[i] === "\n") starts.push(i + 1);
  }
  return starts;
}

function lineAt(lineStarts, offset) {
  let lo = 0, hi = lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lineStarts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/**
 * Tokenize JavaScript/TypeScript source.
 * Token kinds: ident, number, string, template, punct, regex, comment.
 * Comment tokens carry `doc: true` for /** *\/ style blocks.
 */
export function tokenize(src) {
  const tokens = [];
  const lineStarts = computeLineStarts(src);
  const line = (off) => lineAt(lineStarts, off);
  const n = src.length;
  let i = 0;

  const push = (type, value, start, end) => {
    tokens.push({ type, value, start, end, line: line(start) });
  };

  /** Returns true if a `/` at position p starts a regex literal. */
  const isRegexStart = (p) => {
    let j = p - 1;
    while (j >= 0 && /\s/.test(src[j])) j--;
    if (j < 0) return true;
    const c = src[j];
    if (c === ")" || c === "]" || c === "}" ) {
      // Look at the last token we pushed instead — more reliable.
      if (tokens.length === 0) return false;
      const prev = tokens[tokens.length - 1];
      if (prev.type === "ident" || prev.type === "number" || prev.type === "string" ||
          prev.type === "template" || prev.type === "regex" ||
          (prev.type === "punct" && (prev.value === ")" || prev.value === "]" || prev.value === "}"))) {
        return false;
      }
      return true;
    }
    if (c === "}" && tokens.length && tokens[tokens.length - 1].type === "punct" && tokens[tokens.length - 1].value === "}") {
      return false;
    }
    if (/[A-Za-z0-9_$]/.test(c)) return false; // division after identifier/number
    return true; // after operators, punctuation, start of file
  };

  const scanRegex = (start) => {
    let j = start + 1;
    let inClass = false;
    while (j < n) {
      const c = src[j];
      if (c === "\\") { j += 2; continue; }
      if (c === "[") inClass = true;
      else if (c === "]") inClass = false;
      else if (c === "/" && !inClass) break;
      else if (c === "\n") return null; // unterminated — not a regex
      j++;
    }
    if (j >= n) return null;
    let k = j + 1;
    while (k < n && /[a-z]/i.test(src[k])) k++;
    return { end: k, value: src.slice(start, k) };
  };

  const scanString = (start, quote) => {
    let j = start + 1;
    while (j < n) {
      const c = src[j];
      if (c === "\\") { j += 2; continue; }
      if (c === quote) return { end: j + 1, value: src.slice(start, j + 1) };
      if (c === "\n") return { end: j, value: src.slice(start, j) }; // unterminated
      j++;
    }
    return { end: n, value: src.slice(start) };
  };

  const scanTemplate = (start) => {
    // Backtick template with ${...} interpolation. Strings inside interpolation
    // are skipped heuristically; backticks inside interpolation are not handled.
    let j = start + 1;
    let interpolDepth = 0;
    while (j < n) {
      const c = src[j];
      if (c === "\\") { j += 2; continue; }
      if (c === "$" && src[j + 1] === "{" && interpolDepth === 0) {
        interpolDepth = 1;
        j += 2;
        continue;
      }
      if (interpolDepth > 0) {
        if (c === "{") interpolDepth++;
        else if (c === "}") interpolDepth--;
        j++;
        continue;
      }
      if (c === "`") return { end: j + 1, value: src.slice(start, j + 1) };
      if (c === "\n") { j++; continue; }
      j++;
    }
    return { end: n, value: src.slice(start) };
  };

  while (i < n) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }

    // Comments
    if (c === "/" && src[i + 1] === "/") {
      let j = i + 2;
      while (j < n && src[j] !== "\n") j++;
      push("comment", src.slice(i, j), i, j);
      i = j;
      continue;
    }
    if (c === "/" && src[i + 1] === "*") {
      let j = i + 2;
      const doc = src[i + 2] === "*";
      while (j < n && !(src[j] === "*" && src[j + 1] === "/")) j++;
      const end = Math.min(j + 2, n);
      push("comment", src.slice(i, end), i, end);
      if (doc) tokens[tokens.length - 1].doc = true;
      i = end;
      continue;
    }

    // Strings
    if (c === '"' || c === "'") {
      const r = scanString(i, c);
      push("string", r.value, i, r.end);
      i = r.end;
      continue;
    }

    // Templates
    if (c === "`") {
      const r = scanTemplate(i);
      push("template", r.value, i, r.end);
      i = r.end;
      continue;
    }

    // Identifiers
    IDENT_RE.lastIndex = i;
    const m = IDENT_RE.exec(src);
    if (m) {
      push("ident", m[0], i, i + m[0].length);
      i += m[0].length;
      continue;
    }

    // Numbers
    NUMBER_RE.lastIndex = i;
    const nm = NUMBER_RE.exec(src);
    if (nm) {
      push("number", nm[0], i, i + nm[0].length);
      i += nm[0].length;
      continue;
    }

    // Regex literals
    if (c === "/") {
      if (isRegexStart(i)) {
        const r = scanRegex(i);
        if (r) {
          push("regex", r.value, i, r.end);
          i = r.end;
          continue;
        }
      }
      // Otherwise fall through to punct handling
    }

    // Punctuation / operators
    let matched = null;
    for (const p of PUNCT3) {
      if (src.startsWith(p, i)) { matched = p; break; }
    }
    if (!matched) {
      for (const p of PUNCT2) {
        if (src.startsWith(p, i)) { matched = p; break; }
      }
    }
    if (!matched && PUNCT1.includes(c)) matched = c;
    if (matched) {
      push("punct", matched, i, i + matched.length);
      i += matched.length;
      continue;
    }

    // Unknown char — skip
    i++;
  }
  return tokens;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Declaration / import / export / call extraction
 * ──────────────────────────────────────────────────────────────────────────── */

const MODIFIER_IDENTS = new Set([
  "export", "default", "async", "static", "abstract", "readonly", "get", "set",
  "public", "private", "protected", "override", "declare", "const", "let", "var",
  "function", "class", "interface", "type", "enum", "namespace", "module",
]);

/**
 * Analyze TS/JS/TSX/JSX source. Returns a structured record (see README).
 */
export function analyzeTs(src, path) {
  const tokens = tokenize(src);
  const result = {
    imports: [],
    exports: [],
    symbols: [],
    calls: [],
    strings: [],        // {value, line, kind}
    envRefs: [],
    routeRefs: [],      // {url, line, kind}
    collections: [],    // Firestore / supabase table access {name, line, mode}
    queues: [],         // {name, line}
    queueJobs: [],      // {queue, job, line}
    socketEvents: [],   // {name, line, dir}
    sqlStatements: [],  // {stmt, table, line}
    routeHandlers: [],  // for app/api route.ts {method, line}
    routeMetadata: {},  // runtime / dynamic / revalidate values
    redisOps: [],       // {op, key, line}
    httpCalls: [],      // {method, url, line, kind}
    comments: [],
  };

  const t = tokens;
  const n = t.length;
  let i = 0;
  let pendingExport = false;
  let pendingDefault = false;

  // ── Helper: find next token index skipping to a given token type/value ──
  const docCommentBefore = (startIdx, startLine) => {
    // Look backwards for a doc comment within 3 lines above.
    for (let j = startIdx - 1; j >= 0 && j >= startIdx - 40; j--) {
      const tok = t[j];
      if (tok.type !== "comment") {
        if (tok.line >= startLine - 4) continue;
        break;
      }
      if (tok.doc && tok.end <= t[startIdx]?.start) return tok.value;
      if (!tok.doc && tok.line < startLine - 1) break;
    }
    return null;
  };

  const findEndOfBlock = (openIdx) => {
    // tokens[openIdx] is '{'. Return index of matching '}' or n-1.
    let depth = 0;
    for (let j = openIdx; j < n; j++) {
      if (t[j].type === "punct") {
        if (t[j].value === "{") depth++;
        else if (t[j].value === "}") {
          depth--;
          if (depth === 0) return j;
        }
      }
    }
    return n - 1;
  };

  const findEndOfParen = (openIdx) => {
    let depth = 0;
    for (let j = openIdx; j < n; j++) {
      if (t[j].type === "punct") {
        if (t[j].value === "(") depth++;
        else if (t[j].value === ")") {
          depth--;
          if (depth === 0) return j;
        } else if (t[j].value === "{" || t[j].value === "}") return j - 1; // safety
      }
    }
    return n - 1;
  };

  const skipToLineEnd = (idx) => {
    let j = idx;
    const startLine = t[idx].line;
    while (j < n && t[j].line === startLine && t[j].value !== ";" && t[j].value !== "{") j++;
    return j;
  };

  const nextSignificant = (idx) => {
    let j = idx;
    while (j < n && t[j].type === "comment") j++;
    return j;
  };

  const isLineBreakToken = (tok, prev) => {
    if (!prev) return false;
    return tok.line > prev.line;
  };

  // ── Record a symbol declaration ──────────────────────────────────────────
  const addSymbol = (name, kind, startIdx, endIdx, opts = {}) => {
    if (!name) return null;
    const doc = docCommentBefore(startIdx, t[startIdx].line);
    const sym = {
      name,
      kind,
      container: opts.container || null,
      startLine: t[startIdx].line,
      endLine: endIdx !== null ? t[Math.min(endIdx, n - 1)].line : t[startIdx].line,
      exported: !!opts.exported,
      async: !!opts.async,
      static: !!opts.static,
      signature: opts.signature || "",
      doc: doc ? doc.replace(/^\/\*\*|\*\/$/g, "").split("\n").map((l) => l.replace(/^\s*\*\s?/, "").trim()).join(" ").slice(0, 300) : null,
      decorators: opts.decorators || [],
      typeParams: opts.typeParams || null,
      abstract: !!opts.abstract,
    };
    result.symbols.push(sym);
    return sym;
  };

  // ── Import parsing ───────────────────────────────────────────────────────
  const parseImportStatement = (idx) => {
    // t[idx] === 'import'
    if (t[idx + 1] && t[idx + 1].value === "(") return idx + 2; // dynamic import — treated as call
    let j = idx + 1;
    const isTypeOnly = t[j]?.value === "type";
    if (isTypeOnly) j++;
    if (t[j]?.type === "string") {
      result.imports.push({ spec: t[j].value.slice(1, -1), names: [], kind: "side-effect", line: t[idx].line, typeOnly: isTypeOnly });
      return j + 1;
    }
    const names = [];
    let defaultName = null;
    let nsName = null;
    let cur = j;
    // default import?
    if (t[cur]?.type === "ident" && t[cur].value !== "{" && t[cur].value !== "*") {
      defaultName = t[cur].value;
      names.push({ local: t[cur].value, imported: "default" });
      cur++;
    }
    // namespace import?
    if (t[cur]?.value === "*") {
      // import * as ns
      cur += 2;
      if (t[cur]?.value === "as") cur++;
      if (t[cur]?.type === "ident") {
        nsName = t[cur].value;
        names.push({ local: t[cur].value, imported: "*" });
        cur++;
      }
    }
    // named imports
    if (t[cur]?.value === "{") {
      cur++;
      while (cur < n && t[cur]?.value !== "}") {
        if (t[cur]?.type === "ident") {
          const local = t[cur].value;
          let imported = local;
          cur++;
          if (t[cur]?.value === "as") {
            cur++;
            if (t[cur]?.type === "ident") {
              imported = local;
              names.push({ local: t[cur].value, imported });
              cur++;
            }
          } else {
            names.push({ local, imported: local });
          }
        } else if (t[cur]?.type === "string") {
          cur++;
        } else {
          cur++;
        }
      }
      cur++; // past }
    }
    // from 'spec'
    if (t[cur]?.value === "from" || t[cur]?.value === ",") {
      while (cur < n && t[cur]?.value !== "from" && t[cur]?.type !== "string") cur++;
      if (t[cur]?.value === "from") cur++;
    }
    if (t[cur]?.type === "string") {
      result.imports.push({
        spec: t[cur].value.slice(1, -1),
        names,
        default: defaultName,
        namespace: nsName,
        kind: "static",
        line: t[idx].line,
        typeOnly: isTypeOnly,
      });
      cur++;
    } else {
      result.imports.push({ spec: null, names, kind: "static", line: t[idx].line, typeOnly: isTypeOnly });
    }
    return cur;
  };

  // ── Parse export statement ───────────────────────────────────────────────
  const parseExportStatement = (idx) => {
    // t[idx] === 'export'
    let j = idx + 1;
    const isTypeOnly = t[j]?.value === "type";
    if (isTypeOnly) j++;
    // export * from 'x'
    if (t[j]?.value === "*") {
      j++;
      let spec = null;
      while (j < n && t[j]?.type !== "string" && t[j]?.value !== ";") j++;
      if (t[j]?.type === "string") spec = t[j].value.slice(1, -1);
      result.exports.push({ kind: "star", spec, line: t[idx].line, typeOnly: isTypeOnly });
      return j + 1;
    }
    // export { a, b as c } [from 'x']
    if (t[j]?.value === "{") {
      const names = [];
      j++;
      while (j < n && t[j]?.value !== "}") {
        if (t[j]?.type === "ident") {
          const local = t[j].value;
          let exported = local;
          j++;
          if (t[j]?.value === "as") {
            j++;
            if (t[j]?.type === "ident") {
              exported = t[j].value;
              j++;
            }
          }
          names.push({ local, exported });
        } else j++;
      }
      j++; // past }
      let spec = null;
      if (t[j]?.value === "from") {
        j++;
        if (t[j]?.type === "string") spec = t[j].value.slice(1, -1);
        j++;
      }
      result.exports.push({ kind: "named", names, spec, line: t[idx].line, typeOnly: isTypeOnly });
      return j;
    }
    // export default ...
    if (t[j]?.value === "default") {
      result.exports.push({ kind: "default", names: [], line: t[idx].line });
      pendingExport = true;
      pendingDefault = true;
      return j + 1; // the following declaration parsing picks up the symbol
    }
    // export const/function/class/... — handled by declaration parser via `exported` flag
    // Return the index of the declaration keyword so the main loop parses it.
    if (t[j] && (t[j].type === "ident" && ["function", "class", "interface", "enum", "const", "let", "var", "async"].includes(t[j].value))) {
      pendingExport = true;
      return j;
    }
    // export type NAME = ... (type alias)
    if (isTypeOnly && t[j]?.type === "ident" && (t[j + 1]?.value === "=" || t[j + 1]?.value === "<")) {
      const name = t[j].value;
      result.exports.push({ kind: "type-alias", names: [{ local: name, exported: name }], line: t[idx].line, typeOnly: true });
      // record the symbol directly
      let e = j + 1;
      let endIdx = e;
      if (t[e]?.value === "<") {
        let d = 0;
        while (e < n) {
          if (t[e]?.value === "<") d++;
          else if (t[e]?.value === ">") { d--; if (d === 0) { e++; break; } }
          e++;
        }
      }
      if (t[e]?.value === "=") {
        e++;
        if (t[e]?.value === "{") endIdx = findEndOfBlock(e);
        else {
          let d2 = 0;
          while (e < n) {
            const c = t[e];
            if (c.type === "punct") {
              if (c.value === "(" || c.value === "[" || c.value === "{") d2++;
              else if (c.value === ")" || c.value === "]" || c.value === "}") d2--;
              else if (d2 === 0 && c.value === ";") break;
            }
            e++;
          }
          endIdx = e;
        }
      }
      addSymbol(name, "type", j, endIdx, { exported: true, signature: `type ${name} = …` });
      return Math.min(endIdx + 1, n);
    }
    return j;
  };

  // ── Parse a declaration starting at t[idx] (one of the decl keywords) ────
  const parseDeclaration = (idx, opts) => {
    const kw = t[idx].value;
    let j = idx + 1;
    const sigTokens = [];
    const addSig = (tok) => { if (sigTokens.length < 12) sigTokens.push(tok.value); };

    if (kw === "function" || kw === "class") {
      addSig(kw);
      let name = null;
      // Skip modifiers like async/static that may precede (already handled)
      if (t[j]?.type === "ident" && t[j].value !== "(") {
        name = t[j].value;
        addSig(name);
        j++;
      }
      if (kw === "class") {
        // extends / implements
        let extendsName = null;
        const implementsNames = [];
        while (j < n && t[j]?.value !== "{") {
          if (t[j]?.type === "ident") {
            if (t[j].value === "extends") { extendsName = t[j + 1]?.value || null; }
            else if (t[j].value === "implements") {
              let k = j + 1;
              while (k < n && t[k]?.value !== "{" && t[k]?.value !== "extends") {
                if (t[k]?.type === "ident" && t[k].value !== ",") implementsNames.push(t[k].value);
                k++;
              }
            }
          }
          j++;
        }
        // find class body
        if (t[j]?.value === "{") {
          const bodyEnd = findEndOfBlock(j);
          const sym = addSymbol(name || "(anonymous)", "class", idx, bodyEnd, {
            exported: opts.exported, decorators: opts.decorators, signature: sigTokens.join(" "),
          });
          if (sym) {
            sym.extends = extendsName;
            sym.implements = implementsNames;
          }
          // ── Class members ────────────────────────────────────────────────
          let k = j + 1;
          while (k < bodyEnd) {
            const tok = t[k];
            if (tok.type === "punct" && tok.value === "}") break;
            // look for member start: modifiers then ident
            let m = k;
            const mods = { static: false, async: false, get: false, set: false, abstract: false, decorators: [] };
            if (t[m]?.value === "@") {
              const dec = [];
              while (m < bodyEnd && t[m]?.value === "@") {
                let d = m + 1;
                let dn = t[d]?.type === "ident" ? t[d].value : null;
                if (t[d]?.value === "(") { /* complex decorator — skip */ }
                dec.push(dn || "(anon)");
                // skip decorator args
                let dd = m + 1;
                if (t[dd]?.value === "(") dd = findEndOfParen(dd) + 1;
                m = dd;
              }
              mods.decorators = dec;
            }
            while (m < bodyEnd && MODIFIER_IDENTS.has(t[m]?.value) && t[m].type === "ident") {
              if (t[m].value === "static") mods.static = true;
              if (t[m].value === "async") mods.async = true;
              if (t[m].value === "get") mods.get = true;
              if (t[m].value === "set") mods.set = true;
              if (t[m].value === "abstract") mods.abstract = true;
              m++;
            }
            // method: name ( ... ) {  — must be followed by ( 
            if (t[m]?.type === "ident" && t[m + 1]?.value === "(") {
              const methodName = t[m].value;
              const parenEnd = findEndOfParen(m + 1);
              const hasBody = t[parenEnd + 1]?.value === "{";
              let memberEnd;
              if (hasBody) memberEnd = findEndOfBlock(parenEnd + 1);
              else memberEnd = parenEnd; // abstract / interface method
              addSymbol(methodName, mods.get ? "getter" : mods.set ? "setter" : "method", m, memberEnd, {
                container: name || "(anonymous)",
                static: mods.static,
                async: mods.async,
                abstract: mods.abstract,
                decorators: mods.decorators,
                signature: `${mods.async ? "async " : ""}${methodName}(${t.slice(m + 2, parenEnd).filter((x) => x.type !== "comment").map((x) => x.value).join(" ").slice(0, 80)})`,
              });
              k = memberEnd + 1;
              continue;
            }
            // property: name : Type  or  name = value  or  name;
            if (t[m]?.type === "ident" && (t[m + 1]?.value === ":" || t[m + 1]?.value === "=" || t[m + 1]?.value === "?" || t[m + 1]?.value === "!")) {
              const propName = t[m].value;
              let e = m + 1;
              if (t[e]?.value === "?" || t[e]?.value === "!") e++;
              if (t[e]?.value === ":" || t[e]?.value === "=") {
                // scan to end of property (comma, ;, or closing brace at same depth)
                let depth = 0;
                while (e < bodyEnd) {
                  const c = t[e];
                  if (c.type === "punct") {
                    if (c.value === "{" || c.value === "(" || c.value === "[") depth++;
                    else if (c.value === "}" || c.value === ")" || c.value === "]") { depth--; if (depth < 0) break; }
                    else if (depth === 0 && (c.value === ";" || c.value === ",")) break;
                  }
                  e++;
                }
                addSymbol(propName, "property", m, Math.max(m, e - 1), {
                  container: name || "(anonymous)", static: mods.static, signature: t.slice(m, Math.min(e, m + 8)).map((x) => x.value).join(" "),
                });
                k = e;
                continue;
              }
            }
            // private #field
            if (t[m]?.value === "#" && t[m + 1]?.type === "ident") {
              addSymbol("#" + t[m + 1].value, "property", m, m + 1, { container: name || "(anonymous)" });
              k = m + 2;
              continue;
            }
            k = m + 1;
          }
          return bodyEnd + 1;
        }
        addSymbol(name || "(anonymous)", kw, idx, j - 1, { exported: opts.exported, signature: sigTokens.join(" ") });
        return j;
      }
      // function: find ( params ) then body or ;
      // skip generic type params <T, U>
      if (t[j]?.value === "<") {
        let d = 0;
        while (j < n) {
          if (t[j]?.value === "<") d++;
          else if (t[j]?.value === ">") { d--; if (d === 0) { j++; break; } }
          j++;
        }
      }
      if (t[j]?.value === "(") {
        const parenEnd = findEndOfParen(j);
        const hasBody = t[parenEnd + 1]?.value === "{";
        let endIdx;
        if (hasBody) endIdx = findEndOfBlock(parenEnd + 1);
        else endIdx = parenEnd;
        addSymbol(name || "(anonymous)", "function", idx, endIdx, {
          exported: opts.exported, async: opts.async, decorators: opts.decorators,
          signature: `${opts.async ? "async " : ""}${name || "(anonymous)"}(${t.slice(j + 1, parenEnd).filter((x) => x.type !== "comment").map((x) => x.value).join(" ").slice(0, 100)})`,
        });
        return endIdx + 1;
      }
      return j;
    }

    if (kw === "interface" || kw === "type") {
      let name = null;
      if (t[j]?.type === "ident") {
        name = t[j].value;
        j++;
      }
      if (kw === "type") {
        // type X = ...; or type X = { ... }
        while (j < n && t[j]?.value !== "=" && t[j]?.value !== ";" && t[j]?.value !== "{") j++;
        let endIdx = j;
        if (t[j]?.value === "=") {
          j++;
          if (t[j]?.value === "{") endIdx = findEndOfBlock(j);
          else {
            // type X = Y | Z;
            let depth = 0;
            while (j < n) {
              const c = t[j];
              if (c.type === "punct") {
                if (c.value === "(" || c.value === "[" || c.value === "{") depth++;
                else if (c.value === ")" || c.value === "]" || c.value === "}") depth--;
                else if (depth === 0 && c.value === ";") break;
              }
              j++;
            }
            endIdx = j;
          }
        }
        addSymbol(name || "(anonymous)", "type", idx, endIdx, { exported: opts.exported, signature: `${name} = ${t.slice(idx + 2, Math.min(endIdx + 1, idx + 10)).map((x) => x.value).join(" ")}` });
        if (name && t[Math.min(j + 1, n - 1)]?.value === "{") {
          // union type alias ending with object literal — capture members
        }
        return Math.min(endIdx + 1, n);
      }
      // interface: find body
      let extendsList = [];
      while (j < n && t[j]?.value !== "{") {
        if (t[j]?.type === "ident" && t[j].value === "extends") {
          let k = j + 1;
          while (k < n && t[k]?.value !== "{" && t[k]?.value !== ",") {
            if (t[k]?.type === "ident" && t[k].value !== "extends") extendsList.push(t[k].value);
            k++;
          }
        }
        j++;
      }
      if (t[j]?.value === "{") {
        const bodyEnd = findEndOfBlock(j);
        const sym = addSymbol(name || "(anonymous)", "interface", idx, bodyEnd, { exported: opts.exported, signature: `${name || "(anonymous)"}${extendsList.length ? " extends " + extendsList.join(", ") : ""}` });
        if (sym && extendsList.length) sym.extends = extendsList;
        // interface properties
        let k = j + 1;
        while (k < bodyEnd) {
          const tok = t[k];
          if (tok.type === "ident") {
            const pname = tok.value;
            const next = t[k + 1]?.value;
            if (next === ":" || next === "?" || next === "(" || next === "<") {
              let e = k + 1;
              if (t[e]?.value === "?") e++;
              if (t[e]?.value === "(") {
                // method signature
                const parenEnd = findEndOfParen(e);
                addSymbol(pname, "method", k, parenEnd, { container: name || "(anonymous)", abstract: true, signature: `${pname}(${t.slice(e + 1, parenEnd).map((x) => x.value).join(" ").slice(0, 80)})` });
                k = parenEnd + 1;
                continue;
              }
              if (t[e]?.value === "<") {
                // generic method — skip to matching >
                let d = 0;
                while (e < bodyEnd) {
                  if (t[e]?.value === "<") d++;
                  else if (t[e]?.value === ">") { d--; if (d === 0) { e++; break; } }
                  e++;
                }
                if (t[e]?.value === "(") {
                  const parenEnd = findEndOfParen(e);
                  addSymbol(pname, "method", k, parenEnd, { container: name || "(anonymous)", abstract: true, signature: pname });
                  k = parenEnd + 1;
                  continue;
                }
              }
              // property type: scan to ; or , or closing brace
              let depth = 0;
              while (e < bodyEnd) {
                const c = t[e];
                if (c.type === "punct") {
                  if (c.value === "{" || c.value === "(" || c.value === "[" || c.value === "<") depth++;
                  else if (c.value === "}" || c.value === ")" || c.value === "]" || c.value === ">") depth--;
                  else if (depth === 0 && (c.value === ";" || c.value === ",")) break;
                }
                e++;
              }
              addSymbol(pname, "property", k, Math.max(k, e - 1), { container: name || "(anonymous)", signature: `${pname}${t.slice(k + 1, Math.min(e, k + 8)).map((x) => x.value).join(" ")}` });
              k = e;
              continue;
            }
            if (next === "=") {
              // enum-like member or const in interface
              addSymbol(pname, "property", k, k, { container: name || "(anonymous)" });
            }
          }
          k++;
        }
        return bodyEnd + 1;
      }
      addSymbol(name || "(anonymous)", kw, idx, j, { exported: opts.exported });
      return j;
    }

    if (kw === "enum") {
      let name = null;
      if (t[j]?.type === "ident") {
        name = t[j].value;
        j++;
      }
      if (t[j]?.value === "{") {
        const bodyEnd = findEndOfBlock(j);
        addSymbol(name || "(anonymous)", "enum", idx, bodyEnd, { exported: opts.exported, signature: name });
        let k = j + 1;
        while (k < bodyEnd) {
          if (t[k]?.type === "ident") {
            addSymbol(t[k].value, "enum-member", k, k, { container: name || "(anonymous)" });
            k++;
          } else k++;
        }
        return bodyEnd + 1;
      }
      addSymbol(name || "(anonymous)", "enum", idx, j, { exported: opts.exported });
      return j;
    }

    if (kw === "const" || kw === "let" || kw === "var") {
      const startIdx = idx;
      const declLine = t[idx].line;
      // parse declarators until ';' at depth 0 (respecting nested () {} [] and <>)
      let j2 = idx + 1;
      let depth = 0;
      let angDepth = 0;
      const declarators = [];
      let curName = null;
      let curNameIdx = null;
      let curHasInit = false;
      while (j2 < n) {
        const tok = t[j2];
        if (tok.type === "comment") { j2++; continue; }
        if (tok.type === "punct") {
          const v = tok.value;
          if (v === "(" || v === "{" || v === "[") { depth++; j2++; continue; }
          if (v === ")" || v === "}" || v === "]") {
            if (depth > 0) { depth--; j2++; continue; }
          }
          if (v === "<" || v === "<<") { angDepth += v === "<<" ? 2 : 1; j2++; continue; }
          if (v === ">" || v === ">>" || v === ">>>" || v === ">=") {
            angDepth = Math.max(0, angDepth - (v === ">>>" ? 3 : v === ">>" ? 2 : 1));
            j2++; continue;
          }
          if (v === "," && depth === 0 && angDepth === 0) {
            declarators.push({ name: curName, hasInit: curHasInit, nameIdx: curNameIdx });
            curName = null; curHasInit = false;
            j2++; continue;
          }
          if (v === "=" && depth === 0 && angDepth === 0) {
            curHasInit = true;
            // skip the initializer (until , or ; at depth 0, or newline = ASI)
            let d2 = 0;
            let ang2 = 0;
            j2++;
            while (j2 < n) {
              const c2 = t[j2];
              if (c2.type === "punct") {
                if (c2.value === "(" || c2.value === "{" || c2.value === "[" || c2.value === "`") { d2++; }
                else if (c2.value === ")" || c2.value === "}" || c2.value === "]") { if (d2 > 0) d2--; }
                else if (c2.value === "<" || c2.value === "<<") { ang2 += c2.value === "<<" ? 2 : 1; }
                else if (c2.value === ">" || c2.value === ">>" || c2.value === ">>>" || c2.value === ">=") { ang2 = Math.max(0, ang2 - (c2.value === ">>>" ? 3 : c2.value === ">>" ? 2 : 1)); }
                else if (d2 === 0 && ang2 === 0 && (c2.value === "," || c2.value === ";")) break;
              } else if (c2.type === "template") {
                // templates count as balanced
              }
              // ASI: a newline at depth 0 usually ends the statement, unless the
              // next token is a continuation (opener, member access, operator).
              if (d2 === 0 && ang2 === 0 && c2.line > declLine) {
                const nxt = t[j2 + 1];
                const cont = nxt && (
                  ["(", "{", "[", "`", ".", "?.", "?", ":", "=>", "|", "&", "+", "-", "*", "/", "%", "<", ">", "!", "=", ","].includes(nxt.value) ||
                  nxt.type === "template" ||
                  (nxt.type === "ident" && nxt.value === "as")
                );
                if (!cont) break;
              }
              j2++;
            }
            if (t[j2]?.value === ",") { declarators.push({ name: curName, hasInit: true, nameIdx: curNameIdx }); curName = null; curHasInit = false; j2++; continue; }
            if (t[j2]?.value === ";" || j2 >= n || (t[j2] && t[j2].line > declLine)) { declarators.push({ name: curName, hasInit: true, nameIdx: curNameIdx }); break; }
            continue;
          }
          if (v === ";" && depth === 0 && angDepth === 0) {
            declarators.push({ name: curName, hasInit: curHasInit, nameIdx: curNameIdx });
            break;
          }
        }
        if (tok.type === "ident" && curName === null && depth === 0 && angDepth === 0) {
          curName = tok.value;
          curNameIdx = j2;
        }
        j2++;
      }
      const endIdx = Math.min(j2, n - 1);
      // Handle destructuring: const { a, b } = ... — parse names from the { } block
      const destructured = [];
      if (t[idx + 1]?.value === "{") {
        let k = idx + 2;
        while (k < n && t[k]?.value !== "}") {
          if (t[k]?.type === "ident") {
            if (t[k - 1]?.value !== ":" && t[k - 2]?.value !== ":") destructured.push(t[k].value);
          }
          k++;
        }
      } else if (t[idx + 1]?.value === "[") {
        let k = idx + 2;
        while (k < n && t[k]?.value !== "]") {
          if (t[k]?.type === "ident") destructured.push(t[k].value);
          k++;
        }
      }

      const exported = opts.exported;
      // determine initializer kinds for first declarator (arrow fn / object literal / class)
      for (const [di, d] of declarators.entries()) {
        if (!d.name) continue;
        // look at initializer: find '=' after nameIdx at depth 0, then first token
        let eq = d.nameIdx + 1;
        let dpt = 0;
        let aq = 0;
        while (eq < n) {
          const c = t[eq];
          if (c.type === "punct") {
            if (c.value === "(" || c.value === "{" || c.value === "[") { dpt++; eq++; continue; }
            if (c.value === ")" || c.value === "}" || c.value === "]") { if (dpt > 0) dpt--; eq++; continue; }
            if (c.value === "<" || c.value === "<<") { aq += c.value === "<<" ? 2 : 1; eq++; continue; }
            if (c.value === ">" || c.value === ">>" || c.value === ">>>" || c.value === ">=") { aq = Math.max(0, aq - (c.value === ">>>" ? 3 : c.value === ">>" ? 2 : 1)); eq++; continue; }
            if (c.value === "=" && dpt === 0 && aq === 0) break;
          }
          eq++;
        }
        let initKind = "variable";
        let initEnd = null;
        if (eq < n && t[eq + 1]) {
          const first = t[eq + 1];
          if (first.value === "(" || (first.value === "async" && t[eq + 2]?.value === "(")) {
            initKind = "arrow-fn";
            let pe = eq + 1;
            if (first.value === "async") pe = eq + 2;
            const parenEnd = findEndOfParen(pe);
            if (t[parenEnd + 1]?.value === "=>") {
              initKind = "arrow-fn";
              let after = parenEnd + 2;
              if (t[after]?.value === "{") initEnd = findEndOfBlock(after);
              else { initEnd = after; } // expression body
            }
          } else if (first.value === "function") {
            initKind = "function";
            // find body
            let fe = eq + 2;
            if (t[fe]?.value === "(") {
              const parenEnd = findEndOfParen(fe);
              if (t[parenEnd + 1]?.value === "{") initEnd = findEndOfBlock(parenEnd + 1);
            }
          } else if (first.value === "class") {
            initKind = "class";
            let ce = eq + 2;
            if (t[ce]?.type === "ident") ce++;
            while (ce < n && t[ce]?.value !== "{") ce++;
            if (t[ce]?.value === "{") initEnd = findEndOfBlock(ce);
          } else if (first.value === "{") {
            initKind = "object";
            initEnd = findEndOfBlock(eq + 1);
          }
        }
        const kind = initKind === "variable" ? kw : initKind;
        const sym = addSymbol(d.name, kind, startIdx, initEnd !== null ? initEnd : endIdx, {
          exported,
          signature: initKind === "arrow-fn" ? `${d.name} = (…) => …` : initKind === "object" ? `${d.name} = { … }` : `${d.name}`,
        });
        if (sym && initKind === "object" && initEnd !== null) {
          sym.container = null;
          // ── Object literal methods: key: (…) => …  or key(…) { } ──────────
          let k = eq + 2;
          const bodyEnd = initEnd;
          while (k < bodyEnd) {
            const tok = t[k];
            if (tok.type === "ident") {
              const key = tok.value;
              const next = t[k + 1]?.value;
              if (next === ":" && (t[k + 2]?.value === "(" || (t[k + 2]?.value === "async" && t[k + 3]?.value === "("))) {
                let a = k + 2;
                if (t[a]?.value === "async") a++;
                const parenEnd = findEndOfParen(a);
                let mEnd;
                if (t[parenEnd + 1]?.value === "=>") {
                  mEnd = parenEnd + 2;
                  if (t[mEnd]?.value === "{") mEnd = findEndOfBlock(mEnd);
                } else mEnd = parenEnd;
                addSymbol(key, "method", k, mEnd, {
                  container: d.name,
                  async: t[k + 2]?.value === "async",
                  signature: `${key}(${t.slice(a + 1, parenEnd).map((x) => x.value).join(" ").slice(0, 60)})`,
                });
                k = mEnd + 1;
                continue;
              }
              if (next === "(" ) {
                const parenEnd = findEndOfParen(k + 1);
                if (t[parenEnd + 1]?.value === "{") {
                  const mEnd = findEndOfBlock(parenEnd + 1);
                  addSymbol(key, "method", k, mEnd, { container: d.name, signature: `${key}(…)` });
                  k = mEnd + 1;
                  continue;
                }
              }
              if (next === ":") {
                // property in object
                addSymbol(key, "property", k, k, { container: d.name });
                k += 2;
                continue;
              }
            }
            k++;
          }
        }
      }
      // destructured names get their own symbols
      for (const dn of destructured) {
        addSymbol(dn, "variable", startIdx, endIdx, { exported, signature: `destructured from ${kw}` });
      }
      return endIdx + 1;
    }

    return idx + 1;
  };

  // ── Main pass ────────────────────────────────────────────────────────────
  while (i < n) {
    const tok = t[i];
    if (tok.type === "comment") {
      result.comments.push({ value: tok.value, line: tok.line, doc: !!tok.doc });
      i++;
      continue;
    }
    if (tok.type !== "ident") {
      if (tok.type === "string" || tok.type === "template") {
        const raw = tok.value.slice(1, -1);
        result.strings.push({ value: raw, line: tok.line, kind: tok.type });
        // Route-looking strings
        if (/^\/(api|admin|agency|agent|dispatch|driver|ledger|vendor|creator|creators|influencer|hotel|handyman|nanny|bus|signup|login|dashboard|chat|checkout|settle|wallet|track|status|profile|parcel|food|services|v1|v2|webhook|webhooks|internal|auth|ride|rides|trips|shop|station|realty|offers|faq|terms|privacy|notifications|payout|scan|cart|history|verify|forgot-password|maintenance|unauthorized|session-expired|canceled|service-unavailable|app-entry|launch|blog|contact|cookie-policy|hotels|nanny|staff|store|user|travel)\b/.test(raw)) {
          result.routeRefs.push({ url: raw, line: tok.line, kind: "string-literal" });
        }
        // SQL-ish statements inside strings (pg queries)
        if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH)\s/i.test(raw)) {
          const m2 = raw.match(/\b(FROM|INTO|UPDATE|TABLE|JOIN)\s+([A-Za-z_][A-Za-z0-9_."]*)/i);
          if (m2) result.sqlStatements.push({ stmt: raw.slice(0, 200), table: m2[2].replace(/"/g, "").split(".").pop(), line: tok.line });
        }
      }
      i++;
      continue;
    }

    const v = tok.value;

    // import statement
    if (v === "import" && t[i + 1]?.value !== "(" && t[i + 1]?.value !== ".") {
      i = parseImportStatement(i);
      continue;
    }

    // dynamic import(...)
    if (v === "import" && t[i + 1]?.value === "(") {
      const close = findEndOfParen(i + 1);
      const arg = t[i + 2];
      if (arg?.type === "string") {
        result.imports.push({ spec: arg.value.slice(1, -1), names: [], kind: "dynamic", line: tok.line, typeOnly: false });
      } else {
        result.imports.push({ spec: null, names: [], kind: "dynamic", line: tok.line, typeOnly: false, unresolvedSpec: true });
      }
      i = close + 1;
      continue;
    }

    // require(...)
    if (v === "require" && t[i + 1]?.value === "(" && t[i + 2]?.type === "string") {
      result.imports.push({ spec: t[i + 2].value.slice(1, -1), names: [], kind: "require", line: tok.line, typeOnly: false });
      i = findEndOfParen(i + 1) + 1;
      continue;
    }

    // export statement
    if (v === "export") {
      i = parseExportStatement(i);
      continue;
    }

    // declaration keywords (with pending export state from `export`)
    if (v === "function" || v === "class" || v === "interface" || v === "type" || v === "enum" ||
        v === "const" || v === "let" || v === "var") {
      // If the previous token was `async` and before that `export`, parse as declaration
      if (pendingExport) {
        const opts2 = { exported: true, async: pendingDefault ? false : t[i - 1]?.value === "async", decorators: [] };
        i = parseDeclaration(i, opts2);
        pendingExport = false;
        pendingDefault = false;
        continue;
      }
      // check whether it's preceded by export / async / default / etc.
      let b = i - 1;
      const opts = { exported: false, async: false, decorators: [] };
      while (b >= 0 && b >= i - 8) {
        const prev = t[b];
        if (prev.type === "comment") { b--; continue; }
        if (prev.type === "ident") {
          if (prev.value === "export") { opts.exported = true; b--; continue; }
          if (prev.value === "default") { opts.exported = true; b--; continue; }
          if (prev.value === "async") { opts.async = true; b--; continue; }
          if (prev.value === "abstract") { b--; continue; }
          if (prev.value === "static" || prev.value === "readonly" || prev.value === "declare") { b--; continue; }
        }
        if (prev.type === "punct" && prev.value === "@") {
          // decorator — capture name
          let d = b + 1;
          const dn = t[d]?.type === "ident" ? t[d].value : "(anon)";
          opts.decorators.unshift(dn);
          // skip decorator arguments
          let dd = b;
          while (dd >= 0 && t[dd]?.value !== ";" && t[dd]?.value !== "{" && t[dd]?.value !== "}" && dd > b - 8) dd--;
          b = dd;
          continue;
        }
        break;
      }
      // Ignore `type` when it's a type annotation context like `const x: Type = ...`
      if (v === "type" && opts.exported === false) {
        // `type` as a bare word in an expression position is rare; if previous
        // significant token is ident/)/]/} or `:` it is likely not a decl.
        let b2 = i - 1;
        while (b2 >= 0 && t[b2].type === "comment") b2--;
        if (b2 >= 0) {
          const pv = t[b2];
          if (pv.type === "ident" || pv.value === ")" || pv.value === "]" || pv.value === "}" || pv.value === ":" || pv.value === "=" || pv.value === "," || pv.value === "(") {
            i++;
            continue;
          }
        }
      }
      // Make sure this isn't a type annotation: `function foo(x: type)`
      if (v === "type" || v === "interface") {
        // fine — interface is always a declaration; type only if `type NAME =`
        if (v === "type" && !(t[i + 1]?.type === "ident" && (t[i + 2]?.value === "=" || t[i + 2]?.value === "<"))) {
          // could be `import type` handled earlier; otherwise skip
          i++;
          continue;
        }
      }
      i = parseDeclaration(i, opts);
      continue;
    }

    // `get` / `set` accessors inside objects (rare) — skip

    // calls & env refs — handled in a second pass below; here just advance
    i++;
  }

  // ── Second pass: call expressions & pattern extraction ──────────────────
  const collectCall = (parenIdx) => {
    // tokens[parenIdx] === '(' — walk backwards to build the callee chain
    let k = parenIdx - 1;
    const chain = [];
    let prefixed = false;
    // skip generic type args <...> (e.g. api.post<T>(...))
    if (t[k]?.value === ">") {
      let d = 0;
      let j2 = k;
      while (j2 >= 0) {
        const c = t[j2];
        if (c.value === ">") d++;
        else if (c.value === "<") { d--; if (d === 0) { j2--; break; } }
        j2--;
      }
      k = j2;
    }
    while (k >= 0) {
      const c = t[k];
      if (c.type === "ident") {
        chain.unshift({ ident: c.value, line: c.line });
        k--;
        if (t[k]?.value === "." || t[k]?.value === "?.") { k--; continue; }
        if (t[k]?.value === "#") { k--; continue; }
        break;
      }
      if (c.type === "string" || c.type === "number") { break; }
      if (c.type === "punct" && (c.value === ")" || c.value === "]")) { prefixed = true; break; }
      break;
    }
    // Handle optional chaining call `foo?.()` where chain is [foo]
    const callee = chain.length ? chain[chain.length - 1].ident : null;
    const receiver = chain.length > 1 ? chain[chain.length - 2].ident : null;
    const full = chain.map((c) => c.ident).join(".");
    return { callee, receiver, full, prefixed, line: chain.length ? chain[chain.length - 1].line : t[parenIdx].line };
  };

  const firstStringArg = (parenIdx) => {
    // token after '(' that is a string, skipping comments
    let k = parenIdx + 1;
    while (k < n && t[k]?.type === "comment") k++;
    if (t[k]?.type === "string") return t[k].value.slice(1, -1);
    return null;
  };

  // ── Env var references (all tokens — declarations may have consumed them) ──
  for (let j = 0; j < n; j++) {
    const tok = t[j];
    if (tok.type === "ident" && tok.value === "process" && t[j + 1]?.value === "." && t[j + 2]?.value === "env") {
      let k = j + 3;
      if (t[k]?.value === "." && t[k + 1]?.type === "ident") {
        result.envRefs.push({ name: t[k + 1].value, line: tok.line });
      } else if (t[k]?.value === "[" && t[k + 1]?.type === "string") {
        result.envRefs.push({ name: t[k + 1].value.slice(1, -1), line: tok.line });
      }
    }
  }

  for (let j = 0; j < n; j++) {
    const tok = t[j];
    if (tok.type === "punct" && tok.value === "(") {
      const call = collectCall(j);
      if (call.callee) {
        call.isNew = t[call.line === tok.line ? j - (call.full ? call.full.split(".").length : 1) - 0 : 0]?.value === "new";
        result.calls.push(call);
      }
      // new X( — detect
      if (t[j - 1]?.type === "ident" && t[j - 2]?.value === "new") {
        const callee = t[j - 1].value;
        result.calls.push({ callee, receiver: null, full: callee, prefixed: false, line: t[j - 1].line, isNew: true });
      }
      // Pattern extraction using the string args
      const arg = firstStringArg(j);

      // Socket events: receiver chain ending in .on / .emit
      if (call.full.endsWith(".on") || call.full.endsWith(".emit")) {
        const base = call.full.slice(0, -3);
        if (/^(socket|io|ws|sio|server|client|socketio)/.test(base) || base === "") {
          if (arg) {
            result.socketEvents.push({ name: arg, line: call.line, dir: call.full.endsWith(".on") ? "in" : "out" });
          }
        }
      }
      // Firestore collection access
      if (call.callee === "collection" && arg) {
        result.collections.push({ name: arg, line: call.line, mode: "access", backend: "firestore" });
      }
      // doc() with path containing '/'
      if (call.callee === "doc" && arg && arg.includes("/")) {
        const parts = arg.split("/");
        const col = parts[0];
        result.collections.push({ name: col, line: call.line, mode: "access", backend: "firestore", path: arg });
      }
      // Supabase table access
      if (call.callee === "from" && arg && /(^|[._])(supabase|sb|db|client|admin|browser|server)[._]?$/i.test(call.receiver || "") || (call.receiver === null && /^(supabase|sb)$/.test(call.full))) {
        result.collections.push({ name: arg, line: call.line, mode: "access", backend: "supabase" });
      }
      // Redis ops
      if (call.receiver === "redis" || /^redis\./.test(call.full) || /^(getRedis|requireRedis)\(\)\./.test(call.full)) {
        const parts = call.full.split(".");
        const op = parts.slice(0, 3).join(".");
        result.redisOps.push({ op, key: arg || null, line: call.line });
      }
      // HTTP calls
      if (call.callee === "fetch" && arg && arg.startsWith("/")) {
        result.httpCalls.push({ method: null, url: arg, line: call.line, kind: "fetch" });
        result.routeRefs.push({ url: arg, line: call.line, kind: "fetch" });
      } else if (call.receiver === "api" || call.receiver === "axios" || /^(api|axios)\.[a-z]+$/.test(call.full)) {
        if (arg && arg.startsWith("/")) {
          const method = call.receiver === "axios" ? (call.callee === "get" ? "GET" : call.callee === "post" ? "POST" : call.callee === "put" ? "PUT" : call.callee === "delete" ? "DELETE" : call.callee === "patch" ? "PATCH" : call.callee) : call.callee;
          result.httpCalls.push({ method: typeof method === "string" ? method.toUpperCase() : null, url: arg, line: call.line, kind: call.receiver === "axios" ? "axios" : "api-client" });
          result.routeRefs.push({ url: arg, line: call.line, kind: call.receiver === "axios" ? "axios" : "api-client" });
        }
      }
      // Queue creation: new Queue('name', ...)
      if (t[j - 2]?.value === "new" && t[j - 1]?.value === "Queue" && arg) {
        result.queues.push({ name: arg, line: call.line });
      }
      // queue.add('job', ...) / queue.addJob(...)
      if ((call.callee === "add" || call.callee === "addJob" || call.callee === "addBulk") && /queue/i.test(call.receiver || call.full)) {
        if (arg) result.queueJobs.push({ queue: call.receiver || call.full.split(".")[0], job: arg, line: call.line });
      }
      // BullMQ repeatable / workers: Worker('queue')
      if (t[j - 2]?.value === "new" && t[j - 1]?.value === "Worker" && arg) {
        result.queues.push({ name: arg, line: call.line });
      }
    }
    // method-call style firestore writes/reads: .set( / .get( / .add( / .update( / .delete( on firestore refs
    if (tok.type === "punct" && tok.value === ".") {
      const method = t[j + 1]?.value;
      if (method && ["set", "add", "update", "delete", "get"].includes(method) && t[j + 2]?.value === "(") {
        // look back for collection/doc context — best-effort
        let k = j - 1;
        let hasCollection = false;
        while (k >= 0 && k > j - 8) {
          const c = t[k];
          if (c.value === "collection" || c.value === "doc") { hasCollection = true; break; }
          if (c.value === ";" || c.value === "{") break;
          k--;
        }
        if (hasCollection) {
          const mode = method === "get" ? "read" : "write";
          result.collections.push({ name: null, line: tok.line, mode, backend: "firestore", method });
        }
      }
    }
  }

  // ── Route handler detection (app/api/**/route.ts) ────────────────────────
  const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"]);
  if (/\/route\.(ts|tsx|js|jsx)$/.test(path)) {
    for (const sym of result.symbols) {
      if (HTTP_METHODS.has(sym.name) && (sym.kind === "function" || sym.kind === "arrow-fn" || sym.kind === "const" || sym.kind === "variable")) {
        result.routeHandlers.push({ method: sym.name, line: sym.startLine, symbol: sym.name });
      }
    }
    // route metadata exports
    for (const sym of result.symbols) {
      if (["runtime", "dynamic", "revalidate", "maxDuration", "preferredRegion", "fetchCache"].includes(sym.name) && sym.kind === "variable") {
        result.routeMetadata[sym.name] = sym.signature || sym.name;
      }
    }
  }

  return result;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Python analyzer (eatalyft-jarvis)
 * ──────────────────────────────────────────────────────────────────────────── */

export function analyzePython(src, path) {
  const result = { imports: [], exports: [], symbols: [], calls: [], envRefs: [], routeRefs: [], strings: [], collections: [] };
  const lines = src.split("\n");
  // strip comments while keeping line numbers
  const cleanLines = lines.map((l) => l.replace(/#.*$/, ""));
  const indentOf = (l) => (l.match(/^[ \t]*/) || [""])[0].length;

  let i = 0;
  while (i < cleanLines.length) {
    const line = cleanLines[i];
    const trimmed = line.trim();
    if (!trimmed) { i++; continue; }

    // imports
    let m = trimmed.match(/^import\s+([A-Za-z0-9_.]+)/);
    if (m) { result.imports.push({ spec: m[1], names: [], kind: "import", line: i + 1 }); i++; continue; }
    m = trimmed.match(/^from\s+([A-Za-z0-9_.]+)\s+import\s+(.+)$/);
    if (m) {
      const names = m[2].split(",").map((s) => s.trim().split(" as ")[0]).filter(Boolean);
      result.imports.push({ spec: m[1], names: names.map((x) => ({ local: x, imported: x })), kind: "from", line: i + 1 });
      i++; continue;
    }
    // class / def (only at any indent — nesting captured via container)
    m = trimmed.match(/^(async\s+)?(class|def)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(\(([^)]*)\))?\s*:/);
    if (m) {
      const kind = m[2];
      const name = m[3];
      // find end: next line with indent <= this indent that is not blank/comment
      let end = i;
      let j = i + 1;
      while (j < cleanLines.length) {
        const l2 = cleanLines[j];
        if (l2.trim() && indentOf(l2) <= indentOf(line) && !/^[ \t]*(class|def|async def)\b/.test(l2)) break;
        // nested defs/classes end with the outer block too
        if (/^[ \t]*(class|def)\b/.test(l2) && indentOf(l2) === indentOf(line)) break;
        end = j;
        j++;
      }
      result.symbols.push({
        name, kind: kind === "class" ? "class" : "function", container: null,
        startLine: i + 1, endLine: end + 1, exported: false, signature: m[4] ? `${name}(${m[4].slice(0, 100)})` : `${name}()`,
        doc: null,
      });
      // env refs inside this block: os.environ.get('X'), os.getenv('X')
      for (let k = i + 1; k <= end && k < cleanLines.length; k++) {
        const envM = cleanLines[k].match(/os\.environ(?:\.get)?\(\s*['"]([A-Z0-9_]+)['"]/);
        if (envM) result.envRefs.push({ name: envM[1], line: k + 1 });
        const envM2 = cleanLines[k].match(/os\.getenv\(\s*['"]([A-Z0-9_]+)['"]/);
        if (envM2) result.envRefs.push({ name: envM2[1], line: k + 1 });
        // flask routes
        const routeM = cleanLines[k].match(/@(?:app|bp|router)\.(?:route|get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]/);
        if (routeM) result.routeRefs.push({ url: routeM[1], line: k + 1, kind: "flask-route" });
        // http calls
        const reqM = cleanLines[k].match(/(?:requests|httpx)\.(get|post|put|delete|patch)\(\s*['"](\/[^'"]+)['"]/);
        if (reqM) result.routeRefs.push({ url: reqM[2], line: k + 1, kind: "http-client" });
      }
      i = j;
      continue;
    }
    // flask route decorators at top level
    const routeM = trimmed.match(/@(?:app|bp|router)\.(?:route|get|post|put|delete|patch)\(\s*['"]([^'"]+)['"]/);
    if (routeM) { result.routeRefs.push({ url: routeM[1], line: i + 1, kind: "flask-route" }); i++; continue; }
    const envM = trimmed.match(/os\.environ(?:\.get)?\(\s*['"]([A-Z0-9_]+)['"]/);
    if (envM) { result.envRefs.push({ name: envM[1], line: i + 1 }); i++; continue; }
    const envM2 = trimmed.match(/os\.getenv\(\s*['"]([A-Z0-9_]+)['"]/);
    if (envM2) { result.envRefs.push({ name: envM2[1], line: i + 1 }); i++; continue; }
    i++;
  }
  return result;
}

/* ────────────────────────────────────────────────────────────────────────────
 * SQL analyzer (supabase migrations, scripts/*.sql)
 * ──────────────────────────────────────────────────────────────────────────── */

export function analyzeSql(src, path) {
  const result = { tables: [], indexes: [], policies: [], functions: [], columns: [], foreignKeys: [], rls: [] };
  const clean = src.replace(/--[^\n]*/g, "");

  // CREATE TABLE
  const tableRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_][A-Za-z0-9_."]*)/gi;
  let m;
  while ((m = tableRe.exec(clean))) {
    const table = m[1].replace(/"/g, "").split(".").pop();
    const after = clean.slice(m.index + m[0].length);
    // find the column block up to matching close paren
    const openIdx = after.indexOf("(");
    if (openIdx === -1) continue;
    let depth = 0, endIdx = -1;
    for (let k = openIdx; k < after.length; k++) {
      if (after[k] === "(") depth++;
      else if (after[k] === ")") { depth--; if (depth === 0) { endIdx = k; break; } }
    }
    const block = after.slice(openIdx + 1, endIdx === -1 ? after.length : endIdx);
    const cols = [];
    // split top-level by commas
    let cur = "", d = 0;
    for (const ch of block) {
      if (ch === "(") d++;
      else if (ch === ")") d--;
      if (ch === "," && d === 0) { cols.push(cur.trim()); cur = ""; continue; }
      cur += ch;
    }
    if (cur.trim()) cols.push(cur.trim());
    const tableCols = [];
    for (const c of cols) {
      const cm = c.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z0-9_ ]+)/);
      if (cm && !/^(PRIMARY|FOREIGN|UNIQUE|CONSTRAINT|CHECK|REFERENCES)/i.test(cm[1])) {
        tableCols.push({ name: cm[1], type: cm[2].trim().split(/\s+/)[0] });
      }
      const fk = c.match(/REFERENCES\s+([A-Za-z_][A-Za-z0-9_."]*)(?:\s*\(([^)]*)\))?/i);
      if (fk) {
        result.foreignKeys.push({ fromTable: table, refTable: fk[1].replace(/"/g, "").split(".").pop(), refCols: fk[2] || null });
      }
    }
    result.tables.push({ name: table, columns: tableCols, line: lineOf(src, m.index) });
    for (const col of tableCols) result.columns.push({ table, ...col });
  }

  // CREATE INDEX
  const idxRe = /CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_][A-Za-z0-9_."]*)\s+ON\s+([A-Za-z_][A-Za-z0-9_."]*)\s*(?:USING\s+[A-Za-z0-9_]+\s*)?\(([^)]*)\)/gi;
  while ((m = idxRe.exec(clean))) {
    result.indexes.push({ name: m[1], table: m[2].replace(/"/g, "").split(".").pop(), columns: m[3].split(",").map((s) => s.trim().split(/\s+/)[0]), line: lineOf(src, m.index) });
  }

  // CREATE POLICY
  const polRe = /CREATE\s+POLICY\s+([A-Za-z_][A-Za-z0-9_."]*)\s+ON\s+([A-Za-z_][A-Za-z0-9_."]*)/gi;
  while ((m = polRe.exec(clean))) {
    result.policies.push({ name: m[1].replace(/"/g, ""), table: m[2].replace(/"/g, "").split(".").pop(), line: lineOf(src, m.index) });
  }

  // CREATE FUNCTION / RPC
  const fnRe = /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([A-Za-z_][A-Za-z0-9_."]*)\s*\(([^)]*)\)/gi;
  while ((m = fnRe.exec(clean))) {
    result.functions.push({ name: m[1].replace(/"/g, "").split(".").pop(), args: m[2].slice(0, 120), line: lineOf(src, m.index) });
  }

  // ALTER TABLE ADD COLUMN
  const altRe = /ALTER\s+TABLE\s+([A-Za-z_][A-Za-z0-9_."]*)\s+ADD\s+(?:COLUMN\s+)?([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z0-9_ ]+)/gi;
  while ((m = altRe.exec(clean))) {
    result.columns.push({ table: m[1].replace(/"/g, "").split(".").pop(), name: m[2], type: m[3].trim().split(/\s+/)[0], line: lineOf(src, m.index) });
  }

  // ALTER TABLE ... ENABLE/DISABLE RLS
  const rlsRe = /ALTER\s+TABLE\s+([A-Za-z_][A-Za-z0-9_."]*)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY/gi;
  while ((m = rlsRe.exec(clean))) {
    result.rls.push({ table: m[1].replace(/"/g, "").split(".").pop(), line: lineOf(src, m.index) });
  }

  return result;
}

function lineOf(src, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < src.length; i++) if (src[i] === "\n") line++;
  return line;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Firestore security rules analyzer
 * ──────────────────────────────────────────────────────────────────────────── */

export function analyzeFirestoreRules(src) {
  const result = { matches: [], allowRules: [], collections: [] };
  // match /databases/{database}/documents/{document} { ... } and /{path=**}
  const matchRe = /match\s+([^\{]+?)\s*\{/g;
  let m;
  const paths = [];
  while ((m = matchRe.exec(src))) paths.push({ path: m[1].trim(), offset: m.index });
  for (const p of paths) {
    // extract collection names from path segments like /admins/{userId}
    const segRe = /\/([A-Za-z_][A-Za-z0-9_]*)(?=\/|\{|\}|$)/g;
    let sm;
    while ((sm = segRe.exec(p.path))) result.collections.push(sm[1]);
    result.matches.push({ path: p.path, line: lineOf(src, p.offset) });
  }
  const allowRe = /allow\s+([^;]+);/g;
  while ((m = allowRe.exec(src))) {
    result.allowRules.push({ rule: m[1].trim(), line: lineOf(src, m.index) });
  }
  return result;
}

/* ────────────────────────────────────────────────────────────────────────────
 * Env file parser (names only — never values)
 * ──────────────────────────────────────────────────────────────────────────── */

export function analyzeEnvFile(src) {
  const names = [];
  const re = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/gm;
  let m;
  while ((m = re.exec(src))) names.push(m[1]);
  return names;
}
