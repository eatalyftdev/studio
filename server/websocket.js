/**
 * EataLyft Horizon — Standalone WebSocket Engine
 * Socket.IO server on port 3001.
 * Handles: real-time notifications, live location updates, role-based broadcasting.
 * Run via: node server/websocket.js  OR  npm run websocket
 */

const { createServer } = require('http');
const { Server } = require('socket.io');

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

  socket.on('register', ({ userId, role }) => {
    if (!userId || !role) return;
    registerSocket(role, userId, socket.id);
    socket.join(`${role}:${userId}`);
    socket.join(role);
    socket.data = { userId, role };
    console.log(`[EataSync] ${role} registered  uid=${userId}`);
  });

  socket.on('locationUpdate', ({ userId, role, lat, lng }) => {
    io.emit('locationBroadcast', { userId, role, lat, lng, timestamp: Date.now() });
  });

  socket.on('sendNotification', ({ targetId, targetRole, message }) => {
    if (!targetId) return;
    if (targetRole) {
      io.to(`${targetRole}:${targetId}`).emit('notification', message);
    } else {
      const sid = findSocketId(targetId);
      if (sid) io.to(sid).emit('notification', message);
    }
  });

  socket.on('roleBroadcast', ({ role, event, data }) => {
    if (!role || !event) return;
    io.to(role).emit(event, data);
  });

  socket.on('relay', ({ room, event, data }) => {
    if (!room || !event) return;
    io.to(room).emit(event, data);
  });

  socket.on('ride_update', (data) => {
    const { userId, event, payload } = data;
    if (userId) io.to(`user:${userId}`).emit('ride_update', { event, ...payload });
    io.to('driver').emit('ride_update', { event, ...payload });
  });

  socket.on('order_update', (data) => {
    const { userId, event, payload } = data;
    if (userId) io.to(`user:${userId}`).emit('order_update', { event, ...payload });
    io.to('vendor').emit('order_update', { event, ...payload });
    io.to('admin').emit('order_update', { event, ...payload });
  });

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

// ── Auto-complete trips older than 6 h every 30 min ─────────────────────────
const AUTO_COMPLETE_INTERVAL_MS = 30 * 60 * 1000;
const WS_SECRET  = process.env.WEBSOCKET_SECRET || '';
const APP_URL    = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000';

async function runAutoComplete() {
  try {
    const res = await fetch(`${APP_URL}/api/trips/auto-complete`, {
      method: 'POST',
      headers: { 'x-internal-secret': WS_SECRET, 'Content-Type': 'application/json' },
    });
    const json = await res.json();
    console.log(`[EataSync] Auto-complete: ${json.completed ?? 0} trip(s) closed`, json.error ? `| err: ${json.error}` : '');
  } catch (err) {
    console.error('[EataSync] Auto-complete request failed:', err.message);
  }
}

setInterval(runAutoComplete, AUTO_COMPLETE_INTERVAL_MS);
// Run immediately on startup too
setTimeout(runAutoComplete, 5000);

// ── Start server ─────────────────────────────────────────────────────────────
httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`[EataSync] WebSocket Engine ready on port ${PORT}`);
});
