# Hallmark Design Skill — Project Guide

Installed: `nutlope/hallmark` v1.1.0 via `npx skills add nutlope/hallmark --all`.
Lives at: `.agents/skills/hallmark/SKILL.md` (113 files, committed to git).
Lockfile: `skills-lock.json` (restore with `npx skills experimental_install`).
Pre-flight: `.hallmark/preflight.json` (cached findings — say "refresh pre-flight" to re-scan).

## What it is

Anti-AI-slop design skill for greenfield pages, audits, redesigns, and design
extraction from URLs or screenshots. Forces structural variety — two pages for
two briefs should not share the same hero → 3-feature → CTA → footer rhythm.

## When to call it (recommendations for this repo)

| Situation | Invocation | Notes |
|---|---|---|
| New landing / marketing page | "hallmark: build X page" (default flow) | Picks genre + macrostructure + theme automatically. |
| Homepage / public shell feels generic | `hallmark audit src/app/page.tsx` | Returns ranked punch list, makes NO edits. |
| Redesign an existing route in place | `hallmark redesign src/app/<route>/page.tsx` | Preserves routes, tokens, IA; replaces visual layer only. Needs explicit confirm for deletions. |
| Copy a vibe from a URL / screenshot | `hallmark study <url-or-image>` | Extracts DNA (macrostructure, type roles, colour anchor). Never copies pixels; refuses template-marketplace URLs. |
| Single component (button, card, pricing tile) | "hallmark component: <name>" | Emits component + 8-state preview wrapper. |
| Lock a whole-app system | "lock the system / give me a design.md" | Writes portable `design.md` at root; future runs defer to it. |

### Recommended first uses in studio

1. `hallmark audit` on the homepage + one dashboard shell — cheapest win, zero risk.
2. `hallmark redesign` on the weakest-scoring route only — proves the workflow.
3. `hallmark study` on 1–2 fintech references you admire (Wise / Revolut / Flutterwave)
   to extract DNA before the next greenfield page.
4. Only then consider a full-app `design.md` lock-in.

## Project guardrails (already wired)

- Pre-flight is cached in `.hallmark/preflight.json`:
  Poppins via `next/font/local` (`src/app/layout.tsx` L23-35),
  brand `#DC2626`, `src/app/globals.css` tokens, framer-motion = motion-on,
  4-pt spacing, Next.js 15 App Router.
- Hallmark preserves font stack / palette / spacing by default; it introduces
  macrostructure, microinteraction discipline, slop-test gates, hero recipe.
- Existing `app/globals.css` is append-only — Hallmark appends `:root` tokens
  below the `@tailwind` directives, never rewrites the file.
- Semantic tokens only: `el-*` CSS vars exposed as Tailwind colors
  (`brand`, `surface`, `ink`, `border-soft`). No raw hex in components.
- Poppins is the house typeface — Hallmark's canon bans Poppins as *display*,
  so on this repo treat Poppins as preserved body/brand voice and let Hallmark
  propose a display pairing only when the brief asks for editorial range.

## Maintenance

```bash
npx skills list                    # verify hallmark is installed
npx skills update hallmark         # update to latest
npx skills experimental_install    # restore from skills-lock.json on fresh clone
```
