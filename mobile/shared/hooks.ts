import { useEffect, useRef, useState, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, onSnapshot, collection, query, where, orderBy, limit } from 'firebase/firestore';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import { auth, db } from './firebase';
import { getSocket, emitLocationUpdate, disconnectSocket } from './socket';
import { useAuthStore, useNotificationStore } from './store';
import { api } from './api';
import { triggerMobileAlertFeedback } from './alert-feedback';

// ── Auth listener ─────────────────────────────────────────────────────────────
// Firebase uses AsyncStorage persistence, so the user is restored automatically
// after app restarts. We keep isLoading=true until onAuthStateChanged fires for
// the first time so we never flash the auth screen on a returning user.
// profileCollections: ordered list of Firestore collections to try for the
// user's profile. Each app passes its own list so data is never read from the
// wrong table. First collection that contains a doc for the UID "wins".
export function useAuthListener(profileCollections: string[] = ['users']) {
  const { setUser, setLoading } = useAuthStore();
  const collectionsKey = profileCollections.join('|');

  useEffect(() => {
    let disposed = false;
    let authGeneration = 0;
    let profileUnsub: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser: User | null) => {
      authGeneration += 1;
      const generation = authGeneration;
      profileUnsub?.();
      profileUnsub = null;
      setLoading(true);

      if (!firebaseUser) {
        setUser(null);
        return;
      }

      let targetCollection = profileCollections[0] || 'users';
      try {
        for (const collectionName of profileCollections) {
          const snap = await getDoc(doc(db, collectionName, firebaseUser.uid));
          if (disposed || generation !== authGeneration) return;
          if (snap.exists()) {
            targetCollection = collectionName;
            break;
          }
        }

        const profileRef = doc(db, targetCollection, firebaseUser.uid);
        profileUnsub = onSnapshot(
          profileRef,
          (snap) => {
            if (disposed || generation !== authGeneration) return;
            const userDoc = snap.data() || {};
            setUser({
              uid: firebaseUser.uid,
              email: firebaseUser.email || '',
              displayName: firebaseUser.displayName || userDoc.displayName || '',
              phoneNumber: userDoc.phoneNumber,
              photoURL: firebaseUser.photoURL || userDoc.photoURL,
              role: userDoc.role || 'customer',
              fcmTokens: userDoc.fcmTokens,
              walletBalance: userDoc.walletBalance,
            });
          },
          (error) => {
            console.warn('[auth] profile subscription failed:', error.message);
            if (!disposed && generation === authGeneration) {
              setUser({
                uid: firebaseUser.uid,
                email: firebaseUser.email || '',
                displayName: firebaseUser.displayName || '',
                role: 'customer',
              });
            }
          },
        );
      } catch (error) {
        if (!disposed && generation === authGeneration) {
          console.warn('[auth] profile lookup failed:', error);
          setUser({
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: firebaseUser.displayName || '',
            role: 'customer',
          });
        }
      }
    });

    return () => {
      disposed = true;
      authGeneration += 1;
      profileUnsub?.();
      unsubAuth();
    };
  }, [collectionsKey, setLoading, setUser]);
}

// ── Realtime doc listener ─────────────────────────────────────────────────────
export function useRealtimeDoc<T>(collectionName: string, docId: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!docId) { setLoading(false); return; }
    const ref = doc(db, collectionName, docId);
    const unsub = onSnapshot(ref, (snap) => {
      setData(snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null);
      setLoading(false);
    });
    return () => unsub();
  }, [collectionName, docId]);

  return { data, loading };
}

// ── Realtime collection listener ──────────────────────────────────────────────
export function useRealtimeCollection<T>(
  collectionName: string,
  filters: { field: string; op: any; value: any }[] = [],
  orderField?: string,
  limitCount = 50
) {
  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let q = query(collection(db, collectionName));
    filters.forEach(({ field, op, value }) => {
      q = query(q, where(field, op, value));
    });
    if (orderField) q = query(q, orderBy(orderField, 'desc'));
    q = query(q, limit(limitCount));

    const unsub = onSnapshot(q, (snap) => {
      setData(snap.docs.map((d) => ({ id: d.id, ...d.data() } as T)));
      setLoading(false);
    });
    return () => unsub();
  }, [collectionName, JSON.stringify(filters), orderField, limitCount]);

  return { data, loading };
}

// ── Socket hook ───────────────────────────────────────────────────────────────
export function useSocket(userId: string | null, role: string) {
  const socketRef = useRef<any>(null);

  useEffect(() => {
    if (!userId) return;
    socketRef.current = getSocket(userId, role);
    return () => { disconnectSocket(); };
  }, [userId, role]);

  const emit = useCallback((event: string, data: any) => {
    socketRef.current?.emit(event, data);
  }, []);

  const on = useCallback((event: string, cb: (data: any) => void) => {
    socketRef.current?.on(event, cb);
    return () => socketRef.current?.off(event, cb);
  }, []);

  return { emit, on, socket: socketRef.current };
}

// ── Location hook ─────────────────────────────────────────────────────────────
export function useLocation() {
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [permission, setPermission] = useState(false);

  const requestPermission = useCallback(async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    setPermission(status === 'granted');
    return status === 'granted';
  }, []);

  const getCurrentLocation = useCallback(async () => {
    try {
      const granted = await requestPermission();
      if (!granted) { setError('Location permission denied'); return null; }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const coords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
      setLocation(coords);
      return coords;
    } catch (e: any) {
      setError(e.message);
      return null;
    }
  }, []);

  return { location, error, permission, requestPermission, getCurrentLocation };
}

// ── Location tracking hook (for drivers/agents) ───────────────────────────────
export function useLocationTracking(userId: string | null, role: string, rideId?: string) {
  const watchRef = useRef<any>(null);

  const startTracking = useCallback(async () => {
    if (!userId) return;
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return;

    watchRef.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 10 },
      (loc) => {
        const coords = { lat: loc.coords.latitude, lng: loc.coords.longitude };
        emitLocationUpdate(userId, role, coords, rideId);
      }
    );
  }, [userId, role, rideId]);

  const stopTracking = useCallback(() => {
    watchRef.current?.remove();
    watchRef.current = null;
  }, []);

  useEffect(() => () => { stopTracking(); }, []);

  return { startTracking, stopTracking };
}

// ── Notifications hook ────────────────────────────────────────────────────────
export function useNotifications() {
  const { addNotification } = useNotificationStore();

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });

    const sub = Notifications.addNotificationReceivedListener((notification) => {
      const { title, body, data } = notification.request.content;
      void triggerMobileAlertFeedback((data?.type as 'success' | 'error' | 'default') || 'default');
      addNotification({
        id: notification.request.identifier,
        userId: '',
        title: title || 'Notification',
        body: body || '',
        type: (data?.type as string) || 'system',
        read: false,
        data: data as any,
        createdAt: new Date().toISOString(),
      });
    });

    return () => sub.remove();
  }, []);
}

// ── FCM token registration ────────────────────────────────────────────────────
export async function registerFcmToken(userId: string): Promise<void> {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') return;
    const tokenData = await Notifications.getExpoPushTokenAsync();
    await api.post('/api/auth/fcm-token', { userId, token: tokenData.data, platform: 'mobile' });
  } catch (e) {
    console.warn('[FCM] Token registration failed:', e);
  }
}
