# AGENTS.md

## Project

- Node.js package.
- Built with: React, Next.js, Tailwind CSS, Playwright.
- Language: TypeScript.

## Package manager

- Use `npm` for this workspace. The lockfile is `package-lock.json`.
- Run package scripts with `npm run <script>`.

## Commands

```bash
npm run lint         # run linter
```

No linter, formatter is configured.

## Architecture

- Project: nextn.

## Runtime assets and packaging

- `dist/` is ignored, so build before launching, testing, or packaging.

## Testing and launch

- Tests are present, but no `test` package script was detected; inspect the test config before running broad suites.

## Key Conventions

- Components use JSX/TSX; prefer functional components.

## Comment style

- Never place comments on the first two lines of a source file; start with imports or declarations.
- Prefer concise section headings such as `// ── Constants ──` or a three-line banner for major sections so files remain easy to scan.
- Use JSDoc blocks only when an API, intent, edge case, or constraint needs explanation; do not restate the code.

## Caveats

- No formatter detected — no Prettier config or format script.
- `node_modules/` is not listed in `.gitignore`.

## Design skill (Hallmark)

- Installed at `.agents/skills/hallmark/SKILL.md` (`nutlope/hallmark`, locked in `skills-lock.json`).
- Usage guide: `docs/design-hallmark.md`. Pre-flight cache: `.hallmark/preflight.json`.
- Invoke with `hallmark audit <target>`, `hallmark redesign <target>`, `hallmark study <url|screenshot>`,
  or default build flow ("hallmark: build X page"). Audit never edits; redesign needs explicit
  confirmation for deletions; existing `src/app/globals.css` is append-only; Poppins + `el-*`
  semantic tokens are preserved.

## Agent skills (SKILLS.md is the source of truth)

- 99 project skills in `.agents/skills/<name>/SKILL.md`, locked in `skills-lock.json` — Jeffallan pack (67) + Vercel (9) + Anthropic (20) + Supabase (2) + Hallmark (1 below).
- Before any task, read `ARCHITECTURE.md`, then follow `SKILLS.md` to activate the relevant skills. For security-sensitive work (auth, payments, wallets, RBAC, KYC) always activate the security skills and run a review pass before finishing.
- Usage guide: `SKILLS.md` (installed list with pinned commits, task → skills map, safety review, standard workflow).
- Most relevant here: `nextjs-developer`, `react-expert`, `typescript-pro`, `frontend-design`, `web-design-guidelines`, `webapp-testing`, `supabase`, `supabase-postgres-best-practices`, `secure-code-guardian`, `security-reviewer`, `test-master`, `playwright-expert`, `debugging-wizard`, `code-reviewer`, `api-designer`, `websocket-engineer`, `vercel-react-best-practices`, `deploy-to-vercel`, `devops-engineer`.

## Boundaries

- Prefer existing local patterns and helper APIs before adding new abstractions.
- Keep generated, packaged, and runtime asset boundaries intact; do not move files across host/webview ownership without updating build and packaging config.
