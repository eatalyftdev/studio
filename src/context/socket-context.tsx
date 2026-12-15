'use client';

/**
 * @fileOverview EataLyft Horizon — Socket Context (legacy WebSocket retired)
 *
 * The Socket.IO engine (`server/websocket.*`, port 3001) has been removed;
 * mission/system realtime now arrives via Firestore listeners and FCM push.
 * This provider preserves the historical `useSocket()` surface — `socket`
 * is always `null` and the emit helpers are no-ops — so existing consumers
 * (chat, background location, admin notifications) keep compiling and fall
 * back to their Firestore paths. Firestore presence tracking is retained.
 */

import React, { createContext, useCallback, useContext, type ReactNode } from 'react';
import type { Socket } from 'socket.io-client';
import { useUser } from '@/firebase';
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

  // Persist online/offline presence to Firestore for all authenticated users.
  // Independent of the retired WebSocket engine.
  useOnlineStatus();

  const noop = useCallback(() => {}, []);

  return (
    <SocketContext.Provider
      value={{
        socket: null,
        isConnected: false,
        userId: user?.uid ?? null,
        userRole: null,
        sendNotification: noop,
        sendRoleNotification: noop,
        broadcastAll: noop,
        emitEvent: noop,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
