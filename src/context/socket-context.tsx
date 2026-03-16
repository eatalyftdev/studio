'use client';

/**
 * @fileOverview EataLyft Horizon — WebSocket Context Provider
 *
 * Responsibilities:
 *  1. Lazily connects to the Socket.IO server once the user is authenticated.
 *  2. Resolves the user's role from Firestore and registers with the server.
 *  3. Listens for incoming `notification` events and shows them via:
 *       - In-app toast
 *       - Browser Notification API (if permission granted)
 *       - Service-worker push (background)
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

// ─────────────────────────────────────────────
// Role resolution map
// ─────────────────────────────────────────────
type AppRole =
  | 'admin'
  | 'user'
  | 'driver'
  | 'agent'
  | 'vendor'
  | 'handyman'
  | 'nanny'
  | 'agency'
  | 'dispatch';

const ROLE_COLLECTIONS: Record<string, AppRole> = {
  admins: 'admin',
  drivers: 'driver',
  agents: 'agent',
  vendors: 'vendor',
  handymen: 'handyman',
  nannies: 'nanny',
  agencies: 'agency',
  dispatch: 'dispatch',
};

async function resolveRole(
  firestore: ReturnType<typeof useFirestore>,
  uid: string
): Promise<AppRole> {
  if (!firestore) return 'user';
  for (const [collection, role] of Object.entries(ROLE_COLLECTIONS)) {
    try {
      const snap = await getDoc(doc(firestore, collection, uid));
      if (snap.exists()) return role;
    } catch {
      // continue
    }
  }
  try {
    const snap = await getDoc(doc(firestore, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      if (data?.role && ROLE_COLLECTIONS[data.role + 's']) {
        return ROLE_COLLECTIONS[data.role + 's'];
      }
    }
  } catch {
    // ignore
  }
  return 'user';
}

// ─────────────────────────────────────────────
// Context shape
// ─────────────────────────────────────────────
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

// ─────────────────────────────────────────────
// Provider
// ─────────────────────────────────────────────
export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [userRole, setUserRole] = useState<AppRole | null>(null);
  const registeredRef = useRef(false);

  // Show browser notification (when permission granted)
  const showBrowserNotification = useCallback(
    (title: string, body: string, url?: string) => {
      if (typeof window === 'undefined') return;
      if (Notification.permission === 'granted') {
        const n = new Notification(title, {
          body,
          icon: '/favicon.png',
          badge: '/favicon.png',
          tag: 'eatalyft-ws',
        });
        if (url) n.onclick = () => window.open(url, '_blank');
      }
    },
    []
  );

  // Handle incoming notification
  const handleNotification = useCallback(
    (payload: NotificationPayload & { timestamp?: number }) => {
      const title = payload.title || 'EataLyft';
      const body = payload.body || 'You have a new update.';

      // In-app toast
      toast({ title, description: body });

      // Sound
      playNotificationSound();

      // Native notification
      showBrowserNotification(title, body, payload.url);
    },
    [toast, showBrowserNotification]
  );

  // Handle admin-triggered system_update (cache clear + reload)
  const handleSystemUpdate = useCallback(
    async (data: { version: number; note?: string }) => {
      const stored = parseInt(localStorage.getItem('eatalyft_app_version') || '0', 10);
      if (data.version <= stored) return; // already on this version

      localStorage.setItem('eatalyft_app_version', String(data.version));

      // 1. Tell the service worker to wipe its caches
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage('CLEAR_CACHE');
      }

      // 2. Also clear Cache Storage directly from the page
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }

      // 3. Show a toast, then reload after a short delay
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
      // Disconnect when user logs out
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setIsConnected(false);
        setUserRole(null);
        registeredRef.current = false;
      }
      return;
    }

    const socket = getSocket();
    if (!socket) return;
    socketRef.current = socket;

    // Wire up base listeners (idempotent — socket singleton)
    socket.off('connect');
    socket.off('disconnect');
    socket.off('notification');
    socket.off('system_update');

    socket.on('connect', () => setIsConnected(true));
    socket.on('disconnect', () => {
      setIsConnected(false);
      registeredRef.current = false;
    });
    socket.on('notification', handleNotification);
    socket.on('system_update', handleSystemUpdate);

    // Connect if not already
    if (!socket.connected) {
      socket.connect();
    } else {
      setIsConnected(true);
    }

    // Register once connected (and after role resolution)
    const register = async () => {
      if (registeredRef.current) return;
      const role = await resolveRole(firestore, user.uid);
      setUserRole(role);
      socket.emit('register', { userId: user.uid, role });
      registeredRef.current = true;
    };

    if (socket.connected) {
      register();
    } else {
      socket.once('connect', register);
    }

    return () => {
      socket.off('notification', handleNotification);
      socket.off('system_update', handleSystemUpdate);
    };
  }, [user, firestore, handleNotification, handleSystemUpdate]);

  // ── Helpers ──────────────────────────────
  const sendNotification = useCallback(
    (targetId: string, message: NotificationPayload) => {
      socketRef.current?.emit('sendNotification', { targetId, message });
    },
    []
  );

  const sendRoleNotification = useCallback(
    (role: AppRole, message: NotificationPayload) => {
      socketRef.current?.emit('sendRoleNotification', { role, message });
    },
    []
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

// ─────────────────────────────────────────────
// Hook
// ─────────────────────────────────────────────
export function useSocket() {
  return useContext(SocketContext);
}
