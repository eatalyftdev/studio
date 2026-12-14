# Staging Isolation and Acceptance Gate

**Status:** Approved release architecture; environment provisioning and end-to-end acceptance remain pending.

## 1. Release flow

- `main` is the only source-of-truth branch.
- Changes are reviewed and merged to `main` only after CI passes.
- CI builds one immutable artifact from the approved `main` commit.
- The artifact is deployed to `staging.eatalyft.cm` first.
- Web, mobile, provider callbacks, miniapps and scheduled jobs are tested in staging.
- Production promotion requires a manual approval and deploys the exact same artifact.
- A push or merge must never deploy directly to production.
- Keep Vercel and its configuration available until VPS staging is accepted and rollback is verified.

## 2. Firebase isolation in one project

The intended arrangement is one Firebase project with separate environment data stores where the Firebase product supports them:

| Surface | Staging | Production |
| --- | --- | --- |
| Firebase project | Same approved project ID | Same approved project ID |
| Firestore | Separately provisioned named database | `(default)` database |
| Authentication | Dedicated staging/test accounts | Real customer accounts |
| Realtime Database | Separate staging instance/URL | Production instance/URL |
| Cloud Storage | Separate staging bucket in the same project | Production bucket |
| FCM | Test devices/tokens only | Production devices/tokens |

A shared Firebase project does not mean sharing production collections. The staging build must fail closed if it resolves Firestore database `(default)`. The server, web and mobile clients now fail closed unless staging uses a separately provisioned named Firestore database, a different Realtime Database URL, and a separate Storage bucket. Environment selectors are `EATALYFT_ENVIRONMENT`, `NEXT_PUBLIC_EATALYFT_ENVIRONMENT` and `EXPO_PUBLIC_EATALYFT_ENVIRONMENT`; each surface must receive its own staging resource variables.

**Provisioning gate:** create and verify the named staging Firestore database in the confirmed Firebase project before deploying the staging build. Do not guess its ID. Set all server, web and mobile database ID variables to the exact provisioned ID.

## 3. Project identity gate

The repository's `.firebaserc` currently names `eatalyft-d0038`. Runtime Admin SDK credentials and browser Firebase configuration must resolve to that same approved project. The server now rejects a mismatch between `FIREBASE_PROJECT_ID` and `NEXT_PUBLIC_FIREBASE_PROJECT_ID` when both are set.

Before provisioning, verify the project ID from the deployed runtime credentials and Firebase Console. Do not rely on a source-code comment or local CLI alias as proof of the deployed target.

## 4. Data copied from production

- Use an explicit, approved export/snapshot from production.
- Sanitize personal information, phone numbers, email addresses, identity documents, payment references and secrets before importing to staging.
- Import only into the staging Firestore database and staging Storage bucket.
- Never restore a production backup over staging without checking the target project and database.
- Do not copy production payment credentials, webhook secrets, session secrets, encryption keys or service-account private keys.
- Use synthetic balances and transactions for money-flow tests. Never simulate a real customer balance or send a live collection/disbursement from a staging test.

## 5. Authentication and test accounts

Firebase Authentication is project-scoped and is not isolated merely by selecting another Firestore database. Use dedicated test accounts for staging. Do not use an administrator's production account as a staging test identity. Do not grant production admin claims to staging test accounts.

Test accounts should use controlled test email addresses and phone numbers, be labelled as staging/test users in the staging database, and be removed or disabled after acceptance. Staging account creation must not mutate production customer documents.

## 6. Payments and external services

- Use Maviance staging base URL and staging credentials supplied by Maviance.
- Use Boxo's sandbox/test configuration where available and separate staging callback URLs.
- Do not enable live provider credentials in staging.
- Card payments require a real hosted-checkout provider adapter and server-side verification. A visible CARD option in the UI is not evidence that a card processor is connected.
- Staging callbacks must resolve to staging transaction records only.
- Outbound WhatsApp/email notifications are suppressed by default in staging. To test them, explicitly enable `STAGING_EXTERNAL_NOTIFICATIONS_ENABLED` and allowlist test user IDs/recipient addresses. FCM remains separately disabled unless `STAGING_FCM_ENABLED` is enabled and test device tokens are allowlisted. Never copy production FCM tokens into staging.
- Use idempotency references with an environment prefix, for example `STG-`, and never reuse production references.
- Never mark a payment successful from a browser/client assertion; verify through the provider's authenticated callback or server-side status check.
- Do not fulfil a Boxo or Maviance order until the authoritative provider status is successful.

## 7. Acceptance test sequence

1. Landing page, registration, login, password reset and logout on staging.
2. Create dedicated customer, provider/merchant and admin test accounts with least privilege.
3. Confirm each account reads/writes only staging records.
4. Verify service discovery, pricing quote, fee display and final amount in web and mobile clients.
5. Test wallet payment, MTN, Orange and card paths only with provider sandbox/test methods.
6. Test Boxo order creation, customer total, fee snapshot, callback, status polling, fulfilment, expiry, refund and monthly reconciliation.
7. Test Maviance merchant/service catalogue, bill lookup, airtime/data, vouchers, subscriptions, quote, execute, callback, verification fallback and duplicate-event handling.
8. Test bus bookings: 200 XAF per seat, 100% base fare to agency, no sub-agent split, platform fee credited once, and no ticket fulfilment before verified payment.
9. Test commission deduction exactly once at service settlement and zero withdrawal fee for every role.
10. Test failed, cancelled, timed-out, duplicate and out-of-order callbacks.
11. Confirm no staging writes appear in production Firestore, RTDB, storage, wallets, transactions or provider dashboards.
12. Confirm scheduled jobs and notification callbacks use staging resources.
13. Record test evidence and obtain owner acceptance before promoting the same artifact to production.

## 8. Current blockers

- Confirm deployed Firebase project ID against the repository's `eatalyft-d0038` alias.
- Provision a named staging Firestore database in that project.
- Provision or confirm an isolated staging Realtime Database instance and a separate staging Storage bucket with staging-only rules.
- Configure staging notification suppression and explicit test-user, recipient and FCM-token allowlists.
- Supply Maviance staging credentials and base URL through the secure server environment, never through chat or source control.
- Confirm Boxo staging credentials, registered app IDs and callback URLs.
- Identify and configure the card-acquiring/hosted-checkout provider. Card acceptance is not configured; the Card option is hidden. Card issuing is a separate capability.
- Implement the missing shared `/api/payments/quote` and `/api/payments/initiate` lifecycle and Maviance callback-to-order settlement before end-to-end MoMo testing.
- Confirm Maviance's fee/settlement model for VAS orders so the EataLyft Platform Fee can be collected without an unintended second customer payment.
- Expand Boxo currency support beyond XAF only after FX conversion and provider settlement are implemented.
- Deploy the reviewed artifact to staging and run the acceptance sequence above.

No production DNS change, production data mutation, production provider charge or Vercel removal is authorized by this document.
