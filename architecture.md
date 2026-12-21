# EataLyft Horizon — Architecture

## 1. Authority and boundaries

Firebase is authoritative for application identity, profiles, roles, OTP challenge state, signup state, Firestore data, storage objects, wallets, financial ledgers, bookings, trips, tickets and service records. Firebase Authentication owns identity credentials; Firestore owns application profile and authorization metadata; Firebase Storage owns uploaded files.

Vercel hosts the web application and trusted Next.js APIs. Server APIs use Firebase Admin SDK and enforce privileged operations. Client applications use Firebase SDKs and real-time listeners for authorized reads.

MariaDB must not be a runtime dependency or source of truth. Existing MariaDB references are legacy migration debt and must be removed from authentication, session, profile, OTP, RBAC and financial request paths before the Firebase-only target is considered complete. Do not silently use MariaDB as fallback when Firebase fails. Fail closed for financial and authentication operations.

## 2. Core collection model

| Collection | Document key | Purpose |
|---|---|---|
| users | Firebase UID | Customer profile and safe preferences |
| admins | Firebase UID | Admin/staff role metadata |
| agency_memberships | Firebase UID | Agency ID, branch ID, role and membership status |
| agencies | Agency ID | Agency profile and branch metadata |
| trips | Trip ID | Canonical live trip, seat inventory and pending/booked seat arrays |
| bus | Ticket ID | Canonical ticket records for web, mobile and station sales |
| wallets | Firebase UID | Personal wallet |
| agency_wallets | Agency ID | One consolidated wallet per agency |
| wallet_ledger | Entry ID | Immutable personal/platform financial entries |
| agency_wallet_ledger | Entry ID | Immutable agency wallet activity |
| agency_withdrawals | Withdrawal ID | Agency withdrawal requests and approvals |
| ledger_idempotency | Idempotency key | Exactly-once financial operation guard |
| otp_challenges | Challenge ID | OTP hash, channel, expiry, attempts and provider status |
| otp_signup_sessions | Phone key | Signup state and hashed one-time token |
| otp_rate_limits | Deterministic subject key | Abuse counters and block expiry |
| otp_phone_reservations | Phone key | Reserved/registered phone state |
| platform_config | Config ID | Server-only financial and platform configuration |
| settings | Settings ID | Non-secret application/provider policy settings |

Collection names are case-sensitive. Do not create parallel busTrips, busBookings or bus_tickets sources for the same live seat/ticket domain. Historical collections may be read during migration only where explicitly documented.

## 3. Bus consistency model

Every trip has one canonical trips/{tripId} document. Online customers and agency station agents must call trusted reservation APIs that transact against this same document. A successful hold atomically adds selected seats to pendingSeats and writes pending ticket records to bus/{ticketId}. The UI reflects pending seats through Firestore listeners.

Payment verification and ticket confirmation are one trusted settlement operation. It validates the hold, payment evidence, wallet balance/provider status and idempotency claim, then removes pending seats, adds booked seats, updates occupancy and confirms ticket records. Failed or expired holds are released transactionally. The station portal must never keep a private seat inventory.

Seat holds should expire after five minutes unless a measured checkout flow justifies a shorter configurable period. Expiry workers must be idempotent and must never release a paid/confirmed seat. Firestore listeners provide live propagation; they do not replace transaction-level conflict checks.

## 4. Agency wallet and access model

One agency_wallets/{agencyId} wallet is shared by every branch. Branch and agent activity is attributed using agency_memberships/{uid} and branchId on each ticket/ledger event.

- Agency owner: full agency-wide oversight and withdrawal authority.
- Branch manager: branch-scoped reporting and withdrawals limited to eligible branch earnings and policy limits.
- Agent: live ticket sales, trip totals and consolidated wallet visibility; no withdrawal authority.
- Customer: own ticket and payment records only.
- Admin/super-admin: audited oversight according to RBAC.

The server derives role, agency and branch from Firebase membership documents. It never trusts client-supplied agency IDs, branch IDs, totals or withdrawal limits. Available-to-withdraw is calculated from settled eligible branch earnings minus prior withdrawals/holds. No withdrawal may exceed eligible available funds. Owner-level override remains subject to balance, compliance and audit requirements; no-limit does not mean negative balance or bypass provider verification.

## 5. Platform treasury and wallets

Each customer has a personal wallet. Each agency has one consolidated agency wallet. Sub-admins do not receive platform wallets unless explicitly approved by policy. The designated super-admin wallet is the destination for platform fees and profits. Its UID must be stored in protected Firebase platform configuration and validated against the super-admin role before any credit. Fees must never be credited to an arbitrary admin UID.

## 6. OTP

Reawap is the primary WhatsApp delivery provider. SMSPro is the fallback for Reawap failures/timeouts. Both receive the same generated code from one request. A user may explicitly select SMS instead of WhatsApp. OTP verification is based on the server-stored keyed hash, expiry, purpose and attempt count, not provider delivery status. Persist challenge and signup state in Firestore; never persist plaintext OTP. Enforce atomic attempt increments, resend cooldown, per-phone/IP/device limits and expiry.

## 7. Payments

All payment methods use a provider-neutral payment intent lifecycle: created → pending → provider-verified → settled, or failed/expired/reversed. Provider callbacks must be authenticated and idempotent. A client-side success screen is never proof of payment. Cameroon launch: MTN and Orange Money via configured Maviance/Smobilpay service IDs. Wallet and bus checkout must not confirm without verified provider or atomic internal-wallet settlement.

## 8. Security, indexes and operations

Firestore rules are additive and least-privilege. Clients may subscribe to authorized trip/ticket/wallet views but cannot write financial balances, ledgers, OTP state, ticket payment status or seat inventory. Trusted APIs use Admin SDK and enforce the same role/ownership rules. Composite indexes live in firestore.indexes.json.

Required tests include rules tests for customers, agency owners, branch managers, agents, sub-admins and super-admin; simultaneous seat holds; payment/expiry races; idempotent provider callbacks; P2P concurrent debits and fee credits; agency branch withdrawal limits; OTP fallback using the same code; and currency-specific integer arithmetic.

## 9. Release gates

A feature is not complete merely because code is committed. Completion requires type-check/build, automated unit/integration tests, Firestore emulator rules tests, provider sandbox verification, mobile device tests and deployed configuration validation. Missing credentials (Mapbox, Boxo, OAuth, payment provider, EAS) remain explicit configuration blockers, never fabricated values.
