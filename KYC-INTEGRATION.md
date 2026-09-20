# KYC-INTEGRATION.md — Didit verification (confirmed against live docs)

> Verified 2026-09-20 against `docs.didit.me` (Sessions API, Webhooks,
> Verification Statuses, API Full Flow) and `didit.me` integration guides.
> Where the task prompt differs, **the docs win** — differences flagged with ⚠️.

## 1. Session creation (confirmed)

- **Endpoint:** `POST https://verification.didit.me/v3/session/`
- **Auth header:** `x-api-key: <DIDIT_API_KEY>` (401 on missing/invalid)
- **Body:** `{ workflow_id: <UUID>, vendor_data: <our user id>, callback?: <return URL>, metadata?: {...} }`
- **Response 201:** `{ session_id, session_number, session_token, url, vendor_data, metadata, status: "Not Started" }`
- ⚠️ The redirect field is named **`url`**, not `verification_url` / `session_url`
  (marketing pages say `session_url`; the API reference says `url` — code reads
  `url` with `session_url` fallback).
- `callback` gets `verificationSessionId` + `status` appended as query params and
  **supports custom schemes (`myapp://`)** → mobile deep-link return, then the app
  polls `GET /api/kyc/status`.
- **Didit-side idempotency:** same `vendor_data` + an unfinished session
  (Not Started / In Progress / Resubmitted / Awaiting User) on the workflow's
  latest published version → the **existing** session is returned (still 201).
  Our `POST /api/kyc/start` mirrors this: one open session per user.
- `workflow_id` is a stable UUID from Console → Workflows. Tier 1 and Tier 2 use
  **different workflow IDs** (basic vs +AML/PoA modules).
- `sandbox_scenario` (sandbox only) forces outcomes for testing.
- Failure modes: 400 unknown `workflow_id`; 400 blocklisted `vendor_data`;
  400 Face-Match without portrait and no stored face; credits exhaustion.

## 2. Webhooks (confirmed)

- **Subscribe:** destination with `webhook_version: "v3"`, events `status.updated`
  (+ `data.updated` if needed). Secret = destination's **`secret_shared_key`**.
- **Headers (all three sent, pick what survives your stack):**

  | Header | Scheme |
  |---|---|
  | `X-Signature-V2` | HMAC-SHA256 over **sorted, Unicode-preserved canonical JSON** — ✅ recommended |
  | `X-Signature` | HMAC-SHA256 over **exact raw bytes** (works only pre-parse) |
  | `X-Signature-Simple` | HMAC-SHA256 over `"{timestamp}:{session_id}:{status}:{webhook_type}"` — envelope only |
  | `X-Timestamp` | Unix seconds; **reject if `abs(now - ts) > 300`** |

- ⚠️ The prompt says "HMAC over the raw request body". Per docs, **V2 canonical
  JSON is the recommended scheme**; raw-bytes works only when nothing re-encodes
  the body. Our handler: try **V2 → X-Signature (raw) → Simple**, timing-safe
  compare throughout. A Simple-only verification **must re-fetch the decision**
  before granting VERIFIED (it doesn't authenticate the body).
- **Envelope (flat, no nested `data` object):** `webhook_type`, `event_id`,
  `session_id`, `status`, `timestamp`/`created_at` (epoch sec), `application_id`,
  `environment: "live" | "sandbox"`, `workflow_id`, `workflow_version`,
  `vendor_data`, `metadata`, `sandbox_scenario`, `decision` (only on
  Approved/Declined/In Review/Abandoned).
- **Retries reuse `event_id`** → dedupe on it. **Respond within 5 seconds** —
  verify, persist, 200, then process.
- `environment` separates live vs sandbox deliveries; sandbox payloads never
  touch production user state (handler enforces env match).

## 3. Statuses (confirmed — exact strings, case-sensitive, spaces included)

`"Not Started"`, `"In Progress"`, `"Approved"`, `"Declined"`, `"In Review"`,
`"Awaiting User"`, `"Resubmitted"`, `"Abandoned"`, `"Expired"`, `"Kyc Expired"`
(note: single capital K). Decision endpoint may surface UPPER_CASE variants in
some contexts → our mapper **normalizes case** before matching (documented
deviation for robustness; raw provider strings still never leak into the app).

Internal mapping: Not Started/In Progress/Awaiting User → PENDING; In Review →
IN_REVIEW; Approved → VERIFIED; Declined → REJECTED; Resubmitted → PENDING
(re-open); Abandoned/Expired/Kyc Expired → EXPIRED. Downgrade of VERIFIED is
refused unless the event is an explicit terminal loss (Declined/Kyc Expired)
tied to the user's *current* session.

## 4. Confirm-before-grant (confirmed pattern)

`GET https://verification.didit.me/v3/session/{session_id}/decision/` with
`x-api-key` returns V3 **plural arrays** (`id_verifications[]`,
`liveness_checks[]`, `face_matches[]`, `aml_screenings[]`,
`proof_of_address_checks[]`, …). Webhook handler re-fetches on every
would-be VERIFIED transition (best-effort; on fetch failure the event is
queued as IN_REVIEW rather than granted).

## 5. Sandbox vs production (confirmed)

Separate console environments/applications; `sandbox_scenario` arms deterministic
outcomes; webhook `environment` field gates state writes. Admin Third-Party card
keeps credentials strictly per-environment (see Phase 6).

## 6. What we do NOT store

Document images, selfies, full OCR extracts — provider-side only. We persist
`document_type`, `issuing_country`, pass/fail flags, and (only where a business
rule needs them) name/DOB **encrypted** with configurable retention.

## 7. Mobile deep-link return (v1)

- Web: `POST /api/kyc/start` uses `KYC_RETURN_URL` (default
  `{NEXT_PUBLIC_APP_URL}/kyc/return`). Didit appends `verificationSessionId` +
  `status`; `/kyc/return` ignores both for decisions and polls
  `GET /api/kyc/status` (server truth) until terminal.
- Mobile (Expo): pass `callback: "eatalyft://kyc/return"` in the start request
  body (the API accepts a per-call `callback` override), open the returned
  `url` in an in-app browser, and on deep-link return poll the same status
  endpoint. Register the `eatalyft://` scheme in app config. No native
  camera/document code — the hosted page owns capture on both platforms.
