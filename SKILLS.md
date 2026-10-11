# Eatalyft Agent Skills

> Before any task, read `ARCHITECTURE.md`, then use this file to activate the
> relevant skills. For security-sensitive work (auth, payments, wallets, RBAC,
> KYC) always activate the security skills and run a review pass before finishing.
> Skills load on demand — invoke with "Use `<skill-name>` to …".

Pinned upstream commits (verified 2026-10-11 via `git ls-remote <repo> HEAD`):

| Source | Commit | Skills |
|---|---|---|
| `jeffallan/claude-skills` | `1be15d8` | 67 |
| `vercel-labs/agent-skills` | `063bee9` | 9 |
| `anthropics/skills` | `dbd4588` | 20 |
| `supabase/agent-skills` | `c9be0e9` | 2 |
| `nutlope/hallmark` | `13ac0ec` | 1 |

99 project skills total in `.agents/skills/<name>/SKILL.md`, locked in
`skills-lock.json`. Restore on a fresh clone with
`npx skills experimental_install`. Per-skill versions live in each
`SKILL.md` frontmatter (`metadata.version`).

## Installed list (skill → source)

Jeffallan (`jeffallan/claude-skills`): `angular-architect`, `api-designer`,
`architecture-designer`, `atlassian-mcp`, `chaos-engineer`, `cli-developer`,
`cloud-architect`, `code-documenter`, `code-reviewer`, `cpp-pro`,
`csharp-developer`, `database-optimizer`, `debugging-wizard`,
`devops-engineer`, `django-expert`, `django-storages-s3`,
`dotnet-core-expert`, `embedded-systems`, `fastapi-expert`, `feature-forge`,
`fine-tuning-expert`, `flutter-expert`, `fullstack-guardian`,
`game-developer`, `golang-pro`, `graphql-architect`, `java-architect`,
`javascript-pro`, `kotlin-specialist`, `kubernetes-specialist`,
`laravel-specialist`, `legacy-modernizer`, `mcp-builder`,
`microservices-architect`, `ml-pipeline`, `monitoring-expert`,
`nestjs-expert`, `nextjs-developer`, `pandas-pro`, `php-pro`,
`playwright-expert`, `postgres-pro`, `prompt-engineer`, `python-pro`,
`rag-architect`, `rails-expert`, `react-expert`, `react-native-expert`,
`rust-engineer`, `salesforce-developer`, `secure-code-guardian`,
`security-reviewer`, `shopify-expert`, `spark-engineer`, `spec-miner`,
`spring-boot-engineer`, `sql-pro`, `sre-engineer`, `swift-expert`,
`terraform-engineer`, `test-master`, `the-fool`, `typescript-pro`,
`vue-expert`, `vue-expert-js`, `websocket-engineer`, `wordpress-pro`.

Vercel (`vercel-labs/agent-skills`): `deploy-to-vercel`,
`vercel-cli-with-tokens`, `vercel-composition-patterns`, `vercel-optimize`,
`vercel-react-best-practices`, `vercel-react-native-skills`,
`vercel-react-view-transitions`, `web-design-guidelines`,
`writing-guidelines`.

Anthropic (`anthropics/skills`): `academy-guide`, `algorithmic-art`,
`brand-guidelines`, `canvas-design`, `claude-api`, `discernment-nudge`,
`doc-coauthoring`, `docx`, `frontend-design`, `internal-comms`,
`mcp-builder`, `pdf`, `pptx`, `skill-creator`, `slack-gif-creator`,
`theme-factory`, `web-artifacts-builder`, `webapp-testing`, `xlsx`,
`template-skill`.

Supabase (`supabase/agent-skills`): `supabase`,
`supabase-postgres-best-practices`.

Design (`nutlope/hallmark`): `hallmark` (see `docs/design-hallmark.md`;
`src/app/globals.css` is append-only, Poppins + `el-*` tokens preserved).

## Safety review (read before running skill scripts)

- Third-party skills are instructions that can include scripts — never run a
  skill's scripts blindly, and never put secrets or API keys in any skill,
  `CLAUDE.md`, or `SKILLS.md`.
- Bundled scripts are doc/media helpers only: docx/pptx/pdf/xlsx office
  scripts, `skill-creator` eval/packaging scripts, `mcp-builder` scaffolds,
  `slack-gif-creator`/`algorithmic-art` asset builders, `web-artifacts-builder`
  bundlers, `vercel-optimize` local scanners (execFile, no shell), and
  `webapp-testing`'s `with_server.py` (spawns only the server command you pass
  it via `--server`). None read env/secret files or exfiltrate data.
- ⚠️ `web-design-guidelines` fetches its rule file at review time from
  `raw.githubusercontent.com/vercel-labs/web-interface-guidelines` — remote
  fetch by design, review-only (no code sent out). To audit offline, fetch the
  file once, save it locally, and review against the saved copy.
- ⚠️ `deploy-to-vercel`'s `resources/deploy.sh` / `deploy-codex.sh` tarball
  the project and POST it to third-party claim-proxy endpoints
  (`claude-skills-deploy.vercel.com`, `codex-deploy-skills.vercel.sh`) —
  that uploads your code off-repo. Prefer the skill's standard path instead:
  link the repo and deploy with `vercel` CLI / git-push deploys, or
  `vercel-cli-with-tokens`. Never run those two scripts against this repo
  (they exclude `.env`/`.git` but still ship all source).
- `vercel-optimize` shells out to the local `vercel` CLI for metrics; it reads
  project config only. Requires a logged-in `vercel` CLI with access to the
  project.

## Task → skills map

Auth, sessions, middleware, RBAC, rate limiting, OTP, IP blocking →
`secure-code-guardian` + `security-reviewer` for every change, plus
`nextjs-developer` (middleware/route handlers), `fullstack-guardian`,
`code-reviewer`. Eatalyft note: Firebase Auth + Firestore are the live system
of record; Postgres RLS work is scaffolding until migrations are applied
(see `ARCHITECTURE.md` §§30–31).

Supabase schema, RLS, PostGIS, migrations, query performance →
`supabase-postgres-best-practices` (load BEFORE any DB change — one-column
change included), `supabase`, `postgres-pro`, `sql-pro`,
`database-optimizer`. Eatalyft note: `20261002`–`20261009` migrations are
files-only and `service_role` 403s on most tables — verify against
`ARCHITECTURE.md` before assuming RLS state.

UI, login/signup, dashboards, animations, light/dark, RTL, mobile/desktop →
`frontend-design` (distinctive direction) + `hallmark` for new pages
(`hallmark audit` = read-only punch list; `redesign` needs explicit
confirmation for deletions), `web-design-guidelines` (a11y/UX audit),
`react-expert`, `nextjs-developer`, `vercel-react-best-practices`,
`vercel-react-view-transitions`. House constraints: Poppins body/brand voice,
`el-*` semantic tokens, 4-pt spacing (see `docs/design-hallmark.md`).

Expo / React Native mobile apps → `vercel-react-native-skills`,
`react-native-expert`, `flutter-expert` (reference only — apps are Expo).

Payments, wallets, ledger, Notch Pay, webhooks →
`secure-code-guardian` + `security-reviewer` (always), `api-designer`
(webhook contracts/versioning), `nextjs-developer` (route handlers),
`code-reviewer`. Eatalyft note: Firestore balances are the live money path;
the Postgres ledger is not wired (`docs/LEDGER-CUTOVER-PLAN.md`).

Testing → `test-master` (strategy/coverage), `playwright-expert` +
`webapp-testing` (E2E; `webapp-testing` drives local servers via
`with_server.py --server "<your command>"` — pass the command explicitly,
never let it default), plus the in-tree scanner
`scripts/check-links.mjs` before every release. No `scan.mjs` exists in this
repo — `scripts/check-links.mjs` is the closest equivalent; do not invent a
`node scan.mjs https://eatalyft.cm` step until that script exists.

Debugging, code review, architecture, refactoring →
`debugging-wizard` → framework expert (`nextjs-developer`/`react-expert`) →
`test-master` → `code-reviewer`; architecture via `architecture-designer` +
`microservices-architect`; legacy analysis via `spec-miner` /
`legacy-modernizer`; challenge plans with `the-fool`.

DevOps, deployment (Vercel / Render + Docker), monitoring →
`devops-engineer`, `sre-engineer`, `monitoring-expert`,
`vercel-cli-with-tokens` (token-based CLI), `deploy-to-vercel` (standard
linked-deploy path only — see safety review above), `vercel-optimize`
(cost/perf, metric-backed only), `cloud-architect` /
`kubernetes-specialist` / `terraform-engineer` for Docker/infra. Eatalyft
note: `next build` needs the heap cap
(`NODE_OPTIONS=--max-old-space-size=4096`); `tsc --noEmit` is the real typed
gate, not `npm run lint`.

SEO, performance, Core Web Vitals →
`vercel-react-best-practices`, `nextjs-developer` (`generateMetadata`,
`loading.tsx`, streaming SSR), `vercel-optimize`, `web-design-guidelines`.

## Standard workflow

1. Surface assumptions (`atlassian-mcp` only if the team wires
   Jira/Confluence; there is no `/common-ground` command or `common-ground`
   skill in this install — state assumptions inline instead) → plan with
   `architecture-designer` (`feature-forge` for feature epics).
2. Implement with the mapped skills above.
3. Review with `code-reviewer` + `security-reviewer` (security skills
   mandatory for auth/payments/wallets/RBAC/KYC).
4. Test: unit (`npm test`) + E2E (`playwright-expert` / `webapp-testing`) +
   `scripts/check-links.mjs` before every release.
5. Update `ARCHITECTURE.md` (verified-live vs designed-but-unbuilt labels
   must stay accurate).

## Updating skills later

```bash
npx skills list                  # verify installed
npx skills update                # update all to latest upstream
npx skills experimental_install  # restore from skills-lock.json on fresh clone
```

After updating, re-pin: `git ls-remote <source-url> HEAD` for each source
and update the commit table at the top of this file.
