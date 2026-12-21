# EataLyft Customer App — EAS project and native release memo

## Current repository configuration

- Expo app slug: `eatalyft-customer`
- Android application ID: `cm.eatalyft.customer`
- iOS bundle identifier: `cm.eatalyft.customer`
- EAS build profiles: `development`, `preview`, and `production`
- Production Android output: AAB
- Development Android output: APK
- iOS production credentials: remote EAS credentials

## Blocking configuration item

The Expo config currently contains an empty `expo.extra.eas` object. The real EAS `projectId` must be generated or confirmed in the EAS account and inserted there. Do not invent or reuse a project ID from another app.

After the project is linked, run the EAS configure workflow from an authenticated developer environment. This repository integration cannot create Apple/Google signing credentials or access private EAS account state.

## Required secrets and credentials

Store these only in EAS secrets or the approved deployment secret manager. Never commit them:

- Firebase native app configuration for Android and iOS (or the approved generated config files)
- Android upload keystore and its passwords/alias
- Apple Developer signing credentials and provisioning profiles
- APNs key/team/key identifiers for iOS push
- Expo push credentials as required by the selected notification delivery architecture
- Sentry mobile DSN and project configuration
- PostHog project key and host
- Mapbox public access token (when supplied); restrict it by app/package and permitted origins where supported
- Provider credentials for SMSPro.cm, Reawap and Maviance/Smobilpay remain server-side and must not be bundled into the mobile app

## Build and acceptance sequence

1. Confirm the EAS project owner and project ID, then link the app.
2. Configure Android signing and Firebase Android app registration.
3. Build an Android development client and test login, OTP fallback, notifications, biometrics, secure storage, wallet transfer, bus booking and QR ticket scanning on a physical device.
4. Configure APNs and iOS signing; register the iOS Firebase app and test on a physical iPhone.
5. Run production builds only after the financial and booking acceptance tests pass.

## Release gate

A successful source commit or Vercel web deployment is not evidence of a successful native build. Record the EAS build IDs, device test results, Firebase project/app IDs and signing status before marking either platform ready.
