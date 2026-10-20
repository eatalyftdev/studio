# Auth Redesign: Staging and Rollout Checklist

## 1. Preview access

`vercel.json` currently builds only `main` and `feat/bus-trip-manifests`:

```text
test "$VERCEL_GIT_COMMIT_REF" != "main" && test "$VERCEL_GIT_COMMIT_REF" != "feat/bus-trip-manifests"
```

To review `auth/role-auth-redesign` without merging, add one prefix rule for
`auth/`, `security/`, `refactor/` and `infra/` as a single allowlist change, or
add the exact branch for a short-lived preview.

Do not weaken the check to build every branch.

## 2. Environment scopes

Configure these for Preview and Production separately. Never copy production
service accounts into Preview.

### Required for auth

- Firebase web config values used by the client.
- Firebase Admin service account or workload identity for the server.
- Session signing secret.
- `NEXT_PUBLIC_APP_URL` set to the real preview/production origin, including
  scheme and port where applicable.

### Required for full signup coverage

- Supabase URL and service key for driver document uploads.
- WhatsApp provider credentials for customer OTP.

### Required for observability

- `SENTRY_AUTH_TOKEN`
- `SENTRY_ORG`
- `SENTRY_PROJECT`

All three must be present in the build environment, not only in a local file.
Without them the build guard intentionally fails so source maps are never
shipped.

### Required for scheduled routes

- `CRON_SECRET`

## 3. Data and rules

- Run migrations before enabling signup against a shared database.
- Verify `users`, `vendors`, `drivers`, `agents`, `hotels`, `handymen`,
  `nannies`, `creators`, `agencies` and `realtors` collections exist.
- Deploy Firestore rules only after review; the last commit does not change
  rules.
- Confirm the Admin SDK database ID matches the deployed database.

## 4. Smoke test

Run on the preview origin with a clean browser profile.

1. Vendor: signup, land on dashboard, reload, confirm session.
2. Hotel: signup, land on dashboard, reload.
3. Agent: signup, land on pending, reload.
4. Creator: signup, land on dashboard.
5. Agency: signup, land on dashboard; confirm agency, manager and fleet docs.
6. Handyman and nanny: signup, land on dashboard, no runtime error.
7. Forgot password: switch EN/FR, submit an unknown email, confirm localized
   feedback and that the role login link is preserved.
8. Sign out, then open a protected route and confirm the role login redirect.
9. Check the session cookie is HttpOnly and has the expected lifetime.
10. Confirm no source map is reachable under `/_next/static/`.

## 5. Known preview blockers

- Preview allowlist.
- Supabase credentials for driver uploads.
- WhatsApp sandbox for customer OTP.
- Sentry credentials in the build scope.

## 6. Rollback

- Revert the branch merge; no data migration is required for the session fix.
- Creator and agency profiles are additive documents. Disable self-signup by
  removing the role from the signup configuration if a rollback must stop new
  writes immediately.
- Keep the Firestore fallback list in place during rollback; removing it
  reintroduces the claim-less role mismatch.
