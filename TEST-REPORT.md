# TEST-REPORT — Unified Notifications + Realtor Panel (Phases 1–7)

Status legend: ✅ static-verified (code read, logic traced) · 🟡 needs live run (shell dead here) · ❌ none known.
Run commands in `F:\Git Projects\studio`. Paste failures back for fixes.

## 0. Automated suites (run first)

```powershell
npm install
npm run typecheck
npm run test:unit
npm run env:check
node scripts/scan-secrets.mjs
npm run dev          # terminal 1 — http://localhost:5000
npm run smoke        # terminal 2
```

| Suite | Files | State |
|---|---|---|
| Unit (pure) | `notify-core` (13), `notify-push` (5), `dispatch-alerts` (2), `listing-workflow` (3), `prompt-manager` (4), `auth-fixes`, `env-registry`, `otp-core` | 🟡 unexecuted here; statically consistent |
| Smoke (status codes) | `scripts/smoke-endpoints.mjs` (30 checks: health, env, auth validation, OTP, FX, webhooks, notify, dispatch, listings, admin) | 🟡 needs `npm run dev` |
| Secret scan | `scripts/scan-secrets.mjs` + `secret-scan.yml` CI | ✅ clean by construction (examples are placeholders; `.env.local` gitignored) |

## 1. Spec §8 QA matrix

| # | Check | How | Expects | State |
|---|---|---|---|---|
| 1 | Order → dispatch alert in seconds + sound loop + ack/escalate | Create food order → dispatch dashboard open | Popup card ≤15s (poll), loop until ack, title flash; unacked 5min → admin gets `escalated` alert | 🟡 live |
| 2 | Realtime + push with tab closed | Close tab → send test (`/api/notifications/test`) | SW `showNotification` with deepLink; click focuses/opens | 🟡 live |
| 3 | Multi-device sync | Two tabs → PATCH all-read in one | Other tab clears on next poll/broadcast (`storage` event same-browser; poll cross-device) | 🟡 live |
| 4 | Every role receives its set | Matrix spot-checks: `order.placed`→dispatch, `listing.submitted`→admin, `inquiry.created`→owner | `notify-core` matrix tests ✅ static | 🟡 live |
| 5 | Android real device | Dev build, Android 13+ | Channels created (orders-urgent MAX etc.), runtime permission via pre-prompt, tap → `eatalyft://` route | 🟡 live |
| 6 | iOS real device | Dev/prod build | APNs via Expo, badge counts, foreground banner; no Critical Alerts | 🟡 live |
| 7 | iOS PWA installed vs Safari tab | Install → subscribe works; tab → no prompt, install sheet instead | PromptManager iOS sheet; permission never asked in tab | 🟡 live |
| 8 | Permission denied paths | Deny notify/location | Cooldowns (3d/1d), Settings deep-link (mobile), no re-ask spam | 🟡 live |
| 9 | Duplicate event dedupe | POST same event+entity twice | 2nd `deduped:true`, single doc; race-claim via `tx.create` | ✅ static |
| 10 | Token cleanup | 410/404 push, DeviceNotRegistered, logout, deletion | revoked rows; `revokeAllUserTokens` in delete-account ✅ static | 🟡 live |
| 11 | Prompt sequencing | Fresh profile walkthrough | cookie → install → notify → location; never two overlays; never over checkout/OTP/KYC | 🟡 live |
| 12 | Consent honored | Reject non-essential → check trackers | `canLoadAnalytics()===false`; no analytics init | 🟡 live |
| 13 | Image upload failures/retry/limits | Airplane toggle mid-upload, 13th photo, 6MB file | queued/failed states, retry works, cap + 413 enforced | 🟡 live |
| 14 | WhatsApp/call links | Reveal on listing | `wa.me/<digits>?text=<prefilled>`, `tel:+…`, Verified only when KYC VERIFIED | 🟡 live |
| 15 | Ratings only post-interaction | Review without done viewing | `403 NO_INTERACTION`; hidden until ≥1 approved; dup → 409 | 🟡 live (logic traced) |
| 16 | RBAC + RLS | Non-admin hits `/api/admin/notify/*`; user B reads user A items | 403s; rules own-read only (rules text ✅ static) | 🟡 live |
| 17 | Burst load | 50 orders in 60s (staging) | per-user 20/5min cap holds, dedupe holds, deliveries logged, no dup sends | 🟡 live |

## 2. Manual device checklist (per device)

- [ ] Install PWA (Android) / Add to Home Screen (iOS) → installed prompt never reshown
- [ ] Test order → dispatch popup + loop + ack stops loop
- [ ] Background tab push → click lands on order/listing
- [ ] Deny notification permission → pre-prompt respects, Settings link (mobile)
- [ ] Realtor flow: submit → admin queue badge → approve → realtor + saver pings
- [ ] Inquiry → realtor inbox + push → reply → inquirer notified
- [ ] Viewing request → accept → complete → review unlocks → approve → stars show
- [ ] Contact reveal → wa.me prefill correct → event logged (owner sees count, never raw IPs)
- [ ] Cookie: reject → analytics off; footer reopens settings

## 3. Known limitations (documented, not defects)

- Expo receipts checked inline (no cron drain); high-volume native fleets should add a receipts cron hitting a future `/api/admin/notify/receipts`.
- `listing.live` fan-out caps at 500 savers/searchers per approve; larger audiences need batched jobs.
- Broadcast caps at 500 recipients; token-count scan caps at 2000 rows.
- Chat `message.received` has no server hook yet (matrix-ready, unwired).
- PWA listing creation exists only in the realtor panel wizard (no legacy wizard to regress).
- Screenshots: none producible in this environment (no browser); all phase reports substitute commands + pasted results.
