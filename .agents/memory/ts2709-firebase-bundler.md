---
name: TS2709 Firebase types with moduleResolution bundler
description: TypeScript 5.9+ with moduleResolution bundler treats firebase wrapper package re-exports as namespaces, causing TS2709 even with import type.
---

## Rule
Never import Firebase *types* from the `firebase/*` wrapper packages (e.g. `firebase/firestore`, `firebase/auth`). Always import types from `@firebase/*` scoped packages directly (e.g. `@firebase/firestore`, `@firebase/auth`).

**Why:** TypeScript 5.9.3 + `moduleResolution: "bundler"` + `isolatedModules: true` treats re-exported symbols from the `firebase/firestore → @firebase/firestore` re-export chain as namespace objects, firing TS2709 ("Cannot use namespace 'X' as a type") even when `import type` is used. The underlying `@firebase/*` packages have the actual `export declare class` declarations that TypeScript recognises as proper types.

**How to apply:**
- Value imports (functions, `onSnapshot`, `doc`, etc.) remain from `firebase/firestore` — those are fine at runtime.
- Type-only imports (`Firestore`, `FirestoreError`, `CollectionReference`, `DocumentReference`, `DocumentData`, `Query`, `QuerySnapshot`, `DocumentSnapshot`, `SetOptions`, `Timestamp`, `Unsubscribe`, `Transaction`) must use `import type { ... } from '@firebase/firestore'`.
- Same pattern: `@firebase/app` for `FirebaseApp`, `@firebase/auth` for `User`, `@firebase/database` for `Database`.
- For `LucideIcon` from `lucide-react` (also re-exported through a chain): define locally as `type LucideIcon = typeof Car` using an already-imported value icon.
- `import type` alone does NOT fix TS2709 in this config; the package path must change.
