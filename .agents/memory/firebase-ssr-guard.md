---
name: Firebase SSR Guard
description: How to prevent Firebase client SDK from crashing SSR in this Next.js app
---

## Rule
Any component that calls `useFirestore()` (from `src/firebase/provider.tsx`) must NOT be SSR'd — it will throw "Firestore not available" on the server.

## The Pattern
`PermissionGate` calls `useFCM` → `useFirestore`. It was statically imported in `FirebaseClientProvider`, causing ALL pages to 500 during SSR.

**Fix applied**: In `src/firebase/client-provider.tsx`, replaced:
```typescript
import PermissionGate from '@/components/PermissionGate';
```
with:
```typescript
const PermissionGate = dynamic(() => import('@/components/PermissionGate'), { ssr: false });
```

## Also fixed
`src/lib/firebase/client.ts`: `getFirestore(app)` and `getAuth(app)` are now wrapped in try/catch IIFEs (matching the pattern already used for `firebaseStorage`). If Firebase is unavailable during SSR, they return null instead of throwing.

**Why:** Firebase client SDK (not Admin) is browser-only. Next.js SSR pre-renders even `'use client'` components, so any hook that reads Firestore context at render time crashes SSR.

**How to apply:** If adding a new component to the root layout tree that uses any Firebase client hook, either mark it `dynamic(..., { ssr: false })` or ensure all hooks guard with `typeof window !== 'undefined'`.
