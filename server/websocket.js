/**
 * @fileOverview EataLyft Horizon — Real-Time WebSocket Engine v3.0
 * Full-stack proximity-aware dispatch + notification system.
 *
 * Roles: admin | user | driver | agent | vendor | handyman | nanny | agency | dispatch
 *
 * Client → Server events:
 *   register              — authenticate and join role + user rooms
 *   location:update       — driver/agent/handyman/nanny GPS broadcast
 *   locationUpdate        — legacy alias for location:update
 *   agent_online          — mark partner as online
 *   agent_offline         — mark partner as offline
 *   job:accepted          — partner accepts a job (relays to user + admin)
 *   job:rejected          — partner rejects a job
 *   job:assigned          — dispatch assigns a job to a partner (admin/dispatch only)
 *   delivery_accepted     — agent accepts a delivery
 *   delivery_declined     — agent declines a delivery
 *   dispatch:nearby       — query nearby online partners (socket response)
 *   trackUser / untrackUser — live GPS subscription
 *   trip:join / trip:leave  — bus trip update room
 *   order:track / order:untrack — food order status room
 *   chat:join / chat:leave    — real-time chat room
 *   chat:message          — chat relay
 *   sendNotification      — direct user notification
 *   sendRoleNotification  — admin-only role broadcast
 *   broadcastAll          — admin-only global broadcast
 *
 * Internal HTTP endpoints (x-ws-secret header required):
 *   POST /internal/emit           — emit any event (room | userId | proximity | global)
 *   GET  /internal/nearby-drivers — online partners near a coordinate
 *   GET  /internal/stats          — live registry statistics
 *   GET  /health                  — public health check
 *
 * Run: node server/websocket.js  OR  npm run websocket
 */

'use strict';

const { createServer } = require('http');
const { Server }       = require('socket.io');

const PORT                    = parseInt(process.env.WS_PORT || '3001', 10);
const DEFAULT_DRIVER_RADIUS   = 20;   // km
const DEFAULT_DISPATCH_RADIUS = 30;   // km
const LOCATION_THROTTLE_MS    = 1000; // max 1 location update/user/sec

/** All roles that are service partners (non-user, non-admin) */
const SERVICE_PARTNER_ROLES = ['driver', 'agent', 'vendor', 'handyman', 'nanny', 'agency'];

// ── Allowed origins ─────────────────────────────────────────────────────────
const ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5000',
  'http://0.0.0.0:5000',
  'https://eatalyft.cm',
  'https://www.eatalyft.cm',
  /\.vercel\.app$/,
  /\.replit\.dev$/,
  /\.repl\.co$/,
  /\.replit\.app$/,
  /\.kirk\.replit\.dev$/,
  /\.riker\.replit\.dev$/,
  ...(process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
    : []),
];

// ── Haversine distance (km) ─────────────────────────────────────────────────
function haversineKm(lat1, lng1, lat2, lng2) {
  const R    = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a    =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isValidCoord(lat, lng) {
  return (
    typeof lat === 'number' && typeof lng === 'number' &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 &&
    isFinite(lat) && isFinite(lng)
  );
}

// ── In-memory registries ────────────────────────────────────────────────────
/** userId → { socketId, role, connectedAt } */
const registry = new Map();
/** socketId → userId */
const socketToUid = new Map();
/** userId → { role, lat, lng, isOnline, lastSeen } */
const locationRegistry = new Map();
/** userId → last location update timestamp (rate limiting) */
const locationThrottle = new Map();

// ── Role count helper ───────────────────────────────────────────────────────
function roleCounts() {
  const counts = {};
  for (const loc of locationRegistry.values()) {
    if (!loc.isOnline) continue;
    counts[loc.role] = (counts[loc.role] || 0) + 1;
  }
  return counts;
}

// ── HTTP server ─────────────────────────────────────────────────────────────
const httpServer = createServer((req, res) => {
  const secret = process.env.WEBSOCKET_SECRET;

  // ── Public health check ───────────────────────────────────────────────────
  if ((req.url === '/' || req.url === '/health') && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      service:     'EataLyft WebSocket Engine',
      version:     '3.0',
      status:      'running',
      connections: io?.engine?.clientsCount ?? 0,
      uptime:      process.uptime(),
      online:      roleCounts(),
    }));
    return;
  }

  // ── Secret guard for all /internal/* ─────────────────────────────────────
  if (req.url && req.url.startsWith('/internal/')) {
    if (!secret || req.headers['x-ws-secret'] !== secret) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized' }));
      return;
    }
  }

  // ── POST /internal/emit ───────────────────────────────────────────────────
  // Body: { event, data, room?, userId?, targetLat?, targetLng?, radiusKm?, roles? }
  //   userId   → shortcut targeting room "user:{userId}"
  //   room     → named Socket.IO room (e.g. "driver", "trip_abc", "user:xyz")
  //   proximity→ targetLat + targetLng + radiusKm + roles[]
  //   (none)   → global broadcast to all connected clients
  if (req.url === '/internal/emit' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const { event, data, room, userId, targetLat, targetLng, radiusKm, roles } = JSON.parse(body);
        if (!event) throw new Error('Missing event');

        // Geo-proximity broadcast
        if (typeof targetLat === 'number' && typeof targetLng === 'number' && typeof radiusKm === 'number') {
          const targetRoles = Array.isArray(roles) ? roles : ['driver', 'agent'];
          let notified = 0;
          for (const [uid, loc] of locationRegistry.entries()) {
            if (!loc.isOnline || !targetRoles.includes(loc.role)) continue;
            if (!isValidCoord(loc.lat, loc.lng)) continue;
            const dist = haversineKm(targetLat, targetLng, loc.lat, loc.lng);
            if (dist <= radiusKm) {
              io.to(`user:${uid}`).emit(event, { ...data, _distanceKm: Math.round(dist * 10) / 10 });
              notified++;
            }
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, event, mode: 'proximity', radiusKm, notified }));
          return;
        }

        // Single user targeting
        if (userId && typeof userId === 'string') {
          io.to(`user:${userId}`).emit(event, data);
          bridgeModuleUpdate(event, data, `user:${userId}`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, event, mode: 'user', userId }));
          return;
        }

        // Room-based broadcast
        if (room && typeof room === 'string') {
          io.to(room).emit(event, data);
          bridgeModuleUpdate(event, data, room);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, event, room, clients: io.engine.clientsCount }));
          return;
        }

        // Global broadcast
        io.emit(event, data);
        bridgeModuleUpdate(event, data, null);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, event, mode: 'global', clients: io.engine.clientsCount }));

      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // ── GET /internal/nearby-drivers ─────────────────────────────────────────
  // ?lat=&lng=&radius=30&roles=driver,agent
  if (req.url && req.url.startsWith('/internal/nearby-drivers') && req.method === 'GET') {
    const url    = new URL(req.url, `http://localhost:${PORT}`);
    const lat    = parseFloat(url.searchParams.get('lat') || '');
    const lng    = parseFloat(url.searchParams.get('lng') || '');
    const radius = parseFloat(url.searchParams.get('radius') || String(DEFAULT_DISPATCH_RADIUS));
    const targetRoles = (url.searchParams.get('roles') || 'driver,agent').split(',').map(r => r.trim());

    if (!isValidCoord(lat, lng)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid coordinates' }));
      return;
    }

    const nearby = [];
    for (const [uid, loc] of locationRegistry.entries()) {
      if (!loc.isOnline || !targetRoles.includes(loc.role)) continue;
      if (!isValidCoord(loc.lat, loc.lng)) continue;
      const dist = haversineKm(lat, lng, loc.lat, loc.lng);
      if (dist <= radius) {
        nearby.push({
          userId:     uid,
          role:       loc.role,
          lat:        loc.lat,
          lng:        loc.lng,
          distanceKm: Math.round(dist * 100) / 100,
          lastSeen:   loc.lastSeen,
        });
      }
    }
    nearby.sort((a, b) => a.distanceKm - b.distanceKm);

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, count: nearby.length, nearby }));
    return;
  }

  // ── GET /internal/stats ───────────────────────────────────────────────────
  if (req.url === '/internal/stats' && req.method === 'GET') {
    const regList = [];
    for (const [uid, identity] of registry.entries()) {
      const loc = locationRegistry.get(uid);
      regList.push({
        userId:      uid,
        role:        identity.role,
        connectedAt: identity.connectedAt,
        isOnline:    loc?.isOnline ?? true,
        lat:         loc?.lat,
        lng:         loc?.lng,
        lastSeen:    loc?.lastSeen,
      });
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok:          true,
      connections: io?.engine?.clientsCount ?? 0,
      registered:  registry.size,
      online:      roleCounts(),
      registry:    regList,
      uptime:      process.uptime(),
    }));
    return;
  }

  res.writeHead(404);
  res.end();
});

// ── module:update → system_update bridge ────────────────────────────────────
// Client-side socket-context listens for "system_update" but admin API emits
// "module:update" — bridge both so clients get the reload signal correctly.
function bridgeModuleUpdate(event, data, room) {
  if (event !== 'module:update') return;
  const bridgePayload = { ...data, _source: 'module' };
  if (room) {
    io.to(room).emit('system_update', bridgePayload);
  } else {
    io.emit('system_update', bridgePayload);
  }
}

// ── Socket.IO Server ────────────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const allowed = ALLOWED_ORIGINS.some(o =>
        typeof o === 'string' ? o === origin : o.test(origin)
      );
      callback(allowed ? null : new Error('CORS denied'), allowed);
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['polling', 'websocket'],
  pingTimeout:  30_000,
  pingInterval: 15_000,
});

// ── Connection handler ───────────────────────────────────────────────────────
io.on('connection', socket => {
  console.log(`[WS] Connected socket=${socket.id}`);

  // ── REGISTER ────────────────────────────────────────────────────────────────
  socket.on('register', ({ userId, role }) => {
    if (!userId || !role) return;

    // Evict stale mapping for this userId
    const old = registry.get(userId);
    if (old && old.socketId !== socket.id) socketToUid.delete(old.socketId);

    registry.set(userId, { socketId: socket.id, role, connectedAt: Date.now() });
    socketToUid.set(socket.id, userId);

    socket.join(role);
    socket.join(`user:${userId}`);

    // Restore isOnline flag if we have a location record
    const existingLoc = locationRegistry.get(userId);
    if (existingLoc) { existingLoc.isOnline = true; locationRegistry.set(userId, existingLoc); }

    console.log(`[WS] Registered uid=${userId} role=${role}`);
    socket.emit('registered', { userId, role, socketId: socket.id });

    // Notify admin + dispatch when any service partner connects
    if (SERVICE_PARTNER_ROLES.includes(role)) {
      const evt = { type: 'partner_online', userId, role, silent: true, requiresActiveOrder: true, timestamp: Date.now() };
      io.to('admin').emit('admin_event', evt);
      io.to('dispatch').emit('dispatch_event', evt);
    }
  });

  // ── LOCATION UPDATE ─────────────────────────────────────────────────────────
  function handleLocationUpdate({ userId, role, lat, lng }) {
    if (!userId) return;
    if (!isValidCoord(lat, lng)) {
      console.warn(`[WS] Invalid coords uid=${userId} lat=${lat} lng=${lng}`);
      return;
    }

    // Rate limit: 1 update per second per user
    const now  = Date.now();
    const last = locationThrottle.get(userId) ?? 0;
    if (now - last < LOCATION_THROTTLE_MS) return;
    locationThrottle.set(userId, now);

    locationRegistry.set(userId, { role, lat, lng, isOnline: true, lastSeen: now });

    const payload = { userId, role, lat, lng, timestamp: now };
    io.to('admin').emit('location:broadcast', payload);
    io.to('dispatch').emit('location:broadcast', payload);
    io.to(`tracking:${userId}`).emit('location:broadcast', payload);
  }

  socket.on('location:update', handleLocationUpdate);
  socket.on('locationUpdate', ({ userId, role, lat, lng, coords }) => {
    handleLocationUpdate({ userId, role, lat: lat ?? coords?.lat, lng: lng ?? coords?.lng });
  });

  // ── PARTNER AVAILABILITY ─────────────────────────────────────────────────────
  socket.on('agent_online', ({ agentId }) => {
    const loc = locationRegistry.get(agentId) ?? { role: 'agent', lat: 0, lng: 0, isOnline: true, lastSeen: Date.now() };
    loc.isOnline = true;
    locationRegistry.set(agentId, loc);
  });

  socket.on('agent_offline', ({ agentId }) => {
    const loc = locationRegistry.get(agentId);
    if (loc) { loc.isOnline = false; locationRegistry.set(agentId, loc); }
  });

  // ── JOB LIFECYCLE ────────────────────────────────────────────────────────────
  socket.on('job:accepted', ({ jobId, type, userId, agentId, driverId }) => {
    const partnerId = agentId || driverId;
    console.log(`[WS] job:accepted jobId=${jobId} by ${partnerId}`);
    const adminEvt = { type: 'job_accepted', jobId, jobType: type, partnerId, timestamp: Date.now() };
    io.to('admin').emit('admin_event', adminEvt);
    io.to('dispatch').emit('dispatch_event', adminEvt);
    if (userId) io.to(`user:${userId}`).emit('job:accepted', { jobId, type, partnerId, timestamp: Date.now() });
  });

  socket.on('job:rejected', ({ jobId, type, agentId, driverId, reason }) => {
    const partnerId = agentId || driverId;
    const adminEvt  = { type: 'job_rejected', jobId, jobType: type, partnerId, reason, timestamp: Date.now() };
    io.to('admin').emit('admin_event', adminEvt);
    io.to('dispatch').emit('dispatch_event', adminEvt);
  });

  // Dispatch manually assigns — relay to the designated partner
  socket.on('job:assigned', ({ jobId, type, partnerId, userId, meta }) => {
    const uid = socketToUid.get(socket.id);
    const role = uid ? registry.get(uid)?.role : null;
    if (role !== 'admin' && role !== 'dispatch') {
      socket.emit('error', { message: 'Admin/Dispatch only' });
      return;
    }
    if (partnerId) io.to(`user:${partnerId}`).emit('job:assigned', { jobId, type, meta, timestamp: Date.now() });
    if (userId) {
      io.to(`user:${userId}`).emit('notification', {
        title: 'Partner Assigned',
        body:  'A partner has been assigned to your request',
        timestamp: Date.now(),
      });
    }
    const adminEvt = { type: 'job_assigned', jobId, jobType: type, partnerId, timestamp: Date.now() };
    io.to('admin').emit('admin_event', adminEvt);
    io.to('dispatch').emit('dispatch_event', adminEvt);
  });

  socket.on('delivery_accepted', ({ orderId, agentId, type }) => {
    const evt = { type: 'delivery_accepted', orderId, jobType: type, agentId, timestamp: Date.now() };
    io.to('admin').emit('admin_event', evt);
    io.to('dispatch').emit('dispatch_event', evt);
  });

  socket.on('delivery_declined', ({ id, agentId, type, reason }) => {
    const evt = { type: 'delivery_declined', id, jobType: type, agentId, reason, timestamp: Date.now() };
    io.to('admin').emit('admin_event', evt);
    io.to('dispatch').emit('dispatch_event', evt);
  });

  // ── DISPATCH: QUERY NEARBY PARTNERS ─────────────────────────────────────────
  socket.on('dispatch:nearby', ({ lat, lng, radius = DEFAULT_DISPATCH_RADIUS, roles = ['driver', 'agent'] }) => {
    if (!isValidCoord(lat, lng)) return;
    const nearby = [];
    for (const [uid, loc] of locationRegistry.entries()) {
      if (!loc.isOnline || !roles.includes(loc.role)) continue;
      if (!isValidCoord(loc.lat, loc.lng)) continue;
      const dist = haversineKm(lat, lng, loc.lat, loc.lng);
      if (dist <= radius) {
        nearby.push({ userId: uid, role: loc.role, lat: loc.lat, lng: loc.lng, distanceKm: Math.round(dist * 100) / 100 });
      }
    }
    nearby.sort((a, b) => a.distanceKm - b.distanceKm);
    socket.emit('dispatch:nearby_result', { count: nearby.length, nearby, radiusKm: radius });
  });

  // ── USER LOCATION TRACKING ───────────────────────────────────────────────────
  socket.on('trackUser', ({ targetId }) => {
    socket.join(`tracking:${targetId}`);
    const loc = locationRegistry.get(targetId);
    if (loc) socket.emit('location:broadcast', { userId: targetId, ...loc, timestamp: loc.lastSeen });
  });

  socket.on('untrackUser', ({ targetId }) => {
    socket.leave(`tracking:${targetId}`);
  });

  // ── BUS TRIP ROOMS ───────────────────────────────────────────────────────────
  // Users who booked a trip join trip_<tripId> to receive live status updates.
  socket.on('trip:join', ({ tripId }) => {
    if (!tripId) return;
    socket.join(`trip_${tripId}`);
    console.log(`[WS] trip:join tripId=${tripId} socket=${socket.id}`);
  });

  socket.on('trip:leave', ({ tripId }) => {
    if (tripId) socket.leave(`trip_${tripId}`);
  });

  // ── FOOD ORDER TRACKING ROOMS ────────────────────────────────────────────────
  // Customers join order_<orderId> to receive live status updates.
  socket.on('order:track', ({ orderId }) => {
    if (orderId) socket.join(`order_${orderId}`);
  });

  socket.on('order:untrack', ({ orderId }) => {
    if (orderId) socket.leave(`order_${orderId}`);
  });

  // ── CHAT ROOMS ───────────────────────────────────────────────────────────────
  socket.on('chat:join', ({ chatId }) => {
    if (chatId) socket.join(`chat:${chatId}`);
  });

  socket.on('chat:leave', ({ chatId }) => {
    if (chatId) socket.leave(`chat:${chatId}`);
  });

  socket.on('chat:message', ({ chatId, senderId, senderName, type, text, voice_url, location, recipientId, messageId }) => {
    if (!chatId || !senderId) return;

    const msgType = type || 'text';
    const hasContent = text || voice_url || location;
    if (!hasContent) return;

    // Sanitize text content
    const safeText = typeof text === 'string' ? text.slice(0, 4096) : undefined;

    const payload = {
      chatId,
      senderId,
      senderName,
      type:      msgType,
      text:      safeText,
      voice_url: msgType === 'voice'    ? voice_url : undefined,
      location:  msgType === 'location' ? location  : undefined,
      timestamp: Date.now(),
      messageId: messageId || null,
    };

    // Relay to everyone else in the chat room
    socket.to(`chat:${chatId}`).emit('chat:message', payload);

    // Push a notification to the recipient's personal room
    if (recipientId) {
      const notifBody =
        msgType === 'voice'    ? '🎵 Sent a voice message' :
        msgType === 'location' ? '📍 Shared their location' :
        safeText ? (safeText.length > 80 ? safeText.slice(0, 80) + '…' : safeText) : 'New message';

      io.to(`user:${recipientId}`).emit('notification', {
        title:     senderName || 'New Message',
        body:      notifBody,
        url:       `/chat/${chatId}`,
        timestamp: Date.now(),
      });
    }
  });

  // ── DIRECT NOTIFICATION ──────────────────────────────────────────────────────
  socket.on('sendNotification', ({ targetId, message }) => {
    if (!targetId || !message) return;
    io.to(`user:${targetId}`).emit('notification', { ...message, timestamp: Date.now() });
  });

  // ── ROLE BROADCAST (admin only) ──────────────────────────────────────────────
  socket.on('sendRoleNotification', ({ role, message }) => {
    const uid       = socketToUid.get(socket.id);
    const callerRole = uid ? registry.get(uid)?.role : null;
    if (callerRole !== 'admin') { socket.emit('error', { message: 'Admin only' }); return; }
    io.to(role).emit('notification', { ...message, timestamp: Date.now() });
  });

  // ── GLOBAL BROADCAST (admin only) ────────────────────────────────────────────
  socket.on('broadcastAll', ({ message }) => {
    const uid       = socketToUid.get(socket.id);
    const callerRole = uid ? registry.get(uid)?.role : null;
    if (callerRole !== 'admin') { socket.emit('error', { message: 'Admin only' }); return; }
    io.emit('notification', { ...message, timestamp: Date.now() });
  });

  // ── DISCONNECT ───────────────────────────────────────────────────────────────
  socket.on('disconnect', reason => {
    const uid = socketToUid.get(socket.id);
    if (uid) {
      const identity = registry.get(uid);
      if (identity?.socketId === socket.id) {
        registry.delete(uid);
        const loc = locationRegistry.get(uid);
        if (loc) { loc.isOnline = false; locationRegistry.set(uid, loc); }

        if (SERVICE_PARTNER_ROLES.includes(identity.role)) {
          const evt = { type: 'partner_offline', userId: uid, role: identity.role, silent: true, requiresActiveOrder: true, timestamp: Date.now() };
          io.to('admin').emit('admin_event', evt);
          io.to('dispatch').emit('dispatch_event', evt);
        }
      }
      socketToUid.delete(socket.id);
    }
    console.log(`[WS] Disconnected socket=${socket.id} reason=${reason}`);
  });
});

// ── Auto-complete trips older than 6 h — runs every 30 min ─────────────────
const WS_SECRET  = process.env.WEBSOCKET_SECRET || '';
const APP_URL    = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:5000';

async function runAutoComplete() {
  try {
    const res  = await fetch(`${APP_URL}/api/trips/auto-complete`, {
      method:  'POST',
      headers: { 'x-internal-secret': WS_SECRET, 'Content-Type': 'application/json' },
    });
    const json = await res.json();
    console.log(`[WS] Auto-complete: ${json.completed ?? 0} trip(s) closed${json.error ? ` | ${json.error}` : ''}`);
  } catch (err) {
    console.error('[WS] Auto-complete request failed:', err.message);
  }
}

setInterval(runAutoComplete, 30 * 60 * 1000);
setTimeout(runAutoComplete, 10_000); // run 10 s after start

// ── WAHA Session Keepalive — checks every 5 min, auto-restarts if not WORKING ─
const WAHA_GATEWAY_URL    = process.env.WAHA_GATEWAY_URL    || '';
const WAHA_GATEWAY_SECRET = process.env.WAHA_GATEWAY_SECRET || '';
const WAHA_SESSION        = process.env.WAHA_SESSION        || 'default';
const WAHA_ENGINE         = process.env.WAHA_ENGINE         || 'NOWEB';
const WAHA_WEBHOOK_URL    = process.env.WAHA_WEBHOOK_URL    || '';

const { createHmac } = require('crypto');

function wahaSign(body) {
  return createHmac('sha256', WAHA_GATEWAY_SECRET).update(body).digest('hex');
}

async function wahaKeepalive() {
  if (!WAHA_GATEWAY_URL) return; // no gateway configured — skip silently

  try {
    // 1. Check current status
    const statusBody = JSON.stringify({});
    const statusRes  = await fetch(`${WAHA_GATEWAY_URL}/status`, {
      headers: { 'x-waha-signature': wahaSign(statusBody), 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(6000),
    });

    let currentStatus = 'UNKNOWN';
    if (statusRes.ok) {
      const s = await statusRes.json();
      currentStatus = s.status || s.sessionStatus || 'UNKNOWN';
    }

    // Broadcast live status to all admin clients
    io.to('admin').emit('waha:status', { status: currentStatus, session: WAHA_SESSION });

    if (currentStatus === 'WORKING') return; // healthy — nothing to do

    console.log(`[WAHA] Session not WORKING (${currentStatus}) — attempting auto-restart…`);

    // 2. Auto-restart with session persistence config
    const restartCfg = JSON.stringify({
      config: {
        sessionPersistence: true,
        debug: false,
        engine: { implementation: WAHA_ENGINE },
        noweb: { store: { enabled: true, fullSync: false } },
        webhooks: WAHA_WEBHOOK_URL
          ? [{ url: WAHA_WEBHOOK_URL, events: ['message', 'session.status'] }]
          : [],
      },
    });

    // Try v2/v3 API endpoint first, fall back to legacy
    let restartRes = await fetch(`${WAHA_GATEWAY_URL}/api/sessions/${WAHA_SESSION}/restart`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'x-waha-signature': wahaSign(restartCfg) },
      body:    restartCfg,
      signal:  AbortSignal.timeout(10000),
    }).catch(() => null);

    if (!restartRes || !restartRes.ok) {
      restartRes = await fetch(`${WAHA_GATEWAY_URL}/restart-session`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', 'x-waha-signature': wahaSign(restartCfg) },
        body:    restartCfg,
        signal:  AbortSignal.timeout(10000),
      }).catch(() => null);
    }

    const ok = restartRes && restartRes.ok;
    console.log(`[WAHA] Auto-restart ${ok ? 'succeeded' : 'failed'}`);
    io.to('admin').emit('waha:status', { status: ok ? 'RESTARTING' : 'STOPPED', session: WAHA_SESSION });
  } catch (err) {
    console.warn('[WAHA] Keepalive error:', err.message);
  }
}

// Run keepalive every 5 minutes; first check 30s after boot
const WAHA_KEEPALIVE_INTERVAL = 5 * 60 * 1000;
setInterval(wahaKeepalive, WAHA_KEEPALIVE_INTERVAL);
setTimeout(wahaKeepalive, 30_000);

// ── Start ────────────────────────────────────────────────────────────────────
function startWebSocketServer(port = PORT) {
  if (!httpServer.listening) {
    httpServer.listen(port, '0.0.0.0', () => {
      console.log(`🚀 EataLyft WebSocket Engine v3.0 on port ${port}`);
      console.log(`   Roles: admin | user | driver | agent | vendor | handyman | nanny | agency | dispatch`);
      console.log(`   Proximity: drivers/agents ≤${DEFAULT_DRIVER_RADIUS}km | dispatch ≤${DEFAULT_DISPATCH_RADIUS}km`);
    });
  }
  return httpServer;
}

if (require.main === module) {
  startWebSocketServer();
}

module.exports = { startWebSocketServer, httpServer, io };
