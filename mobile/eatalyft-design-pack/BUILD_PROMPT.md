# Build the Eatalyft app from the approved Stitch design

The design is final. Copy it. Do not redesign, "improve", restyle or invent screens.

## Sources, in order of authority
1. `reference/<screen>.png`: what the screen must look like (390 px wide, light theme).
2. `source/<screen>.html`: exact structure, classes, copy and hidden states.
3. `tailwind.config.js`: the only colours, type sizes, spacing and radii allowed.
4. `drafts/<screen>.tsx`: a mechanical first conversion. Clean it up; it is not finished code and has not run on a device.

This overrides any earlier colour or font instruction (including red and Poppins).

## Setup (mobile, Expo)
- Read the existing repo first and reuse its routing and Firebase code.
- Install NativeWind 4 (stable, Tailwind 3.4) following nativewind.dev, and use `tailwind.config.js` from this pack. No NativeWind 5 release candidate.
- Embed Red Hat Display, Radio Canada Big and Red Hat Mono (weights 400-800) with the `expo-font` config plugin, using those family names so font weights work on Android. Use a development build.
- Download every URL in `images.txt` into `assets/`; those links are temporary. List any that fail.
- Web (Next.js) uses the same `tailwind.config.js` tokens.

## Order of work
1. Components only: Screen, Header, BackButton, Button, Input, OtpBoxes, Chip, Card, ListRow, ServiceTile, BalanceCard, BottomNav, Toggle, StatusBadge. Show me them on one preview screen and stop.
2. Screens, one flow at a time: splash and onboarding; sign up, login, OTP, PIN, biometrics; dashboard and wallet; transfer, convert, receipt, activity; services and bookings; profile.

## Rules
- No inline hex values and no one-off sizes. A screen is built from the shared components.
- One BottomNav everywhere: the floating pill with Home, Wallet, Activity, Profile. (`activity.png` shows a different bar; do not copy it.)
- Dark mode on every screen, using the matching `dark-*` token. Only the dashboard design has it.
- Draw SVGs from the source with `react-native-svg`. Spinners use `ActivityIndicator`.
- Sample names, balances, rates and fees are placeholders. Show real data, or a proper empty, loading or error state.
- Keep the app name in one constant and translation files. Replace every "KoraPay".
- Adding features: use existing components and tokens. If something new is needed, propose it first.

## Proof, per screen
Run it on Android, put your screenshot beside `reference/<screen>.png`, list every difference, fix them, then wait for my approval. Never mark a screen done without the screenshot.
