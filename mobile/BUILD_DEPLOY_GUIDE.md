# EataLyft Mobile — Build & Deploy Guide

End-to-end checklist for building and shipping all four EataLyft mobile apps to **Apple TestFlight / App Store** and **Google Play Console**, plus OTA updates via EAS Update.

---

## 0. One-time prerequisites

### Tooling on your machine

```bash
node --version   # ≥ 18
npm install -g eas-cli expo-cli
eas login        # sign in to your Expo account
```

### Apple Developer account (iOS only)

1. Enroll at [developer.apple.com](https://developer.apple.com/programs/) — **$99/year**, requires DUNS number for organisations.
2. Generate the following inside `Certificates, Identifiers & Profiles`:
   - **App IDs** (one per app):
     - `cm.eatalyft.customer`
     - `cm.eatalyft.driver`
     - `cm.eatalyft.vendor`
     - `cm.eatalyft.agent`
   - **Push notifications capability** enabled on every App ID.
3. Create the four apps in [App Store Connect](https://appstoreconnect.apple.com), each with the matching bundle ID.
4. Note your **Apple Team ID** (top-right of the developer portal) — you will paste it into each app's `eas.json`.
5. EAS will create distribution certificates and provisioning profiles automatically (`credentialsSource: "remote"`) — no manual Xcode juggling needed.

### Google Play Console (Android only)

1. Pay the **$25 one-time** developer registration fee at [play.google.com/console](https://play.google.com/console).
2. Create four app listings (one per bundle ID).
3. Generate a **Service Account JSON** for automated submissions:
   - Google Cloud Console → IAM → Service Accounts → "Create" → role `Service Account User`.
   - Download JSON, place at `mobile/<app>/play-service-account.json` (path is referenced in each `eas.json`). **Do not commit this file.**
   - In Play Console → Settings → API access → grant the service account access to the app.

### Firebase

For every app:

1. In Firebase console, register both an **Android app** (package = `cm.eatalyft.<role>`) and an **iOS app** (bundle ID = `cm.eatalyft.<role>`).
2. Download `google-services.json` (Android) and `GoogleService-Info.plist` (iOS).
3. Place in the app root: `mobile/<app>/google-services.json` and `mobile/<app>/GoogleService-Info.plist`.
4. Cloud Messaging API (V1) must be enabled in Google Cloud for FCM to dispatch notifications.

---

## 1. Per-app one-time setup

For each of the four apps:

```bash
cd mobile/customer            # repeat for driver / vendor / agent
npm install
cp .env.example .env          # then fill in Firebase + Maps keys

eas init                      # creates EAS project, prints projectId
# Open app.json and replace "YOUR_EAS_PROJECT_ID" in extra.eas.projectId

# (iOS) bind to your Apple Team:
eas credentials               # follow prompts, choose "Set up new credentials"
```

Update `eas.json` `submit.production.ios`:

```json
{
  "appleId": "you@example.com",
  "ascAppId": "1234567890",
  "appleTeamId": "ABCDE12345"
}
```

---

## 2. Local development

```bash
cd mobile/<app>
npm install
npx expo start
```

- Press `i` → iOS simulator (requires Xcode on macOS)
- Press `a` → Android emulator
- Scan QR with **Expo Go** on a real device (fastest path)

> **Note:** Expo Go cannot test push notifications, custom native modules, or background location. For those, build a development client:
> ```bash
> eas build --profile development --platform ios   # or android
> ```

---

## 3. Internal testing builds

### Android APK (sideload to a phone)

```bash
cd mobile/<app>
eas build --platform android --profile preview
```

When done, EAS prints a download URL. Install with:

```bash
adb install path/to/build.apk
```

### iOS Ad-hoc / Simulator

```bash
eas build --platform ios --profile preview      # device build (Ad-hoc / TestFlight-style)
```

For a simulator-only `.app`, set `ios.simulator: true` in the preview profile.

---

## 4. Production builds

### Android (.aab for Play Store)

```bash
cd mobile/<app>
eas build --platform android --profile production
```

Auto-increment `versionCode` is enabled (`autoIncrement: true` in `eas.json`).

### iOS (.ipa for App Store / TestFlight)

```bash
cd mobile/<app>
eas build --platform ios --profile production
```

EAS will request your Apple ID + app-specific password the first time, then cache credentials.

---

## 5. Submitting to the stores

### TestFlight (iOS internal/external testing)

```bash
cd mobile/<app>
eas submit --platform ios --latest
```

After upload:

1. Open App Store Connect → your app → **TestFlight** tab.
2. Wait ~10-30 minutes for processing (you will get an email).
3. Add **Internal Testers** (up to 100, no review needed) — they install via the TestFlight app.
4. For **External Testers** (up to 10,000), Apple does a brief beta review (~24 h).

### Play Store internal testing

```bash
cd mobile/<app>
eas submit --platform android --latest
```

After upload:

1. Play Console → app → Testing → **Internal testing** → create / pick a release.
2. Add testers by email or Google Group.
3. Share the opt-in URL.

### Production release

- **iOS:** in App Store Connect, attach the TestFlight build to a "Version" → fill in screenshots, description, keywords, age rating, privacy nutrition labels → **Submit for Review**. Apple review = 24 h to 3 days.
- **Android:** in Play Console, promote your internal-testing release through Closed → Open testing → **Production**. First production review can take up to 7 days; subsequent updates roll out same-day.

> **Each of the 4 apps needs its own store listing and review.** Plan accordingly.

---

## 6. OTA updates (EAS Update)

Once a JS-only change ships, no full rebuild needed:

```bash
cd mobile/<app>
eas update --branch production --message "Fix bus seat picker overflow"
```

Users on the matching channel get the update on next app launch.

> OTA does **not** cover: new packages with native code, new permissions, app icon, splash screen, or `app.json` plugin changes. Those require a fresh `eas build`.

---

## 7. Troubleshooting

| Symptom | Fix |
|---|---|
| `Firebase: Error (auth/api-key-not-valid)` | Double-check `.env` `EXPO_PUBLIC_FIREBASE_*` values |
| iOS build fails on push entitlement | Re-enable Push Notifications in App ID, then `eas credentials` → reset push key |
| Android build "google-services.json missing" | Place file at `mobile/<app>/google-services.json` |
| TestFlight build stuck "Processing" >2h | Open App Store Connect → check email for missing export compliance answer |
| `Invalid binary` rejection | Usually missing `NSLocationWhenInUseUsageDescription` etc. — already in `app.json` |
| OTA update not appearing | Ensure same `channel` in `eas.json` and same runtime version; force-quit the app |
| Socket.IO disconnects in background (iOS) | iOS suspends sockets; rely on FCM push when backgrounded |
| Background location not firing | Add `expo-task-manager` task and `UIBackgroundModes: ["location"]` in `ios.infoPlist` |

---

## 8. Release checklist (per app, per release)

- [ ] Bump `version` in `app.json`
- [ ] Replace placeholder `assets/icon.png`, `splash.png`, `adaptive-icon.png` with branded artwork
- [ ] Confirm `.env` values point to **production** API/WS URLs
- [ ] Run `eas build --platform all --profile production`
- [ ] Smoke-test the build via TestFlight + Play Internal
- [ ] `eas submit` to both stores
- [ ] Update store listing screenshots if UI changed
- [ ] Tag the git commit (`git tag mobile-<app>-vX.Y.Z`)
