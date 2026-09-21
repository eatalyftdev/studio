# CONFLICT-REPORT — Resolved Merge Markers (in-tree)

> How this was produced: the working tree contained 11 files with literal
> `<<<<<<< HEAD / ======= / >>>>>>>` markers (one branch `02876da…`), which
> made the build uncompilable. The shell in this environment is dead, so
> `git log` / `git blame` / remote comparison were **impossible** — every
> resolution below is intent-based from code evidence, not history. Re-verify
> with `git log --oneline -- <file>` after sync. Nothing was resolved with
> `-X ours/theirs`; each hunk was read and merged by intent.
>
> Remote-side conflicts (other branches, Replit/AI-Studio pushes) are
> **unknown** — run `git fetch --all --prune` and compare before merging
> (commands in SYNC-REPORT.md).

## Resolved (working tree, needs your `npm run typecheck` confirmation)

| # | File | Side A (HEAD) | Side B (02876da) | Resolution + evidence | Confidence |
|---|---|---|---|---|---|
| 1 | `src/app/layout.tsx` | Providers (Theme/Currency) body | Same minus providers, plus Analytics | **Merged**: providers + `overflow-x-hidden` + `<Analytics/>` + `<PromptManager/>` (legacy banner retired in Phase 5). Panels need Theme/Currency providers. | High |
| 2 | `src/app/admin/layout.tsx` | Empty (PanelShell canonical) | 380-line obsolete inline sidebar (`AdminSidebar`, `AdminTopHeader`) | **Deleted B**: references undefined symbols (`NavItem`, `Sidebar*`, icons not imported); file header documents the PanelShell migration; `AdminShell` uses `PanelShell`. | High |
| 3 | `src/app/profile/page.tsx` | `t` (i18n) | `isModuleActive` (modules) | **Merged (both)**: line 111+ uses modules, line 361+ uses `t()`. | High |
| 4 | `src/app/user/dashboard/page.tsx` ×2 | `DashboardShell` wrapper | `MobileHeader/DesktopHeader` + `<BottomNav/>` | **Kept A**: B uses `<BottomNav/>` with no import (unresolvable); PANELS-AUDIT keeps BottomNav inside shell. | High |
| 5 | `src/components/marketing/hero.tsx` ×2 | Design tokens + `t()` + `stag` | `MagneticButton`, `--mkt-*` vars, hardcoded English | **Kept A**: B refs unimported `Image`/`MapPin`; closes re-balanced and verified by read. | Medium — visual check needed |
| 6 | `src/lib/mesomb-client.ts` | Native `checkStatus` via mesomb-service | Microservice proxy call | **Kept A**: file architecture is native-first with microservice fallback (line 261 comment); `mode:'native'` below. | Medium — confirm against live MeSomb behavior |
| 7 | `src/lib/payment-sync.ts` | `currency: params.currency`, mirror `provider` | `currency:'XAF'` + schema comment (no `provider` col) | **Kept B**: aligns with live Supabase schema (avoids PostgREST cache failures). | Medium — verify `payments` table has no `provider` column |
| 8 | `src/app/api/webhook/mesomb/route.ts` | `verifyMeSombSignature` import | `normalizePaymentStatus` import | **Merged (both)**: both used (lines 66, 111). | High |
| 9 | `src/app/api/admin/env-vars/route.ts` | Webhook secret + optional service keys + external-service flag | Service keys required, no webhook secret | **Kept A**: webhook route verifies `X-MeSomb-Webhook-Signature` — the secret is load-bearing. | High |
| 10 | `src/components/sections/services.tsx` | `iconMap` + `iconKey` list | Typed array w/ `ModuleSlug`, hrefs, images | **Kept A**: file body (lines 61+) consumes `iconKey`; B refs undefined `ModuleSlug`. | High |

## Decisions needed from you (do not guess)

1. **Hero visual** (#5): incoming side was a photo-card redesign. If that redesign is wanted, it must be re-applied on top of the token system (import `Image`, drop `--mkt-*` vars). Say the word and I rebuild it properly.
2. **MeSomb path** (#6): if production actually routes through the microservice (`USE_EXTERNAL_PAYMENT_SERVICE=true`), the native `checkStatus` branch needs a fallback call — tell me which path is live.
3. **Payment mirror currency** (#7): confirm `payments.currency` is XAF-only in Supabase; if multi-currency mirrors are expected, the hardcoded `'XAF'` must be revisited (multi-currency phase implication).
4. **Remote branches**: I could not see origin or peer branches (Replit/Claude). Before merging anything, run the SYNC-REPORT Phase 1–3 commands and paste the branch/divergence list — additional conflicts may exist there, especially in migrations and lockfiles.

## Verification after sync

```powershell
git diff --check
Select-String -Pattern '<<<<<<<|=======|>>>>>>>' -Path 'src\*' -Recurse  # must return nothing
npm run typecheck
npm run test:unit
```
