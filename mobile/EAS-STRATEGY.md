# Mobile EAS + environments strategy (Phase 1)

## Channels (already in every eas.json — keep)

`development` (dev client, internal) → `preview` (APK, internal) →
`production` (AAB + remote credentials, `autoIncrement`).

## Per-environment config (add per app)

`app.json` → `app.config.ts` reading `APP_ENV` / EAS profile `env`:

```ts
// apps/<app>/app.config.ts
export default ({ config }) => ({
  ...config,
  scheme: 'eatalyft',
  extra: {
    apiBaseUrl: process.env.API_BASE_URL,   // dev/staging/prod
    kycReturnScheme: 'eatalyft',
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
});
```

`eas.json` build profiles gain `"env": { "API_BASE_URL": ..., "APP_ENV": ... }`.
API client picks `extra.apiBaseUrl` with dev/staging/prod fallback
(`packages/api-client` already supports all three).

## EAS Update (OTA)

- `production` channel = store builds; push JS-only fixes via
  `eas update --channel production`. Native changes → new build.
- Rollback: `eas update --channel production --branch <prev>` (republish last
  known-good) or point channel back; document the build number in BUG-REPORT.md.

## Pre-beta checklist (from MOBILE-AUDIT.md §5)

1. `google-services.json` + `GoogleService-Info.plist` per app (never commit real ones — see `.gitignore`)
2. `eas init` per app → real `extra.eas.projectId`
3. Play `serviceAccountKeyPath` + App Store Connect IDs in eas.json submit
4. Replace placeholder `assets/` artwork per app
5. `npx expo-doctor` clean per app (see EXPO-UPGRADE.md)

## Store submission pointers

Track `internal` → closed testing → production. Universal/app links:
`applinks:eatalyft.cm` + Android intent-filter for `eatalyft://kyc/return`
(KYC deep link). Account deletion screen is mandatory for review.
