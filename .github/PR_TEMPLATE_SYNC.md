# sync: notifications + realtor panel + push-ready hardening

## Summary by area

- **Notify core/event bus** (`src/lib/notify/*`): dedupe claims, prefs/quiet-hours gates, EN/FR templates (+admin overrides), role-aware fan-out (WS + Supabase broadcast + legacy whatsapp/fcm/email), per-channel receipts, Supabase analytics mirror.
- **Push channels**: Web Push/VAPID (`web-push`), Expo Push Service (tickets + receipts, prune), FCM-direct; vault-first keys (`webpush`/`expo_push` catalog) with env fallback; token lifecycle (login register, logout/deletion revoke, 404/410 prune); SW deep-link + badge upgrades.
- **Dispatch**: 12 lifecycle hooks (`order.*`, `ride.*`), `NewOrderAlertHost` (popup, urgent loop, title flash, ack), `/api/dispatch/alerts` + 5-min admin escalation, party-guarded `/api/orders/transition`.
- **Listings/realtor workflow**: submit → moderation → approve/reject → saver/search fan-out; inquiry replies; viewing manage; gated contact reveal (E.164, Verified, visibility, country switch, logged); post-interaction ratings (hidden until ≥1); photo cap 20 + captions.
- **Realtor PWA panel** `/realtor/*`: landing/login/pending/dashboard/listings(+new/edit)/inbox/viewings/profile; desktop sidebar + mobile pill; role wired through 12 routing files + middleware + rules.
- **PromptManager**: one overlay queue (cookie → install → notify → location); legacy timer banner retired (choices migrated); mobile pre-prompts + Settings escape.
- **Admin notify console**: settings/templates/sounds/broadcast/logs + vault cards + `notifications:view/manage/broadcast` permissions.
- **Fixes**: 11 in-tree merge-conflict files resolved by intent (CONFLICT-REPORT.md); auth hardening (FIXES.md); offline root cause was conflict markers in boot files.

## Migration notes

- `20260921_notifications*` — analytics mirror (RLS own-read), realtime broadcast.
- `20260922_listings_phase4*` — reviews/replies/saves/searches/contact-events, `rating_*` columns, `review_id` on reports, photo-cap + contact-switch seeds.
- `20260923_notify_admin*` — public `notification-sounds` bucket (500KB cap).
- Run `npx supabase db push`. Mirrors/analytics only — Firestore remains authoritative.

## New env keys (names only)

`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `EXPO_ACCESS_TOKEN`, `NOTIFY_DEFAULT_LOCALE`. Set in Vercel + EAS per channel. Also: rotate the previously committed Google Maps browser key.

## Breaking changes

- Legacy cookie banner retired (stored choices migrated to v2 — no re-ask).
- OTP profile `secret` now min-8 + strength classes (was min-6).
- Listing photos cap 12 → 20 (configurable via `listing_photo_cap`).
- Weak passwords (`password123`-class) now `400` on v2 signup.

## Test results

- Unit: `npm run test:unit` — __/__ passing (paste output).
- Typecheck / lint / build: __.
- Smoke `npm run smoke`: __/__ (paste output).
- Secret scan: clean.
- Live matrix: TEST-REPORT.md §1–§2 (device checklist to be completed on staging).

## Manual verification steps

1. `/realtor/login` → dashboard cards load; create listing → moderation queue → approve → saver ping.
2. Inquiry → realtor push + inbox → reply → inquirer notified.
3. Dispatch: test order → popup + loop + ack; unacked 5 min → admin escalation.
4. Fresh profile: cookie → install → notify → location, one at a time, never over checkout/OTP.
5. `/api/health/env` → `ok:true` on staging.
