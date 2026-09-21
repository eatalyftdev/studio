# Store listing checklist — customer + realtor (Phase 6)

Identities: `cm.eatalyft.customer`, `cm.eatalyft.realtor`
(scheme `eatalyft` / `eatalyft-realtor`; applinks `eatalyft.cm`).

## Assets (per app — placeholders today, replace before submission)

- [ ] `assets/icon.png` 1024², adaptive-icon foreground + `#DC2626` bg
- [ ] `assets/splash.png`, notification icon, favicon
- [ ] Feature graphic 1024×500 + ≥2 screenshots per form factor (phone + 7"/10" tablet if enabled)
- [ ] `google-services.json` + `GoogleService-Info.plist` per app (never commit; EAS credentials)
- [ ] `eas init` → real `extra.eas.projectId` in each app.json

## Listing copy (EN + FR required)

- [ ] Title ≤30 chars, short description ≤80 chars, full description
- [ ] Privacy policy URL (hosted — must cover camera, location, contacts, deletion)
- [ ] Data safety form: location (rides/listings), camera/photos, contacts (support deep-link only), financial info (wallet display only — processing is server-side), account deletion URL (in-app screen exists: profile → Delete Account)
- [ ] Content rating questionnaire (simulated gambling? No — games are casual; no real-money gaming)
- [ ] Test accounts: sandbox customer + KYC-verified realtor + funded wallet (document creds in the review notes)

## Permissions justifications (must match prompts)

- [ ] Location (rides, listing maps, geo currency) — foreground + background (driver/agent tracking only)
- [ ] Camera / photos (listing photos, profile, KYC is hosted webview — no raw capture)
- [ ] Notifications (bookings, payouts, KYC decisions)

## Release track

internal → closed (Play internal / TestFlight) → phased production via
EAS Update channels (`development` → `preview` → `production`). Rollback:
republish previous branch to the channel (see mobile/EAS-STRATEGY.md).
Record every rollout build number in BUG-REPORT.md.
