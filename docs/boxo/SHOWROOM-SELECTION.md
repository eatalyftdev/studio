# Boxo Showroom selection — fill-in template

**Status: NEEDS OWNER INPUT.** Do not invent App IDs, client IDs, secrets, fees,
settlement rules or test IDs. Every blank below must be filled from the Boxo
dashboard or from Boxo directly before the corresponding code path is enabled.
Code reads a registry I fill from this document; nothing is hardcoded.

## 1. Host-app credentials (from the Boxo dashboard)

| Field | Sandbox | Production | Source |
|---|---|---|---|
| Host-app `client_id` | `host_ncwRqnsen7lh` (dashboard snapshot — verify) | | Boxo dashboard → Host apps |
| Host-app `secret_key` (`hostapp_secret_key`) | | | Boxo dashboard (never commit; server env only) |
| Boxo platform URL | | | docs.boxo.io Host Apps / dashboard |
| Connect mode | `direct` or `oauth` | | Boxo must enable Direct for us |
| Request-signing keys | ours: ; Boxo public key: | | exchanged with Boxo |
| Boxo egress IPs (allowlist source) | | | docs.boxo.io Security measures / dashboard |

Dashboard access: URL, account owner, 2FA status, who can create/edit miniapps and
endpoints — fill in.

## 2. Wanted categories → Showroom miniapps

One row per wanted category. `app_id` must come from the Boxo dashboard
(Showroom → miniapp details), never from third-party pages or guesswork.

| Category | Showroom miniapp name | App ID | Provider | Countries | Currencies (XAF?) | Required user fields | Fees / revenue share | Settlement rules | Refund rules | Sandbox test IDs |
|---|---|---|---|---|---|---|---|---|---|---|
| Games | | | | | | | | | | |
| eSIM | | | | | | | | | | |
| Bill Payments | | | | | | | | | | |
| Hotel booking | | | | | | | | | | |
| Gift Cards | | | | | | | | | | |

Notes:
- If XAF is not settled in XAF, state the settlement currency and who converts
  (merchant of record).
- "Required user fields" = what Boxo/that miniapp needs: opaque `reference`,
  email, phone, name, country — only when verified and required by that miniapp.
- Never put balances or wallet data in `custom_attributes`.

## 3. Questions to send to Boxo

Send this list to Boxo and record the answers here (with the page/dates):

1. **Web / PWA host support:** Can a web app or PWA be a Boxo host (iframe or web
   SDK)? If yes, which SDK, which domains are allowed, and are Connect and
   Payments fully supported on web?
2. **XAF and settlement currency:** Is XAF supported as a payment and settlement
   currency? If not, what is settled and who performs conversion?
3. **Merchant of record:** Who is the merchant of record for miniapp purchases
   (eSIM, gift cards, games, bill payments)? Who bears refund responsibility and
   what are the refund rules per category?
4. **Revenue share:** What is the Boxo revenue share / payout split per category?
5. **eSIM provider terms:** Which eSIM provider backs the Showroom eSIM miniapp,
   activation flow, expiry rules and test plan IDs?
6. **Data protection agreement:** Is there a DPA covering user data shared
   through Boxo Connect (reference, email, phone, names)? What is retained by
   Boxo and for how long?
7. **Sandbox access:** How do we get sandbox host-app credentials and sandbox
   miniapps? Are there test IDs per category (games/eSIM/bill payments/hotels)?
8. **Boxo egress IPs + public key:** What IPs should we allowlist for Boxo →
   host requests, and where is Boxo's public key for request-signing verification
   published?
9. **Expo / EAS support for the React Native SDK:** Is
   `@appboxo/react-native-sdk` supported with Expo development builds / EAS, or
   only bare React Native? Which RN versions, New Architecture status, iOS
   minimum, Android minSdkVersion?
10. **Store guidance:** Apple App Store Review Guideline 4.7 (mini apps) and
    Google Play requirements for apps that host miniapps and sell services
    (eSIM, gift cards, game items) — what disclosures, index of software, age
    rating, and purchase-policy decisions are needed before submission?

## 4. Registry shape (filled from this document)

```ts
// src/lib/boxo/registry.ts — populated by the owner from §2 above
export const BOXO_SHOWROOM_REGISTRY = {
  games: { appId: '', provider: '', countries: [], currencies: [], xaf: false, requiredUserFields: [], status: 'sandbox' },
  esim: { ... },
  billpay: { ... },
  hotels: { ... },
  giftcards: { ... },
} as const;
```

## 5. Sign-off

| Item | Owner | Value | Date |
|---|---|---|---|
| Host client_id / secret_key | | | |
| Dashboard URL + endpoint registration | | | |
| Miniapp App IDs (all categories) | | | |
| Boxo answers to §3 questions | | | |
