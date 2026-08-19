# EataPay Cloudflare WAF Configuration

## Purpose

The main EataLyft application now authenticates server-to-server requests to EataPay with the `X-Internal-Service-Key` header. The shared value is stored in `EATAPAY_INTERNAL_KEY` in both deployments. The application also sends the explicit user agent `EataLyft-MainApp/1.0`.

This document is intentionally operational guidance only. No Cloudflare configuration is changed by application code.

## Required environment configuration

Generate one secret with at least 32 random bytes, for example:

```bash
openssl rand -hex 32
```

Set the resulting value as `EATAPAY_INTERNAL_KEY` in both the EataLyft main-app environment and the EataPay microservice environment. Do not place the value in source control, logs, client-side variables, screenshots, or support tickets.

The EataPay service rejects missing or mismatched headers on `POST /api/payments/collect`, `POST /api/payments/deposit`, and `POST /api/payments/refund` with JSON `401`/`403` responses before MeSomb dispatch. MeSomb webhook requests use their existing HMAC signature mechanism and do not use this internal header.

## Cloudflare dashboard rule

1. Open the `eatalyft.cm` zone in Cloudflare.
2. Go to **Security → WAF → Custom rules → Create rule**.
3. Give the rule a clear name such as `Allow authenticated EataLyft payment service calls`.
4. Use a condition equivalent to:

```text
(http.request.uri.path starts_with "/api/payments/"
 and http.request.headers["x-internal-service-key"][0] eq "<EATAPAY_INTERNAL_KEY>")
```

5. Choose **Skip** as the action.
6. Skip only the protections needed for these authenticated payment requests: **All remaining custom rules** and **Bot Fight Mode / Super Bot Fight Mode**, if those options are available in the account’s Cloudflare plan.
7. Do not disable Bot Fight Mode or WAF protection at the zone level. Do not create a broad hostname-wide allow rule.
8. Deploy the rule.

Keep the secret value private when entering the expression. Cloudflare rule audit logs and Security Events should be treated as sensitive.

## Verification checklist

Test the route from the main application with a non-production payment or an approved staging transaction. In **Security → Events**, confirm the matched request is marked as skipped for the intended rule and remains scoped to `/api/payments/`.

Test the microservice directly without the header. The response should be JSON with status `401` and error `INTERNAL_AUTH_REQUIRED`. Test with an incorrect header and expect JSON `403` with error `INTERNAL_AUTH_INVALID`. Test with the correct header and expect the request to reach normal validation/dispatch logic.

Confirm that `POST /webhooks/mesomb` still authenticates using `X-MeSomb-Webhook-Signature`. The new internal header is not required on that webhook path.

## Retry and duplicate-charge protection

The main-app client retries only a detected HTTP 403 HTML challenge, waits 750 milliseconds, and sends the identical request body again. The original `trxID` is preserved on the retry. The EataLyft payment route persists the transaction under that same `trxID`, and the microservice receives it as the MeSomb reference. This preserves the reconciliation key and prevents the retry from creating a second logical payment reference.

The retry must not be used for legitimate JSON MeSomb declines, invalid credentials, invalid phone numbers, or other non-challenge responses. Final payment success remains webhook-authoritative; the dispatch response alone never credits a wallet.

## Longer-term follow-up

Consider moving main-app-to-EataPay traffic to Render private networking or an equivalent private service-to-service network. This should be tracked as a separate infrastructure project and should not be enabled until connectivity, secret rotation, observability, and rollback procedures are defined.
