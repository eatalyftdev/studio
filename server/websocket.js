/**
 * EataLyft Horizon — Standalone WebSocket Engine
 * Socket.IO server on port 3001.
 * Handles: real-time notifications, live location updates, role-based broadcasting.
 * Run via: node server/websocket.js  OR  npm run websocket
 */

import { createServer } from 'http';
import { Server } from 'socket.io';

const PORT = process.env.WS_PORT || 3001;
const CORS_ORIGIN = process.env.WS_CORS_ORIGIN || '*';

const httpServer = createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ status: 'EataSync WebSocket Engine', ready: true }));
});

const io = new Server(httpServer, {
  cors: {
    origin: CORS_ORIGIN,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['polling', 'websocket'],
  pingTimeout: 60000,
  pingInterval: 25000,
});

// ── Role registry: userId → socket.id ───────────────────────────────────────
const registry = {
  user: {},
  driver: {},
  vendor: {},
  agent: {},
  admin: {},
  agency_manager: {},
  hotel_manager: {},
  handyman: {},
  nanny: {},
};

function registerSocket(role, userId, socketId) {
  if (registry[role]) {
    registry[role][userId] = socketId;
  }
}

function unregisterSocket(userId, role) {
  if (role && registry[role]) {
    delete registry[role][userId];
  }
}

function findSocketId(userId) {
  for (const role of Object.keys(registry)) {
    if (registry[role][userId]) return registry[role][userId];
  }
  return null;
}

// ── Connection handler ───────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[EataSync] Connected  id=${socket.id}`);

  /**
   * Register user with their role so they receive targeted events.
   * Emit: socket.emit('register', { userId, role })
   */
  socket.on('register', ({ userId, role }) => {
    if (!userId || !role) return;
    registerSocket(role, userId, socket.id);
    socket.join(`${role}:${userId}`);
    socket.join(role);
    socket.data = { userId, role };
    console.log(`[EataSync] ${role} registered  uid=${userId}`);
  });

  /**
   * Driver / agent location updates — broadcast to all listeners.
   * Emit: socket.emit('locationUpdate', { userId, role, lat, lng })
   */
  socket.on('locationUpdate', ({ userId, role, lat, lng }) => {
    io.emit('locationBroadcast', { userId, role, lat, lng, timestamp: Date.now() });
  });

  /**
   * Send a notification to a specific user by their userId + role.
   * Emit: socket.emit('sendNotification', { targetId, targetRole, message })
   */
  socket.on('sendNotification', ({ targetId, targetRole, message }) => {
    if (!targetId) return;
    const room = targetRole ? `${targetRole}:${targetId}` : null;
    if (room) {
      io.to(room).emit('notification', message);
    } else {
      const sid = findSocketId(targetId);
      if (sid) io.to(sid).emit('notification', message);
    }
  });

  /**
   * Broadcast a mission event to all connected clients of a specific role.
   * Emit: socket.emit('roleBroadcast', { role, event, data })
   */
  socket.on('roleBroadcast', ({ role, event, data }) => {
    if (!role || !event) return;
    io.to(role).emit(event, data);
  });

  /**
   * General event relay — forward any event to a specific room.
   * Emit: socket.emit('relay', { room, event, data })
   */
  socket.on('relay', ({ room, event, data }) => {
    if (!room || !event) return;
    io.to(room).emit(event, data);
  });

  /**
   * Ride events (driver side).
   */
  socket.on('ride_update', (data) => {
    const { userId, event, payload } = data;
    if (userId) io.to(`user:${userId}`).emit('ride_update', { event, ...payload });
    io.to('driver').emit('ride_update', { event, ...payload });
  });

  /**
   * Order events (vendor → user + admin).
   */
  socket.on('order_update', (data) => {
    const { userId, event, payload } = data;
    if (userId) io.to(`user:${userId}`).emit('order_update', { event, ...payload });
    io.to('vendor').emit('order_update', { event, ...payload });
    io.to('admin').emit('order_update', { event, ...payload });
  });

  /**
   * Parcel events.
   */
  socket.on('parcel_update', (data) => {
    const { userId, event, payload } = data;
    if (userId) io.to(`user:${userId}`).emit('parcel_update', { event, ...payload });
    io.to('agent').emit('parcel_update', { event, ...payload });
  });

  socket.on('disconnect', () => {
    const { userId, role } = socket.data || {};
    if (userId && role) unregisterSocket(userId, role);
    console.log(`[EataSync] Disconnected  id=${socket.id}`);
  });
});

// ── Start server ─────────────────────────────────────────────────────────────
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[EataSync] WebSocket Engine ready on port ${PORT}`);
});
