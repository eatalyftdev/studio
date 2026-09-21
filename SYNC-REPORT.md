# SYNC-REPORT — Git Sync Runbook + Status

> The shell in this environment is dead: **every command below is for the
> owner to run** in `F:\Git Projects\studio` (PowerShell). Paste outputs back
> and I verify/fix. Nothing here force-pushes, resets, or deletes.

## 0. Pre-flight (already done in-tree)

- [x] 11 conflict-marker files resolved by intent (see CONFLICT-REPORT.md).
- [x] `.gitignore` hardened (keystores, `*.log`, native builds, credentials).
- [x] Secret-scan tooling: `scripts/scan-secrets.mjs` + pre-commit hook + CI.
- [ ] Everything below is **UNEXECUTED** — fill in results as you go.

## PHASE 1 — Safety + state (run first, paste all output)

```powershell
git status --short | Select-Object -First 50
git branch -a
git remote -v
git log --oneline --graph -n 30
git stash list
```

Record here: current branch `________`, unpushed commits `________`,
divergence vs origin `________`.

Backup (run before touching anything):

```powershell
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
git branch "backup/pre-sync-$stamp"
git tag "pre-sync-$stamp"
git push -u origin "backup/pre-sync-$stamp"
```

Record: backup branch `________`, tag `________`.

Audit the tree:

```powershell
git config core.hooksPath .githooks
node scripts/scan-secrets.mjs
git diff --check
# large files (>10MB) tracked or untracked:
Get-ChildItem -Recurse -File -ErrorAction SilentlyContinue |
  Where-Object { $_.Length -gt 10MB -and $_.FullName -notmatch 'node_modules|\.git|\.next' } |
  Select-Object FullName, @{n='MB';e={[math]::Round($_.Length/1MB,1)}}
```

Secret scan result: `________` (must be clean; any hit → remove, ROTATE the secret, do not push).
Large files: `________` (exclude or LFS before committing).

## PHASE 2 — Organized commits (branch `chore/sync-<stamp>`)

```powershell
git checkout -b chore/sync-<stamp>
git add <group>   # stage per commit below — never `git add -A` blind
```

Commit plan (each must build; paste `npm run typecheck` result per commit if unsure):

1. `fix(build): resolve in-tree merge conflict markers` — the 10 files in CONFLICT-REPORT.md + layout.
2. `feat(notifications): unified notification core + event bus` — `src/lib/notify/*` (types/templates/matrix/prefs/service/order-workflow/listing-workflow), `NOTIFICATIONS.md`, migrations `20260921_notifications*`.
3. `feat(notifications): push channels + lifecycle` — webpush/expo/fcm-direct senders, SW edits, `push-web.ts`, `useLogin` lifecycle, `mobile/shared/push.ts` + `permissions.ts`, delete-account revoke, `web-push` dep, ENV §15.
4. `feat(dispatch): new-order alerts + order workflow` — alerts API, transition API, `NewOrderAlertHost`, sound engine/settings, 12 lifecycle hooks.
5. `feat(listings): realtor workflow + upgrades` — bridge, viewings/reply/contact/reviews/saves/searches APIs, photo cap, detail/browse upgrades, realtor app wizard/inbox/push, customer app contact/save, migration `20260922_listings_phase4*`.
6. `feat(realtor): PWA panel desktop + mobile` — `/realtor/*` (9 pages + layout + manifest), role wiring (12 routing files), rules.
7. `feat(prompts): PromptManager + consent/install/permissions` — manager, cookie/install/notify/location, layout mount, footer, i18n, track-page moment.
8. `feat(admin): notify settings/templates/sounds/broadcast/logs` — 6 APIs, 5 pages, vault catalog, nav, sounds-bucket migration `20260923_notify_admin*`.
9. `fix(auth): register/login hardening` — password policy, email claim, OTP lockout, redirect (FIXES.md + tests).
10. `chore(env): registry, validation, secret gates` — ENV-REGISTRY, env.ts, health/env, scripts, `.env.example`, `.gitignore`.
11. `docs: notifications + QA + architecture` — NOTIFICATIONS.md, TEST-REPORT.md, CONFLICT-REPORT.md, SYNC-REPORT.md, ENDPOINTS.md, ARCHITECTURE.md §19.

## PHASE 3 — Integrate (after fetch; merge commit, no rebase)

```powershell
git config rerere.enabled true
git fetch --all --prune
git log --oneline --graph --all -n 40          # paste: list peer branches + divergence
git merge --no-ff origin/main -m "merge: sync notifications + realtor panel"
```

Conflict rules: package.json first → regenerate lockfile (never hand-edit);
migrations keep both, order by timestamp; generated files regenerate; env/docs union
(see role prompt). After resolving:

```powershell
Select-String -Pattern '<<<<<<<|=======|>>>>>>>' -Path 'src\*','scripts\*','public\*' -Recurse
git diff --check
```

## PHASE 4 — Verify (must all pass; only missing-key env errors acceptable)

```powershell
npm install
npm run typecheck
npm run lint
npm run test:unit
npm run env:check
npx supabase db push --dry-run    # or push to a preview project, then a clean DB
npm run build
node scripts/scan-secrets.mjs
npm run dev                       # + npm run smoke in a second terminal
```

Record: typecheck `__`, lint `__`, unit `__/__`, build `__`, smoke `__/__`, scan `__`.

## PHASE 5 — Push + PR (no merge to main without CI + approval)

```powershell
git push -u origin chore/sync-<stamp>
gh pr create --base main --title "sync: notifications + realtor panel" --body-file .github/PR_TEMPLATE_SYNC.md
```

PR template: `.github/PR_TEMPLATE_SYNC.md` (written below).

## Rollback

- Back to pre-sync tree: `git checkout pre-sync-<stamp>` (tag) or reset the integration branch to it (integration branch only — never main).
- Keep `backup/pre-sync-<stamp>` until deploy is confirmed healthy, then delete only on your explicit confirmation.

## Status (fill as you execute)

- [ ] Phase 1 outputs pasted + backup pushed: branch/tag `________`
- [ ] Secret scan clean: `________`
- [ ] 11 commits landed on `chore/sync-________`
- [ ] Merged origin/main, markers re-scanned: `________`
- [ ] Verify green: `________`
- [ ] Pushed + PR opened: `________`
