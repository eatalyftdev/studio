import { io, Socket } from 'socket.io-client';

const WS_URL = process.env.EXPO_PUBLIC_WS_URL || 'https://eatalyft.cm';

let socket: Socket | null = null;

export function getSocket(userId: string, role: string): Socket {
  if (socket && socket.connected) return socket;

  socket = io(WS_URL, {
    path: '/ws',
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: 10,
  });

  socket.on('connect', () => {
    console.log('[Socket] Connected:', socket?.id);
    socket?.emit('register', { userId, role });
  });

  socket.on('disconnect', (reason) => {
    console.log('[Socket] Disconnected:', reason);
  });

  socket.on('connect_error', (err) => {
    console.warn('[Socket] Connection error:', err.message);
  });

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function emitLocationUpdate(
  userId: string,
  role: string,
  coords: { lat: number; lng: number },
  rideId?: string
) {
  if (!socket?.connected) return;
  // Emit new v2 event name; server also handles legacy 'locationUpdate'
  socket.emit('location:update', {
    userId,
    role,
    lat: coords.lat,
    lng: coords.lng,
    rideId,
  });
}

export { socket };
