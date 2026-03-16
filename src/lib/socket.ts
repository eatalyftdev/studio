/**
 * @fileOverview EataLyft Horizon — Client Socket Singleton
 * Provides a lazy-initialized Socket.IO client that connects to the WebSocket engine.
 * Import `getSocket()` wherever a socket instance is needed.
 *
 * Production setup:
 *   Set NEXT_PUBLIC_WS_URL to your standalone WebSocket server URL.
 *   e.g. https://ws.eatalyft.cm  or  https://eatalyft-ws.up.railway.app
 *
 *   Without this variable the socket is disabled in production to prevent
 *   endless redirect loops (Vercel/Cloudflare cannot proxy arbitrary ports).
 */

import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

function getWsUrl(): string {
  if (typeof window === 'undefined') return '';

  // 1. Always prefer an explicit env var (required in production)
  const envUrl = process.env.NEXT_PUBLIC_WS_URL;
  if (envUrl) return envUrl;

  // 2. Local development only — derive from current origin
  const { hostname, port } = window.location;
  const isLocal =
    hostname === 'localhost' ||
    hostname === '0.0.0.0' ||
    hostname === '127.0.0.1';

  if (isLocal) {
    const wsPort = port === '5000' ? '3001' : port || '3001';
    return `http://${hostname}:${wsPort}`;
  }

  // 3. Replit preview domains — safe to derive (no redirect rules)
  if (
    hostname.endsWith('.replit.dev') ||
    hostname.endsWith('.repl.co') ||
    hostname.endsWith('.replit.app') ||
    hostname.endsWith('.kirk.replit.dev') ||
    hostname.endsWith('.riker.replit.dev') ||
    hostname.endsWith('.spock.replit.dev')
  ) {
    // Replit proxies port 3001 on the same hostname
    return `${window.location.protocol}//${hostname}:3001`;
  }

  // 4. Production with no env var configured — disable to avoid 308 loops
  console.warn(
    '[EataSync] NEXT_PUBLIC_WS_URL is not set. WebSocket is disabled in production. ' +
    'Set this variable in Vercel to your standalone WebSocket server URL.'
  );
  return '';
}

export function getSocket(): Socket | null {
  if (typeof window === 'undefined') return null;

  if (!socket) {
    const url = getWsUrl();
    if (!url) return null;

    socket = io(url, {
      // polling first so the connection works even if the WebSocket upgrade is
      // blocked by Cloudflare or a proxy; it upgrades to WS once connected.
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 10000,
      timeout: 20000,
      autoConnect: false,
    });

    socket.on('connect', () => {
      console.log(`[EataSync] Connected  id=${socket?.id}  transport=${socket?.io?.engine?.transport?.name}`);
    });

    socket.on('disconnect', (reason) => {
      console.log(`[EataSync] Disconnected  reason=${reason}`);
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
