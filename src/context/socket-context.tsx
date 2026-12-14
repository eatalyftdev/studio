'use client';

/**
 * @fileOverview EataLyft Horizon — WebSocket Context Provider
 *
 * Responsibilities:
 *  1. Lazily connects to the Socket.IO server once the user is authenticated.
 *  2. Resolves the user's role from Firestore and registers with the server.
 *  3. Listens for ALL mission + system notification events and shows them via:
 *       - In-app toast
 *       - Browser Notification API (if permission granted)
 *       - Sound alert
 *  4. Exposes helpers: sendNotification, sendRoleNotification, broadcastAll,
 *     emitEvent, isConnected.
 */

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  ReactNode,
} from 'react';
import { Socket } from 'socket.io-client';
import { doc, getDoc } from 'firebase/firestore';
import { getSocket } from '@/lib/socket';
import { useUser, useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { playNotificationSound } from '@/lib/sound';
import { useOnlineStatus } from '@/hooks/use-online-status';

type AppRole =
  | 'admin'
  | 'user'
  | 'driver'
  | 'agent'
  | 'vendor'
  | 'handyman'
  | 'nanny'
  | 'agency'
  | 'agency_manager'
  | 'hotel_manager'
  | 'sub_agent'
  | 'creator'
  | 'dispatch';

const ROLE_COLLECTIONS: Record<string, AppRole> = {
  admins:           'admin',
  drivers:          'driver',
  delivery_agents:  'agent',
  agents:           'agent',
  vendors:          'vendor',
  handymen:         'handyman',
  nannies:          'nanny',
  hotel_managers:   'hotel_manager',
  agency_managers:  'agency_manager',
  agencies:         'agency',
  sub_agents:       'sub_agent',
  creators:         'creator',
  dispatch:         'dispatch',
};

async function resolveRole(
  firestore: ReturnType<typeof useFirestore>,
  uid: string
): Promise<AppRole> {
  if (!firestore) return 'user';
  for (const [col, role] of Object.entries(ROLE_COLLECTIONS)) {
    try {
      const snap = await getDoc(doc(firestore, col, uid));
      if (snap.exists()) return role;
    } catch { /* continue */ }
  }
  try {
    const snap = await getDoc(doc(firestore, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      if (data?.role && ROLE_COLLECTIONS[data.role + 's']) {
        return ROLE_COLLECTIONS[data.role + 's'];
      }
    }
  } catch { /* ignore */ }
  return 'user';
}

// ── Mission event → human-readable notification + deep-link ─────────────────
interface MissionMeta { title: string; body: string; url: string; }

function missionMeta(event: string, data: any): MissionMeta {
  switch (event) {
    // ── Rides ─────────────────────────────────────────────────────────────
    case 'ride_request':
      return { title: '🚗 New Ride Request', body: `Pickup: ${data?.pickupAddress || 'Nearby'}`, url: '/driver/dashboard' };
    case 'ride_accept':
      return { title: '✅ Driver Accepted', body: `${data?.driverName || 'Your driver'} is on the way`, url: data?.rideId ? `/ride/${data.rideId}` : '/user/dashboard' };
    case 'ride_start':
      return { title: '🚦 Ride Started', body: 'Your ride is now in progress', url: data?.rideId ? `/ride/${data.rideId}` : '/user/dashboard' };
    case 'ride_complete':
      return { title: '🏁 Ride Completed', body: `Fare: ${data?.fare ? `XAF ${data.fare}` : 'Check your wallet'}`, url: data?.rideId ? `/ride/${data.rideId}` : '/user/dashboard' };
    case 'ride_cancelled':
      return { title: '❌ Ride Cancelled', body: data?.reason || 'The ride has been cancelled', url: '/user/dashboard' };

    // ── Food & Orders ─────────────────────────────────────────────────────
    case 'order_created':
      return { title: '🍔 New Food Order', body: `Order #${data?.orderId?.slice(-5) || '—'} just came in`, url: '/vendor/orders' };
    case 'order_ready':
      return { title: '✅ Order Ready', body: `Your order from ${data?.vendorName || 'restaurant'} is ready`, url: data?.orderId ? `/orders/${data.orderId}` : '/user/dashboard' };
    case 'order_picked_up':
      return { title: '🛵 Order Picked Up', body: 'Agent is heading to you', url: data?.orderId ? `/orders/${data.orderId}` : '/user/dashboard' };
    case 'order_delivered':
      return { title: '📦 Order Delivered', body: 'Your food has arrived. Enjoy!', url: '/user/dashboard' };

    // ── Parcels ───────────────────────────────────────────────────────────
    case 'parcel_pickup':
      return { title: '📦 Parcel Picked Up', body: `Parcel #${data?.parcelId?.slice(-5) || '—'} collected`, url: data?.parcelId ? `/track/${data.parcelId}` : '/user/dashboard' };
    case 'parcel_delivered':
      return { title: '✅ Parcel Delivered', body: 'Your package has been delivered', url: data?.parcelId ? `/track/${data.parcelId}` : '/user/dashboard' };
    case 'new_delivery_request':
      return { title: '📬 New Delivery Request', body: `Pickup at ${data?.pickupLocation || 'nearby'}`, url: '/agent/dashboard' };

    // ── Handyman ──────────────────────────────────────────────────────────
    case 'service_assigned':
      return { title: '🔧 New Job Assigned', body: `${data?.serviceType || 'Service'} request near you`, url: data?.jobId ? `/handyman/mission/${data.jobId}` : '/handyman/dashboard' };
    case 'handyman_job_update':
      return { title: '🔧 Job Update', body: data?.message || 'Your job status changed', url: data?.jobId ? `/handyman/mission/${data.jobId}` : '/handyman/dashboard' };

    // ── Nanny ─────────────────────────────────────────────────────────────
    case 'new_nanny_job':
      return { title: '👶 New Childcare Request', body: `${data?.clientName || 'A client'} needs you`, url: '/nanny/dashboard' };
    case 'nanny_job_update':
      return { title: '👶 Job Update', body: data?.message || 'Your assignment status changed', url: data?.missionId ? `/nanny/mission/${data.missionId}` : '/nanny/dashboard' };

    // ── Admin ─────────────────────────────────────────────────────────────
    case 'admin_event': {
      const roleLabel = data?.role === 'driver' ? 'Pilot' : data?.role === 'agent' ? 'Agent' : (data?.role || 'Partner');
      let eventTitle = 'System Event';
      if (data?.type === 'partner_online')  eventTitle = `${roleLabel} Online`;
      if (data?.type === 'partner_offline') eventTitle = `${roleLabel} Offline`;
      return {
        title: `⚡ ${eventTitle}`,
        body: data?.message || `${data?.userId?.slice(0, 8) || '—'} • ${roleLabel}`,
        url: data?.role === 'driver' ? '/admin/management/drivers' : '/admin/management/delivery-agents',
      };
    }

    default:
      return { title: 'EataLyft', body: 'You have a new update', url: '/user/dashboard' };
  }
}

// ── Mission events that should show a push notification ──────────────────────
const MISSION_EVENTS: Record<AppRole, string[]> = {
  driver:   ['ride_request', 'ride_accept', 'ride_start', 'ride_complete', 'ride_cancelled'],
  agent:    ['new_delivery_request', 'parcel_pickup', 'parcel_delivered', 'order_ready'],
  vendor:   ['order_created', 'order_ready'],
  handyman: ['service_assigned', 'handyman_job_update'],
  nanny:    ['new_nanny_job', 'nanny_job_update'],
  user:     ['ride_accept', 'ride_start', 'ride_complete', 'order_ready', 'order_picked_up', 'order_delivered', 'parcel_pickup', 'parcel_delivered'],
  admin:    ['admin_event'],
  agency:         ['service_assigned'],
  dispatch:       ['ride_request', 'new_delivery_request', 'admin_event'],
  creator:        [],
  hotel_manager:  ['hotel_booking_new', 'hotel_booking_update'],
  agency_manager: ['service_assigned', 'admin_event'],
  sub_agent:      ['service_assigned'],
};

const ALL_MISSION_EVENTS = [...new Set(Object.values(MISSION_EVENTS).flat())];

interface NotificationPayload {
  title: string;
  body: string;
  url?: string;
  data?: any;
}

interface SocketContextValue {
  socket: Socket | null;
  isConnected: boolean;
  userId: string | null;
  userRole: AppRole | null;
  sendNotification: (targetId: string, message: NotificationPayload) => void;
  sendRoleNotification: (role: AppRole, message: NotificationPayload) => void;
  broadcastAll: (message: NotificationPayload) => void;
  emitEvent: (event: string, data: any) => void;
}

const SocketContext = createContext<SocketContextValue>({
  socket: null,
  isConnected: false,
  userId: null,
  userRole: null,
  sendNotification: () => {},
  sendRoleNotification: () => {},
  broadcastAll: () => {},
  emitEvent: () => {},
});

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  let firestore: ReturnType<typeof useFirestore> | null = null;
  try { firestore = useFirestore(); } catch { firestore = null; }
  const { toast } = useToast();

  // Persist online/offline presence to Firestore for all authenticated users
  useOnlineStatus();

  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [userRole, setUserRole] = useState<AppRole | null>(null);
  const userRoleRef = useRef<AppRole | null>(null);
  const registeredRef = useRef(false);

  const showBrowserNotification = useCallback((title: string, body: string, url?: string) => {
    if (typeof window === 'undefined') return;
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;
    try {
      const n = new Notification(title, {
        body,
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-192x192.png',
        tag: `eatalyft-${Date.now()}`,
      });
      if (url) n.onclick = () => { window.focus(); window.location.href = url; };
    } catch (err) {
      // Some browsers (iOS Safari) throw when constructing Notification outside a SW.
      console.warn('[EataSync] Browser notification failed:', err);
    }
  }, []);

  // Auto-request browser Notification permission once the user is authenticated.
  // This is critical for operator paths (/admin, /driver, /agent, /vendor) that
  // are excluded from <PermissionGate>. Without this, those users never get an
  // OS-level prompt and silently miss every real-time push.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return;
    if (!user) return;
    if (Notification.permission !== 'default') return;
    // Defer slightly so it doesn't fight with route navigation
    const t = setTimeout(() => {
      try { Notification.requestPermission().catch(() => {}); } catch { /* ignore */ }
    }, 1500);
    return () => clearTimeout(t);
  }, [user]);

  const handleNotification = useCallback(
    (payload: NotificationPayload & { timestamp?: number }) => {
      const title = payload.title || 'EataLyft';
      const body = payload.body || 'You have a new update.';
      toast({ title, description: body });
      playNotificationSound();
      showBrowserNotification(title, body, payload.url);
    },
    [toast, showBrowserNotification]
  );

  // ── Mission event handler — fires for all role-specific events ────────────
  const handleMissionEvent = useCallback(
    (event: string, data: any) => {
      const role = userRoleRef.current;
      const relevantEvents = role ? MISSION_EVENTS[role] : [];
      if (!relevantEvents.includes(event)) return;

      const { title, body, url } = missionMeta(event, data);
      toast({ title, description: body });
      playNotificationSound();
      showBrowserNotification(title, body, url);
    },
    [toast, showBrowserNotification]
  );

  const handleSystemUpdate = useCallback(
    async (data: { version: number; note?: string }) => {
      const stored = parseInt(localStorage.getItem('eatalyft_app_version') || '0', 10);
      if (data.version <= stored) return;
      localStorage.setItem('eatalyft_app_version', String(data.version));
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage('CLEAR_CACHE');
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      toast({
        title: '⚡ System Updated',
        description: `v${data.version} is live. Refreshing…${data.note ? ' ' + data.note : ''}`,
      });
      setTimeout(() => window.location.reload(), 2500);
    },
    [toast]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setIsConnected(false);
        setUserRole(null);
        userRoleRef.current = null;
        registeredRef.current = false;
      }
      return;
    }

    const socket = getSocket();
    if (!socket) return;
    socketRef.current = socket;

    // Base listeners (idempotent)
    socket.off('connect');
    socket.off('disconnect');
    socket.off('notification');
    socket.off('system_update');
    ALL_MISSION_EVENTS.forEach(ev => socket.off(ev));

    const register = async () => {
      if (registeredRef.current) return;
      if (!firestore) return;

      const role = await resolveRole(firestore, user.uid);
      setUserRole(role);
      userRoleRef.current = role;
      socket.emit('register', { userId: user.uid, role });
      registeredRef.current = true;
    };

    // 'connect' fires on every (re)connection — handles initial connect AND
    // every automatic reconnect after a drop. Using socket.on (not once) so
    // re-registration happens each time the socket comes back online.
    socket.on('connect', async () => {
      setIsConnected(true);
      await register();
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
      registeredRef.current = false; // allow re-registration on next connect
    });

    socket.on('notification', handleNotification);
    socket.on('system_update', handleSystemUpdate);

    // Mission events — each event calls handleMissionEvent with the event name
    ALL_MISSION_EVENTS.forEach(ev => {
      socket.on(ev, (data: any) => handleMissionEvent(ev, data));
    });

    if (!socket.connected) {
      socket.connect();
    } else {
      // Already connected (e.g. hot-reload) — trigger immediately
      setIsConnected(true);
      register();
    }

    return () => {
      socket.off('notification', handleNotification);
      socket.off('system_update', handleSystemUpdate);
      ALL_MISSION_EVENTS.forEach(ev => socket.off(ev));
    };
  }, [user, firestore, handleNotification, handleMissionEvent, handleSystemUpdate]);

  const sendNotification = useCallback(
    (targetId: string, message: NotificationPayload) => {
      socketRef.current?.emit('sendNotification', { targetId, message });
    }, []
  );

  const sendRoleNotification = useCallback(
    (role: AppRole, message: NotificationPayload) => {
      socketRef.current?.emit('sendRoleNotification', { role, message });
    }, []
  );

  const broadcastAll = useCallback((message: NotificationPayload) => {
    socketRef.current?.emit('broadcastAll', { message });
  }, []);

  const emitEvent = useCallback((event: string, data: any) => {
    socketRef.current?.emit(event, data);
  }, []);

  return (
    <SocketContext.Provider
      value={{
        socket: socketRef.current,
        isConnected,
        userId: user?.uid ?? null,
        userRole,
        sendNotification,
        sendRoleNotification,
        broadcastAll,
        emitEvent,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
