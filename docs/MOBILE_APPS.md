# Mobile Apps Guide

EataLyft ships 4 Expo/React Native apps sharing a common codebase structure.

---

## Apps Overview

| App | Target | Key Screens |
|-----|--------|-------------|
| **User App** | Customers | Home, Orders, Ride, Wallet, Track, Profile, Support |
| **Driver App** | Ride drivers | Home (online/offline), Incoming jobs, Active ride, Earnings, Documents, Profile |
| **Agent App** | Delivery agents | Home (nearby pickups), Deliveries, Scan QR, Earnings, Profile |
| **Vendor App** | Restaurants/stores | Dashboard, Order queue, Menu management, Settings |

---

## Setup

### Environment Variables (per app `.env`)
```env
EXPO_PUBLIC_API_URL=https://eatalyft.cm
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=
EXPO_PUBLIC_FIREBASE_PROJECT_ID=
EXPO_PUBLIC_FIREBASE_APP_ID=
```

### EAS Build Commands
```bash
# Development build
eas build --platform android --profile development

# Production build
eas build --platform all --profile production

# Submit to stores
eas submit --platform android
eas submit --platform ios
```

---

## Auth Flow

```
1. Firebase Auth login (email/password or OTP)
2. getIdToken() → POST ${API_BASE_URL}/api/auth/session
   Body: { idToken }
   → Server mints __eatalyft_session HTTP-only cookie
3. All subsequent requests include: credentials: 'include'
4. On 401 → refresh Firebase token → retry once → if still 401 → logout
5. On app foreground (AppState 'active') → silent token refresh
```

### Token Refresh Strategy
- Firebase tokens expire after 1 hour
- On each app foreground event, call `firebase.auth().currentUser.getIdToken(true)` then refresh the session cookie via `POST /api/auth/session`
- On 401, retry once with fresh token. If still 401, sign out and redirect to login

### Logout Flow
```
1. firebase.auth().signOut()
2. DELETE /api/auth/session  (clears HTTP-only cookie server-side)
3. Clear local state (role, uid from SecureStore)
4. Navigate to login screen
```

---

## Remote Config Boot Sequence

On every app launch, after auth is confirmed:

```typescript
async function bootApp() {
  // 1. Show splash screen
  // 2. Check Firebase Auth → if absent → login screen
  // 3. Mint/refresh session cookie via POST /api/auth/session
  // 4. Fetch remote config
  const { configs } = await apiRequest(
    `/api/app-config?app=${APP_TYPE}&role=${userRole}`
  );
  // 5. Store in global state (Zustand / Context)
  setConfig(configs);
  // 6. Check maintenance mode
  if (configs.maintenance_mode?.enabled) {
    showMaintenanceScreen(configs.maintenance_mode.message);
    return;
  }
  // 7. Check minimum version
  const minVersion = configs.min_app_version?.[APP_TYPE] ?? '1.0.0';
  if (semver.lt(APP_VERSION, minVersion)) {
    showForceUpdateModal();
    return;
  }
  // 8. Fetch screen config and apply to navigation
  // 9. Hide splash → show app
}
```

### Using Remote Config Values
```typescript
import { useAppConfig } from '@/hooks/useAppConfig';

function SupportScreen() {
  const { configs } = useAppConfig();
  const phone = configs.support_contact?.whatsapp ?? '+237676998732';
  return <TouchableOpacity onPress={() => Linking.openURL(`https://wa.me/${phone}`)}>...</TouchableOpacity>;
}
```

---

## Skeleton Loading

Every screen that fetches data must show a skeleton loader while loading.

### Pattern
```tsx
const [isLoading, setIsLoading] = useState(true);
const [data, setData] = useState(null);

useEffect(() => {
  fetchData().then(d => {
    setData(d);
    setIsLoading(false);
  });
}, []);

if (isLoading) return <SkeletonScreen />;
return <ActualScreen data={data} />;
```

### Skeleton Components
- `SkeletonBox` — arbitrary sized pulse block
- `SkeletonText` — multi-line text placeholder
- `SkeletonCard` — card with image + text lines
- `SkeletonList` — N stacked SkeletonCards
- `SkeletonScreen` — full-screen layout skeleton

### Screens That Must Have Skeletons
- Home / Dashboard (all apps)
- Order list, Ride list, Delivery list
- Order detail, Ride detail
- Profile screen
- Earnings screen (Driver / Agent)
- Menu / Product list (Vendor)
- Notifications screen
- Map screen (while geo loads)
- Chat / Support screen

---

## API Client Pattern

All API calls must go through the shared `apiRequest` helper:

```typescript
// lib/apiClient.ts
export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (response.status === 401) {
    // Refresh token and retry once
    await refreshSession();
    return apiRequest(path, options); // retry
  }

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message ?? `API error ${response.status}`);
  }

  return response.json();
}
```

All API errors from the server have the shape: `{ success: false, message: string, code?: string }`.

---

## CORS & Cookies (Mobile WebView)

For cookie-based auth to work in Expo WebViews and on mobile:
- Cookie must be set with `SameSite=None; Secure` in production
- Set `Access-Control-Allow-Credentials: true` in API headers
- Include `credentials: 'include'` in all fetch calls
