# Expo SDK upgrade runbook (Phase 1 — run locally, shell is dead in automation)

Apps are on **SDK 51** (RN 0.74, React 18, expo-router 3). Target: **latest
stable SDK** at the time you run this. Do NOT hand-pin versions blind —
let the toolchain resolve them:

```bash
cd apps/eatalyft-user   # repeat per app (after scripts/mobile-to-monorepo.mjs)
npx expo upgrade        # interactive: bumps expo + all expo-* + RN + router
npx expo-doctor         # must be clean before proceeding
npx tsc --noEmit        # then fix breaking renames (usually: router, maps, notifications)
npx expo start --dev-client
```

## Known watch-items (verify against the SDK changelog on upgrade day)

- React 19 / Hermes: new-arch defaults — test reanimated layouts + maps first.
- `expo-router` major bumps rename file-convention edge cases — run every route.
- `expo-notifications`: FCM token flow (`useFcmRegister`) re-test on real devices.
- `react-native-maps` native rebuild required (dev client / preview APK, not Expo Go).
- `expo-secure-store`, `expo-local-authentication`, `expo-web-browser`,
  `expo-localization` (new in Phase 2): add via `npx expo install <pkg>`
  so versions align with the SDK.
- `pnpm install` at repo root after the move; commit `pnpm-lock.yaml`.

## After green upgrades

`eas build --profile preview` per app → install APKs on low-end Android
(Cameroon reality: Hermes, compressed images, virtualized lists — Phase 6 QA).
