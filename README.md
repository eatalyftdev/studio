# EataLyft Horizon

**One App. Infinite Moves.**

EataLyft is a Firebase-first mobility and fintech platform connecting passengers, transport agencies, station teams and digital services. This repository contains the customer web application, mobile customer app, agency/station workflows, admin tooling and backend APIs.

## Platform architecture

| Layer | Technology | Responsibility |
|---|---|---|
| Web | Next.js App Router, React, TypeScript | Customer, agency and admin web experiences |
| Mobile | Expo / React Native | Android-first customer application; iOS release follows |
| Identity | Firebase Authentication | Email/password, phone and social identity |
| Database | Cloud Firestore | Authoritative profiles, trips, seats, tickets, wallets, ledgers, OTP state and service records |
| Files | Firebase Storage | User and service media, documents and uploads |
| Server | Next.js route handlers + Firebase Admin SDK | Trusted validation, payment callbacks and atomic financial mutations |
| Live state | Firestore listeners | Seat maps, ticket status, agency balances and trip activity |
| Hosting | Vercel | Web application and scheduled server jobs |
| Observability | Sentry, PostHog, Firebase Crashlytics | Errors, product analytics and mobile crash reporting |

Firebase is the system of record. MariaDB is not a runtime authority for authentication, OTP, financial records, bookings or user profiles. Historical MariaDB integration is legacy migration debt and must be removed or isolated. Redis may support documented ephemeral workloads only; it must not become a competing source of truth.

## Bus booking and agency operations

- trips/{tripId} is the canonical live trip and seat-inventory document shared by web, mobile and agency/station workflows.
- bus/{ticketId} is the canonical ticket collection for online and in-person agency sales.
- agency_memberships/{uid} maps each agency owner, branch manager and agent to one agencyId and role.
- agency_wallets/{agencyId} represents one wallet per agency across all branches.
- agency_wallet_ledger/{entryId} and agency_withdrawals/{withdrawalId} provide agency financial history.
- Seat holds are pending and expire; a ticket becomes confirmed only after verified payment and atomic settlement.
- All seat reservations, ticket writes and wallet settlement are performed by trusted server transactions. Clients subscribe to Firestore but cannot directly mutate seat inventory or ticket payment status.

Agents can view agency live tickets and balances but cannot withdraw. Branch managers may withdraw only within authorized branch earnings/limits. The agency owner manages the consolidated agency wallet. These checks must be enforced in server APIs, not only in UI or Firestore client rules.

## Wallet and financial controls

- Wallet amounts are integer minor units; currency and unit conversion must be explicit.
- Every mutation uses Firestore transactions, immutable ledger entries and idempotency claims.
- P2P transfers apply the configured 3% service fee.
- Platform fees and profits are intended for the designated super-admin wallet; sub-admin accounts do not receive separate wallets.
- Agency ticket revenue is credited to the single agency wallet.
- No payment is successful until provider results/webhooks are authenticated and reconciled. A client redirect or submitted reference is not payment proof.
- Cameroon mobile-money launch scope: MTN Mobile Money and Orange Money through approved Maviance/Smobilpay service IDs.
- Payment providers are isolated behind adapters for later card and international providers.

## OTP and authentication

Reawap is the primary WhatsApp OTP provider. If it fails or times out, SMSPro must deliver the exact same generated OTP. Users may select WhatsApp or SMS. OTP hashes, expiry, attempt counters, signup state and abuse controls are stored in Firestore; plaintext codes must never be persisted.

Social authentication targets Google and Facebook on Android/web, with Apple Sign In on iOS. OAuth credentials and redirect URIs are configured through environment variables and Firebase provider configuration. Never commit secrets or signing credentials.

## Maps and external services

Mapbox is the required maps provider. Google Maps integrations are being removed. Boxo integration is prepared for credentials supplied through environment variables; no placeholder or fabricated API key is valid.

## Local development

1. Install repository dependencies with the package manager indicated by the lockfile.
2. Copy .env.example to .env.local.
3. Configure Firebase client/Admin credentials, public app URLs, OAuth credentials, Mapbox token and enabled payment/messaging credentials.
4. Install mobile dependencies under mobile/customer.
5. Run web and Expo development commands defined by package.json and the mobile workspace.

Use the Firebase Emulator Suite for Auth, Firestore and Storage rule tests where configured. Never use production credentials in local test projects.

## Deployment and verification

- Web hosting: Vercel.
- Deploy firestore.rules and firestore.indexes.json only after emulator/rules validation.
- Mobile: use EAS profiles in mobile/customer/eas.json and configure real Firebase native files, EAS project ID and platform signing credentials.
- Run lint, type-check, unit/integration tests, Firestore rules tests and Android device build before release.
- Payment, OTP, seat-race and wallet concurrency tests must be completed against provider sandbox/test environments before production.

## Security principles

- Never trust client-provided payment success, role, agency membership, wallet balance or seat availability.
- Keep Admin SDK credentials and provider secrets server-side.
- Client writes to financial ledgers, OTP challenges, ticket payment states and seat inventory are denied.
- Use idempotency keys for all payment and wallet operations.
- Keep audit trails for agency withdrawals, admin actions and financial adjustments.

## Project status

This repository is under active implementation. A committed change is not proof of a successful build, deployed Firebase rules, provider certification or production payment verification. Release status must be based on automated tests, emulator results, provider sandbox evidence and real-device validation.
