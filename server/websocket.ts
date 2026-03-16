/**
 * @fileOverview EataLyft Horizon — Real-Time WebSocket Engine v1.0
 * Runs as a standalone Socket.IO server on port 3001 alongside the Next.js app.
 *
 * Roles: admin | user | driver | agent | vendor | handyman | nanny | agency | dispatch
 *
 * Events supported:
 *   register              — client registers with userId + role
 *   locationUpdate        — driver/agent broadcasts GPS position
 *   sendNotification      — send to a specific user by uid
 *   sendRoleNotification  — admin-only: broadcast to an entire role room
 *   broadcastAll          — admin-only: send to every connected client
 *   ride_request          — new ride available for drivers
 *   ride_accept           — driver accepts ride
 *   ride_start            — ride in progress
 *   ride_complete         — ride finished
 *   order_created         — new food order for vendor
 *   order_ready           — vendor marks order ready
 *   parcel_pickup         — agent picks up parcel
 *   parcel_delivered      — parcel delivered
 *   service_assigned      — handyman/nanny job assigned
 *   admin_event           — system-wide event for admin dashboard
 */

import { createServer } from 'http';
import { Server, Socket } from 'socket.io';

const PORT = parseInt(process.env.WEBSOCKET_PORT || '3001', 10);

const ALLOWED_ORIGINS = [
  'http://localhost:5000',
  'http://0.0.0.0:5000',
  /\.replit\.dev$/,
  /\.repl\.co$/,
  /\.replit\.app$/,
  /\.kirk\.replit\.dev$/,
  /\.riker\.replit\.dev$/,
  /\.spock\.replit\.dev$/,
  'https://eatalyft.cm',
  'https://www.eatalyft.cm',
  // Vercel preview & production deployments
  /\.vercel\.app$/,
  // Allow any origin specified via env var (for custom domains)
  ...(process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim())
    : []),
];

const httpServer = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', connections: io?.engine?.clientsCount ?? 0 }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const allowed = ALLOWED_ORIGINS.some((o) =>
        typeof o === 'string' ? o === origin : o.test(origin)
      );
      callback(allowed ? null : new Error('CORS denied'), allowed);
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 30000,
  pingInterval: 15000,
});

// ─────────────────────────────────────────────
// In-memory identity registries
// ─────────────────────────────────────────────
type RoleType =
  | 'admin'
  | 'user'
  | 'driver'
  | 'agent'
  | 'vendor'
  | 'handyman'
  | 'nanny'
  | 'agency'
  | 'dispatch';

interface Identity {
  socketId: string;
  role: RoleType;
  connectedAt: number;
}

const registry = new Map<string, Identity>(); // uid → Identity
const socketToUid = new Map<string, string>();  // socketId → uid

function resolveSocketId(uid: string): string | undefined {
  return registry.get(uid)?.socketId;
}

// ─────────────────────────────────────────────
// Admin validation helper (trusts role field set at register)
// ─────────────────────────────────────────────
function isAdmin(socket: Socket): boolean {
  const uid = socketToUid.get(socket.id);
  if (!uid) return false;
  return registry.get(uid)?.role === 'admin';
}

// ─────────────────────────────────────────────
// Connection handler
// ─────────────────────────────────────────────
io.on('connection', (socket: Socket) => {
  console.log(`[WS] Connected  socket=${socket.id}  ip=${socket.handshake.address}`);

  // ── REGISTER ─────────────────────────────
  socket.on(
    'register',
    ({ userId, role }: { userId: string; role: RoleType }) => {
      if (!userId || !role) return;

      // If same user reconnects with a new socket, evict old entry
      const old = registry.get(userId);
      if (old && old.socketId !== socket.id) {
        socketToUid.delete(old.socketId);
      }

      registry.set(userId, { socketId: socket.id, role, connectedAt: Date.now() });
      socketToUid.set(socket.id, userId);

      // Join role room + personal room
      socket.join(role);
      socket.join(`user:${userId}`);

      console.log(`[WS] Registered uid=${userId}  role=${role}  socket=${socket.id}`);

      // Ack back to client
      socket.emit('registered', { userId, role, socketId: socket.id });

      // Notify admins that a new user came online
      io.to('admin').emit('admin_event', {
        type: 'user_online',
        userId,
        role,
        timestamp: Date.now(),
      });
    }
  );

  // ── LOCATION UPDATE ───────────────────────
  socket.on(
    'locationUpdate',
    ({
      userId,
      role,
      lat,
      lng,
    }: {
      userId: string;
      role: string;
      lat: number;
      lng: number;
    }) => {
      const payload = { userId, role, lat, lng, timestamp: Date.now() };

      // Broadcast to admins + any user tracking this driver/agent
      io.to('admin').emit('locationBroadcast', payload);
      io.to(`tracking:${userId}`).emit('locationBroadcast', payload);
    }
  );

  // ── TRACK a specific driver/agent (user subscribes) ────────────
  socket.on('trackUser', ({ targetId }: { targetId: string }) => {
    socket.join(`tracking:${targetId}`);
  });

  socket.on('untrackUser', ({ targetId }: { targetId: string }) => {
    socket.leave(`tracking:${targetId}`);
  });

  // ── SEND TO SPECIFIC USER (by uid) ───────
  socket.on(
    'sendNotification',
    ({
      targetId,
      message,
    }: {
      targetId: string;
      message: { title: string; body: string; url?: string; data?: any };
    }) => {
      io.to(`user:${targetId}`).emit('notification', {
        ...message,
        timestamp: Date.now(),
      });
    }
  );

  // ── ADMIN: BROADCAST TO A ROLE ROOM ──────
  socket.on(
    'sendRoleNotification',
    ({
      role,
      message,
    }: {
      role: RoleType;
      message: { title: string; body: string; url?: string; data?: any };
    }) => {
      if (!isAdmin(socket)) {
        socket.emit('error', { code: 'UNAUTHORIZED', message: 'Admin only' });
        return;
      }
      io.to(role).emit('notification', {
        ...message,
        timestamp: Date.now(),
        broadcast: true,
      });
      console.log(`[WS] Admin broadcast → role=${role}  title="${message.title}"`);
    }
  );

  // ── ADMIN: BROADCAST TO EVERYONE ─────────
  socket.on(
    'broadcastAll',
    ({
      message,
    }: {
      message: { title: string; body: string; url?: string };
    }) => {
      if (!isAdmin(socket)) {
        socket.emit('error', { code: 'UNAUTHORIZED', message: 'Admin only' });
        return;
      }
      io.emit('notification', {
        ...message,
        timestamp: Date.now(),
        broadcast: true,
      });
      console.log(`[WS] Admin global broadcast  title="${message.title}"`);
    }
  );

  // ── PLATFORM EVENTS ───────────────────────
  // These are typically emitted by API routes (server→server) or client actions.

  socket.on('ride_request', (data: any) => {
    io.to('driver').emit('ride_request', { ...data, timestamp: Date.now() });
    io.to('admin').emit('admin_event', { type: 'ride_request', ...data, timestamp: Date.now() });
  });

  socket.on('ride_accept', (data: any) => {
    if (data.userId) io.to(`user:${data.userId}`).emit('ride_accept', { ...data, timestamp: Date.now() });
    io.to('admin').emit('admin_event', { type: 'ride_accept', ...data, timestamp: Date.now() });
  });

  socket.on('ride_start', (data: any) => {
    if (data.userId) io.to(`user:${data.userId}`).emit('ride_start', { ...data, timestamp: Date.now() });
    io.to('admin').emit('admin_event', { type: 'ride_start', ...data, timestamp: Date.now() });
  });

  socket.on('ride_complete', (data: any) => {
    if (data.userId) io.to(`user:${data.userId}`).emit('ride_complete', { ...data, timestamp: Date.now() });
    io.to('admin').emit('admin_event', { type: 'ride_complete', ...data, timestamp: Date.now() });
  });

  socket.on('order_created', (data: any) => {
    if (data.vendorId) io.to(`user:${data.vendorId}`).emit('order_created', { ...data, timestamp: Date.now() });
    io.to('admin').emit('admin_event', { type: 'order_created', ...data, timestamp: Date.now() });
  });

  socket.on('order_ready', (data: any) => {
    if (data.userId) io.to(`user:${data.userId}`).emit('order_ready', { ...data, timestamp: Date.now() });
    io.to('agent').emit('order_ready', { ...data, timestamp: Date.now() });
    io.to('admin').emit('admin_event', { type: 'order_ready', ...data, timestamp: Date.now() });
  });

  socket.on('parcel_pickup', (data: any) => {
    if (data.userId) io.to(`user:${data.userId}`).emit('parcel_pickup', { ...data, timestamp: Date.now() });
    io.to('admin').emit('admin_event', { type: 'parcel_pickup', ...data, timestamp: Date.now() });
  });

  socket.on('parcel_delivered', (data: any) => {
    if (data.userId) io.to(`user:${data.userId}`).emit('parcel_delivered', { ...data, timestamp: Date.now() });
    io.to('admin').emit('admin_event', { type: 'parcel_delivered', ...data, timestamp: Date.now() });
  });

  socket.on('service_assigned', (data: any) => {
    if (data.workerId) io.to(`user:${data.workerId}`).emit('service_assigned', { ...data, timestamp: Date.now() });
    if (data.userId) io.to(`user:${data.userId}`).emit('service_assigned', { ...data, timestamp: Date.now() });
    io.to('admin').emit('admin_event', { type: 'service_assigned', ...data, timestamp: Date.now() });
  });

  // ── CHAT ROOM EVENTS ──────────────────────
  // Rooms are named `chat:{chatId}` — both parties join on chat open.

  socket.on('chat:join', ({ chatId }: { chatId: string }) => {
    if (!chatId) return;
    socket.join(`chat:${chatId}`);
  });

  socket.on('chat:leave', ({ chatId }: { chatId: string }) => {
    if (!chatId) return;
    socket.leave(`chat:${chatId}`);
  });

  socket.on(
    'chat:message',
    ({
      chatId,
      senderId,
      senderName,
      text,
      recipientId,
    }: {
      chatId: string;
      senderId: string;
      senderName: string;
      text: string;
      recipientId: string;
    }) => {
      const payload = { chatId, senderId, senderName, text, timestamp: Date.now() };

      // Instant delivery to all other members in the chat room
      socket.to(`chat:${chatId}`).emit('chat:message', payload);

      // Also push a background-capable notification to the recipient's personal room
      // (this fires even when recipient is not in the chat room, e.g. background tab)
      io.to(`user:${recipientId}`).emit('notification', {
        title: senderName,
        body: text,
        url: `/chat/${chatId}`,
        data: { type: 'chat', chatId },
        timestamp: Date.now(),
      });
    }
  );

  socket.on(
    'chat:typing',
    ({ chatId, senderId, isTyping }: { chatId: string; senderId: string; isTyping: boolean }) => {
      socket.to(`chat:${chatId}`).emit('chat:typing', { senderId, isTyping });
    }
  );

  // ── DISCONNECT ────────────────────────────
  socket.on('disconnect', (reason) => {
    const uid = socketToUid.get(socket.id);
    if (uid) {
      const identity = registry.get(uid);
      if (identity?.socketId === socket.id) {
        registry.delete(uid);
        io.to('admin').emit('admin_event', {
          type: 'user_offline',
          userId: uid,
          role: identity.role,
          timestamp: Date.now(),
        });
      }
      socketToUid.delete(socket.id);
    }
    console.log(`[WS] Disconnected  socket=${socket.id}  reason=${reason}`);
  });
});

// ─────────────────────────────────────────────
// Export io instance for use by API routes
// ─────────────────────────────────────────────
export { io };

// ─────────────────────────────────────────────
// Start server
// ─────────────────────────────────────────────
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[WS] EataLyft WebSocket Engine running on port ${PORT}`);
});
