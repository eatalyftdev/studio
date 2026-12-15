/**
 * @fileOverview EataLyft Horizon — Client Socket Singleton (retired)
 *
 * The legacy Socket.IO engine (`server/websocket.*`, port 3001) has been
 * removed. Real-time updates now flow exclusively through Firestore
 * listeners (`onSnapshot`) and FCM push notifications. This shim preserves
 * the historical `getSocket()` / `destroySocket()` surface so existing
 * callers degrade gracefully to Firestore-only mode — every consumer
 * already null-guards the returned socket.
 */
import type { Socket } from 'socket.io-client';

export function getSocket(): Socket | null {
  return null;
}

export function destroySocket(): void {
  // No client socket exists anymore; logout only clears auth state.
}
