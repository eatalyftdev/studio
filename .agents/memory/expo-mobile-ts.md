---
name: Expo mobile TS exclusion
description: Expo/React Native files under src/lib/mobile must be excluded from tsconfig.json.
---

## Rule
Add `"src/lib/mobile"` to the `"exclude"` array in `tsconfig.json`.

**Why:** Expo packages (`expo-location`, `expo-task-manager`, `@react-native-async-storage/async-storage`) are not installed in the Next.js workspace and have no type declarations there. Including them causes TS2307 "cannot find module" errors on every `tsc --noEmit` run.

## How to apply
Any new Expo/React Native helper file placed under `src/lib/mobile/` is automatically excluded by this rule. No per-file `@ts-nocheck` needed.
