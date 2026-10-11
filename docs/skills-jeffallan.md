# Jeffallan Skills Pack — Project Guide

Installed: `jeffallan/claude-skills` via `npx skills add jeffallan/claude-skills --all`.
Lives at: `.agents/skills/<skill-name>/SKILL.md` (67 skills, committed to git).
Lockfile: `skills-lock.json` (restore with `npx skills experimental_install`).
Upstream: https://github.com/jeffallan/claude-skills (MIT). Site: https://jeffallan.github.io/claude-skills/

Coexists with the Hallmark design skill (`docs/design-hallmark.md`) — no overlap.
Hallmark owns page aesthetics; the pack below owns languages, frameworks,
infra, quality, security, data/ML, and platform work.

## Most relevant to studio (Next.js 15 + React 19 + TS + Postgres + Playwright)

| Situation | Skill | Invocation hint |
|---|---|---|
| Next.js App Router, RSC, Server Actions, `loading.tsx` / `error.tsx` | `nextjs-developer` | "Use nextjs-developer to …" |
| React components, hooks, Server Components | `react-expert` | "Use react-expert to …" |
| Advanced types, generics, guards, tRPC safety | `typescript-pro` | "Use typescript-pro to …" |
| Modern JS, async patterns, ES2024+ | `javascript-pro` | "Use javascript-pro to …" |
| API design, OpenAPI, versioning, pagination | `api-designer` | "Use api-designer to …" |
| Realtime chat/presence (socket.io server already in repo) | `websocket-engineer` | "Use websocket-engineer to …" |
| SQL tuning, window functions, CTEs | `sql-pro` | "Use sql-pro to …" |
| Postgres EXPLAIN, JSONB, VACUUM, replication | `postgres-pro` | "Use postgres-pro to …" |
| Indexing / query-plan strategy | `database-optimizer` | "Use database-optimizer to …" |
| Unit / integration / E2E strategy, coverage gaps | `test-master` | "Use test-master to …" |
| Playwright E2E, page objects, flaky-test triage | `playwright-expert` | "Use playwright-expert to …" |
| Bug hunts, memory leaks, perf traces | `debugging-wizard` | "Use debugging-wizard to …" |
| PR reviews, structured feedback | `code-reviewer` | "Use code-reviewer to …" |
| Secure coding patterns (auth, RBAC, secrets) | `secure-code-guardian` | "Use secure-code-guardian to …" |
| Vulnerability audits with severity ratings | `security-reviewer` | "Use security-reviewer to …" |
| System design, ADRs, trade-off docs | `architecture-designer` | "Use architecture-designer to …" |
| Microservices boundaries | `microservices-architect` | "Use microservices-architect to …" |
| CI/CD, deploy, release quality gates | `devops-engineer` | "Use devops-engineer to …" |
| Docs, OpenAPI comments, ADRs | `code-documenter` | "Use code-documenter to …" |
| Legacy analysis and specs | `spec-miner` / `legacy-modernizer` | "Use spec-miner to …" |

## Full catalogue (67 skills, grouped)

- Languages: `python-pro`, `typescript-pro`, `javascript-pro`, `golang-pro`,
  `rust-engineer`, `sql-pro`, `cpp-pro`, `swift-expert`, `kotlin-specialist`,
  `csharp-developer`, `php-pro`, `java-architect`
- Backend: `nestjs-expert`, `django-expert`, `django-storages-s3`,
  `fastapi-expert`, `spring-boot-engineer`, `laravel-specialist`,
  `rails-expert`, `dotnet-core-expert`
- Frontend & mobile: `react-expert`, `nextjs-developer`, `vue-expert`,
  `vue-expert-js`, `angular-architect`, `react-native-expert`, `flutter-expert`
- APIs & realtime: `api-designer`, `graphql-architect`, `websocket-engineer`,
  `mcp-developer`, `atlassian-mcp`
- Architecture & process: `architecture-designer`, `microservices-architect`,
  `feature-forge`, `fullstack-guardian`, `spec-miner`, `legacy-modernizer`,
  `prompt-engineer`, `the-fool`
- Quality: `test-master`, `playwright-expert`, `code-reviewer`,
  `code-documenter`, `debugging-wizard`
- Security: `secure-code-guardian`, `security-reviewer`
- Infra & DevOps: `devops-engineer`, `cloud-architect`, `kubernetes-specialist`,
  `terraform-engineer`, `sre-engineer`, `monitoring-expert`, `chaos-engineer`,
  `cli-developer`, `database-optimizer`, `postgres-pro`
- Data & ML: `pandas-pro`, `spark-engineer`, `ml-pipeline`, `rag-architect`,
  `fine-tuning-expert`
- Platforms & misc: `salesforce-developer`, `shopify-expert`, `wordpress-pro`,
  `embedded-systems`, `game-developer`

## Proven combos for this repo

- Feature dev: `feature-forge` → `architecture-designer` →
  `fullstack-guardian` → `test-master` → `devops-engineer`
- Bug hunt: `debugging-wizard` → framework expert (`nextjs-developer` /
  `react-expert`) → `test-master` → `code-reviewer`
- Security pass: `secure-code-guardian` → `security-reviewer` → `test-master`
- Realtime feature: `websocket-engineer` + `api-designer` (+ `postgres-pro`
  for presence/pub-sub persistence)

## Maintenance

```bash
npx skills list                              # verify all installed
npx skills update                            # update pack to latest
npx skills experimental_install              # restore from skills-lock.json on fresh clone
```
