/**
 * @fileOverview EataLyft Horizon — Client Socket Singleton
 *
 * Resilient design — prevents the infinite reconnect crash loop:
 * - Hard cap of MAX_ATTEMPTS (3) — never reconnects infinitely
 * - transports: ['polling'] only — skips the WebSocket upgrade that causes 400s
 * - upgrade: false — CRITICAL: disables HTTP→WS upgrade to stop the loop
 * - Falls back to null after max attempts; app continues with Firestore-only real-time
 * - Firestore onSnapshot is the source of truth; Socket.IO is a secondary enhancement
 *
 * Production: set NEXT_PUBLIC_WS_URL to your WebSocket server URL.
 */

import { io, Socket } from 'socket.io-client';

const MAX_ATTEMPTS = 3;

let socket: Socket | null = null;
let connectionAttempts = 0;
/**
 * Session circuit breaker. Once the engine has burned its attempt budget we stop
 * probing for the rest of the page session — otherwise every `getSocket()` call
 * from a mounted component would re-open a doomed connection. Real-time features
 * degrade to Firestore-only, which is the documented fallback.
 */
let disabledForSession = false;

function getWsUrl(): string {
    if (typeof window === 'undefined') return '';

    const envUrl = process.env.NEXT_PUBLIC_WS_URL;
    if (envUrl) return envUrl;

    const { hostname, port } = window.location;
    const isLocal =
        hostname === 'localhost' ||
        hostname === '0.0.0.0' ||
        hostname === '127.0.0.1';

    if (isLocal) {
        const wsPort = port === '5000' ? '3001' : port || '3001';
        return `http://${hostname}:${wsPort}`;
    }

    if (
        hostname.endsWith('.replit.dev') ||
        hostname.endsWith('.repl.co') ||
        hostname.endsWith('.replit.app') ||
        hostname.endsWith('.kirk.replit.dev') ||
        hostname.endsWith('.riker.replit.dev') ||
        hostname.endsWith('.spock.replit.dev')
    ) {
        return `${window.location.protocol}//${hostname}:3001`;
    }

    // Production with no env var — disable to avoid redirect/upgrade loops
    return '';
}

/** Only http(s) origins are usable; anything else is treated as unconfigured. */
function isUsableSocketUrl(url: string): boolean {
    try {
        const parsed = new URL(url);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

export function getSocket(): Socket | null {
    if (typeof window === 'undefined') return null;

    // Circuit already open — do not even construct a socket.
    if (disabledForSession) return null;

    // Hard cap — stop trying after MAX_ATTEMPTS and return null so app stays functional
    if (connectionAttempts >= MAX_ATTEMPTS) {
        disabledForSession = true;
        if (process.env.NODE_ENV === 'development') {
            console.log('[EataSync] Max reconnect attempts reached. Using Firestore-only mode.');
        }
        return null;
    }

    if (socket?.connected) return socket;

    const url = getWsUrl();
    if (!url || !isUsableSocketUrl(url)) return null;

    if (!socket) {
        socket = io(url, {
            transports: ['polling'],  // polling only — no WebSocket upgrade
            upgrade: false,           // CRITICAL: prevents 400 crash loop
            reconnection: true,
            reconnectionAttempts: MAX_ATTEMPTS,
            reconnectionDelay: 5000,
            reconnectionDelayMax: 15000,
            timeout: 10000,
            autoConnect: false,
        });

        socket.on('connect', () => {
            connectionAttempts = 0;
            if (process.env.NODE_ENV === 'development') {
                console.log(`[EataSync] Connected  id=${socket?.id}`);
            }
        });

        socket.on('disconnect', (reason) => {
            if (process.env.NODE_ENV === 'development') {
                console.log(`[EataSync] Disconnected  reason=${reason}`);
            }
        });

        socket.on('connect_error', (err) => {
            connectionAttempts++;
            if (process.env.NODE_ENV === 'development') {
                console.log(`[EataSync] Error (${connectionAttempts}/${MAX_ATTEMPTS}): ${err.message}`);
            }
            if (connectionAttempts >= MAX_ATTEMPTS) {
                // Open the circuit: no further probes this session.
                disabledForSession = true;
                socket?.disconnect();
                socket = null;
            }
        });
    }

    return socket;
}

export function destroySocket() {
    if (socket) {
        socket.disconnect();
        socket = null;
    }
    connectionAttempts = 0;
    disabledForSession = false;
}
