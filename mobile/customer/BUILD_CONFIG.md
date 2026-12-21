# Customer Expo build configuration

The customer app is an Expo project shared by Android and iOS. Native Firebase configuration files and EAS credentials are intentionally not committed.

## Link the EAS project

1. Install and authenticate the Expo CLI: `npx eas-cli login`.
2. From `mobile/customer`, run `npx eas-cli init` and select/create the EataLyft Expo project.
3. Run `npx eas-cli project:info` and copy the project ID into the EAS environment as `EXPO_PUBLIC_EAS_PROJECT_ID`.
4. Set `EXPO_OWNER` to the Expo account or organization that owns the project.
5. Verify the resolved config with `npx expo config --type public`.

Do not invent a project ID or reuse a project owned by another Expo account.

## Firebase native configuration

In Firebase Console → Project settings → Your apps, download the Android `google-services.json` and iOS `GoogleService-Info.plist` files for the registered customer app IDs:

- Android: `cm.eatalyft.customer`
- iOS: `cm.eatalyft.customer`

Do not commit these files. Add them to the EAS environment as **file-type** variables:

- `GOOGLE_SERVICES_JSON`
- `GOOGLE_SERVICE_INFO_PLIST`

The dynamic Expo config reads the file paths supplied by EAS. For local native builds, set these variables to the local file paths.

## Build profiles

From `mobile/customer`:

- Android development: `npx eas-cli build --platform android --profile development`
- Android preview: `npx eas-cli build --platform android --profile preview`
- iOS preview: `npx eas-cli build --platform ios --profile preview`
- Production Android App Bundle: `npx eas-cli build --platform android --profile production`
- Production iOS: `npx eas-cli build --platform ios --profile production`

The first store rollout should use the Android preview build and Google Play internal testing. Keep iOS preview builds available for parity testing before the later iOS store launch.

## PostHog

Set `EXPO_PUBLIC_POSTHOG_KEY` to the PostHog project ingestion key and `EXPO_PUBLIC_POSTHOG_HOST` to the correct regional ingestion host. Do not put a PostHog Personal API key in the mobile app.

PostHog records app-open, identified-user, and React render-exception events. It is product analytics and JS exception telemetry, not a replacement for native crash reporting. Native Sentry/Crashlytics integration still requires the mobile SDK packages and platform build verification.

## Store credentials

Android Play service-account credentials and Apple App Store Connect credentials must be configured in EAS Submit/credentials after the project is linked. No placeholder credentials are stored in `eas.json`.
