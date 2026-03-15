/**
 * @fileOverview EataLyft Horizon — Client Socket Singleton
 * Provides a lazy-initialized Socket.IO client that connects to the WebSocket engine.
 * Import `getSocket()` wherever a socket instance is needed.
 */

import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

function getWsUrl(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  // On Replit, replace the app port with 3001
  // e.g. https://abc.spock.replit.dev → same host, port 3001 proxied via env
  const wsUrl = process.env.NEXT_PUBLIC_WS_URL;
  if (wsUrl) return wsUrl;
  // Derive from current origin by replacing port
  try {
    const url = new URL(origin);
    if (url.hostname === 'localhost' || url.hostname === '0.0.0.0') {
      url.port = '3001';
      return url.toString();
    }
    // On proxied cloud domains (Replit), use the same hostname but path-based proxy
    // We fall back to the NEXT_PUBLIC_WS_URL env var for production
    return `${origin.replace(':5000', ':3001')}`;
  } catch {
    return 'http://localhost:3001';
  }
}

export function getSocket(): Socket | null {
  if (typeof window === 'undefined') return null;

  if (!socket) {
    const url = getWsUrl();
    if (!url) return null;

    socket = io(url, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
      timeout: 10000,
      autoConnect: false,
    });

    socket.on('connect', () => {
      console.log(`[EataSync] WebSocket connected  id=${socket?.id}`);
    });

    socket.on('disconnect', (reason) => {
      console.log(`[EataSync] WebSocket disconnected  reason=${reason}`);
    });

    socket.on('connect_error', (err) => {
      console.warn(`[EataSync] Connection error: ${err.message}`);
    });
  }

  return socket;
}

export function destroySocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
