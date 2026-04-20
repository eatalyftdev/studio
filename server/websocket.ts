/**
 * @fileOverview EataLyft Horizon — Real-Time WebSocket Engine v3.0
 * Full-stack proximity-aware dispatch + notification system.
 *
 * Roles: admin | user | driver | agent | vendor | handyman | nanny | agency | dispatch
 *
 * Client → Server events:
 *   register              — authenticate and join role room
 *   location:update       — driver/agent/handyman/nanny broadcasts GPS (v2)
 *   locationUpdate        — legacy alias
 *   agent_online          — mark agent online
 *   agent_offline         — mark agent offline
 *   job:accepted          — partner accepts a job
 *   job:rejected          — partner rejects a job
 *   delivery_accepted     — agent accepts delivery
 *   delivery_declined     — agent declines delivery
 *   dispatch:nearby       — query nearby partners (socket response)
 *   trackUser             — subscribe to a user's live location
 *   untrackUser           — unsubscribe from a user's live location
 *   trip:join             — join a bus trip room for real-time updates
 *   trip:leave            — leave a bus trip room
 *   chat:join             — join a chat room
 *   chat:leave            — leave a chat room
 *   order:track           — join a food order tracking room
 *   order:untrack         — leave a food order tracking room
 *   sendNotification      — send to a specific user by uid
 *   sendRoleNotification  — admin-only: broadcast to an entire role room
 *   broadcastAll          — admin-only: send to every connected client
 *   chat:message          — real-time chat relay
 *
 * Server → Client events:
 *   registered            — registration confirmed
 *   notification          — generic push notification payload
 *   system_update         — app version / module change (triggers reload)
 *   location:broadcast    — live GPS update
 *   dispatch:nearby_result — response to dispatch:nearby query
 *   ride_request          — new ride request (drivers)
 *   ride_accept           — driver accepted (users)
 *   ride_start            — ride in progress (users)
 *   ride_complete         — ride done (users + drivers)
 *   ride_cancelled        — ride cancelled
 *   order_created         — new food order (vendors)
 *   order_ready           — order ready (agents + users)
 *   order_picked_up       — order en route (users)
 *   order_delivered       — order delivered (users)
 *   parcel_pickup         — parcel collected (users)
 *   parcel_delivered      — parcel delivered (users)
 *   new_delivery_request  — new delivery job (agents)
 *   service_assigned      — handyman/nanny job assigned
 *   handyman_job_update   — handyman job status change
 *   new_nanny_job         — nanny new assignment
 *   nanny_job_update      — nanny job status change
 *   trip_update           — bus trip status change
 *   job:accepted          — job accepted relay
 *   admin_event           — system-wide admin dashboard event
 *   dispatch_event        — dispatch dashboard event
 *   module:update         — module enabled/disabled
 *   chat:message          — chat relay
 *   error                 — error payload
 *
 * Internal HTTP endpoints (x-ws-secret protected):
 *   POST /internal/emit           — emit any event to any room / proximity
 *   GET  /internal/nearby-drivers — list online partners near a coordinate
 *   GET  /internal/stats          — live registry statistics
 *   GET  /health                  — health check
 */

import { createServer } from "http";
import { Server, Socket } from "socket.io";

const PORT = parseInt(process.env.PORT || "3001", 10);

const DEFAULT_DRIVER_RADIUS_KM  = 20;
const DEFAULT_DISPATCH_RADIUS_KM = 30;

/** Rate limiting: max one location update per user per LOCATION_THROTTLE_MS */
const LOCATION_THROTTLE_MS = 1_000;

// ── Allowed origins ─────────────────────────────────────────────────────────
const ALLOWED_ORIGINS: (string | RegExp)[] = [
  "http://localhost:3000",
  "http://localhost:5000",
  "http://0.0.0.0:5000",
  "https://eatalyft.cm",
  "https://eatalyft.vercel.app",
  "https://www.eatalyft.cm",
  /\.vercel\.app$/,
  /\.replit\.dev$/,
  /\.repl\.co$/,
  /\.replit\.app$/,
  /\.kirk\.replit\.dev$/,
  /\.riker\.replit\.dev$/,
  ...(process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
    : []),
];

// ── Haversine distance (km) ─────────────────────────────────────────────────
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isValidCoord(lat: any, lng: any): boolean {
  return (
    typeof lat === "number" && typeof lng === "number" &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 &&
    isFinite(lat) && isFinite(lng)
  );
}

// ── Types ───────────────────────────────────────────────────────────────────
type RoleType =
  | "admin" | "user" | "driver" | "agent"
  | "vendor" | "handyman" | "nanny" | "agency" | "dispatch";

/** Roles that are considered "service partners" (not regular users) */
const SERVICE_PARTNER_ROLES: RoleType[] = ["driver", "agent", "vendor", "handyman", "nanny", "agency"];

interface Identity {
  socketId: string;
  role: RoleType;
  connectedAt: number;
}

interface LocationRecord {
  role: string;
  lat: number;
  lng: number;
  isOnline: boolean;
  lastSeen: number;
}

// ── In-memory registries ────────────────────────────────────────────────────
const registry    = new Map<string, Identity>();
const socketToUid = new Map<string, string>();
const locationRegistry = new Map<string, LocationRecord>();

/** Rate-limit map: userId → last location update timestamp */
const locationThrottle = new Map<string, number>();

function isAdmin(socket: Socket): boolean {
  const uid = socketToUid.get(socket.id);
  if (!uid) return false;
  return registry.get(uid)?.role === "admin";
}

function isDispatch(socket: Socket): boolean {
  const uid = socketToUid.get(socket.id);
  if (!uid) return false;
  const role = registry.get(uid)?.role;
  return role === "admin" || role === "dispatch";
}

// ── Role counts helper ──────────────────────────────────────────────────────
function roleCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const loc of locationRegistry.values()) {
    if (!loc.isOnline) continue;
    counts[loc.role] = (counts[loc.role] || 0) + 1;
  }
  return counts;
}

// ── HTTP server ─────────────────────────────────────────────────────────────
const httpServer = createServer((req, res) => {
  const secret = process.env.WEBSOCKET_SECRET;

  // ── Health check (public) ─────────────────────────────────────────────────
  if ((req.url === "/" || req.url === "/health") && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      service: "EataLyft WebSocket Engine",
      version: "3.0",
      status: "running",
      connections: io?.engine?.clientsCount ?? 0,
      uptime: process.uptime(),
      online: roleCounts(),
    }));
    return;
  }

  // ── Shared secret guard for all /internal/* endpoints ────────────────────
  const isInternal = req.url?.startsWith("/internal/");
  if (isInternal) {
    if (!secret || req.headers["x-ws-secret"] !== secret) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }
  }

  // ── POST /internal/emit ────────────────────────────────────────────────────
  // Body: { event, data, room?, userId?, targetLat?, targetLng?, radiusKm?, roles? }
  //   room     → emit to a Socket.IO room (e.g. "driver", "user:uid", "trip_abc")
  //   userId   → shortcut for room = "user:{userId}"
  //   proximity → targetLat + targetLng + radiusKm + roles[]
  //   (none)   → global broadcast
  if (req.url === "/internal/emit" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      try {
        const payload = JSON.parse(body);
        const { event, data, room, userId, targetLat, targetLng, radiusKm, roles } = payload;
        if (!event) throw new Error("Missing event");

        // Proximity broadcast
        if (typeof targetLat === "number" && typeof targetLng === "number" && typeof radiusKm === "number") {
          const targetRoles: string[] = Array.isArray(roles) ? roles : ["driver", "agent"];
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
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true, event, mode: "proximity", radiusKm, notified }));
          return;
        }

        // Single-user targeting via userId shortcut
        if (userId && typeof userId === "string") {
          io.to(`user:${userId}`).emit(event, data);
          // Also bridge module:update → system_update for client compatibility
          if (event === "module:update") {
            io.to(`user:${userId}`).emit("system_update", { ...data, _source: "module" });
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true, event, mode: "user", userId }));
          return;
        }

        // Room-based broadcast
        if (room && typeof room === "string") {
          io.to(room).emit(event, data);
          // Bridge: when module:update goes to a room, also emit system_update
          if (event === "module:update") {
            io.to(room).emit("system_update", { ...data, _source: "module" });
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ ok: true, event, room, clients: io.engine.clientsCount }));
          return;
        }

        // Global broadcast
        io.emit(event, data);
        if (event === "module:update") {
          io.emit("system_update", { ...data, _source: "module" });
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, event, room: "global", clients: io.engine.clientsCount }));

      } catch (e: any) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // ── GET /internal/nearby-drivers ──────────────────────────────────────────
  // ?lat=...&lng=...&radius=30&roles=driver,agent
  if (req.url?.startsWith("/internal/nearby-drivers") && req.method === "GET") {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const lat = parseFloat(url.searchParams.get("lat") || "");
    const lng = parseFloat(url.searchParams.get("lng") || "");
    const radius = parseFloat(url.searchParams.get("radius") || String(DEFAULT_DISPATCH_RADIUS_KM));
    const rolesParam = url.searchParams.get("roles") || "driver,agent";
    const targetRoles = rolesParam.split(",").map(r => r.trim());

    if (!isValidCoord(lat, lng)) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid coordinates" }));
      return;
    }

    const nearby: any[] = [];
    for (const [uid, loc] of locationRegistry.entries()) {
      if (!loc.isOnline || !targetRoles.includes(loc.role)) continue;
      if (!isValidCoord(loc.lat, loc.lng)) continue;
      const dist = haversineKm(lat, lng, loc.lat, loc.lng);
      if (dist <= radius) {
        nearby.push({
          userId: uid,
          role: loc.role,
          lat: loc.lat,
          lng: loc.lng,
          distanceKm: Math.round(dist * 100) / 100,
          lastSeen: loc.lastSeen,
        });
      }
    }
    nearby.sort((a, b) => a.distanceKm - b.distanceKm);

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, count: nearby.length, nearby }));
    return;
  }

  // ── GET /internal/stats ────────────────────────────────────────────────────
  if (req.url === "/internal/stats" && req.method === "GET") {
    const online = roleCounts();
    const registryEntries: any[] = [];
    for (const [uid, identity] of registry.entries()) {
      const loc = locationRegistry.get(uid);
      registryEntries.push({
        userId: uid,
        role: identity.role,
        connectedAt: identity.connectedAt,
        isOnline: loc?.isOnline ?? true,
        lat: loc?.lat,
        lng: loc?.lng,
        lastSeen: loc?.lastSeen,
      });
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      ok: true,
      connections: io?.engine?.clientsCount ?? 0,
      registered: registry.size,
      online,
      registry: registryEntries,
      uptime: process.uptime(),
    }));
    return;
  }

  res.writeHead(404);
  res.end();
});

// ── Socket.IO Server ────────────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const allowed = ALLOWED_ORIGINS.some((o) =>
        typeof o === "string" ? o === origin : o.test(origin)
      );
      callback(allowed ? null : new Error("CORS denied"), allowed);
    },
    methods: ["GET", "POST"],
    credentials: true,
  },
  transports: ["polling", "websocket"],
  pingTimeout: 30_000,
  pingInterval: 15_000,
});

// ── Connection handler ──────────────────────────────────────────────────────
io.on("connection", (socket: Socket) => {
  console.log(`[WS] Connected socket=${socket.id}`);

  // ── REGISTER ──────────────────────────────────────────────────────────────
  socket.on("register", ({ userId, role }: { userId: string; role: RoleType }) => {
    if (!userId || !role) return;

    // Evict any stale socket for this user
    const old = registry.get(userId);
    if (old && old.socketId !== socket.id) {
      socketToUid.delete(old.socketId);
    }

    registry.set(userId, { socketId: socket.id, role, connectedAt: Date.now() });
    socketToUid.set(socket.id, userId);

    socket.join(role);
    socket.join(`user:${userId}`);

    // Restore online flag in location registry
    const existingLoc = locationRegistry.get(userId);
    if (existingLoc) {
      existingLoc.isOnline = true;
      locationRegistry.set(userId, existingLoc);
    }

    console.log(`[WS] Registered uid=${userId} role=${role}`);
    socket.emit("registered", { userId, role, socketId: socket.id });

    // Notify admin + dispatch when any service partner comes online
    if (SERVICE_PARTNER_ROLES.includes(role)) {
      const onlineEvent = { type: "partner_online", userId, role, timestamp: Date.now() };
      io.to("admin").emit("admin_event", onlineEvent);
      io.to("dispatch").emit("dispatch_event", onlineEvent);
    }
  });

  // ── LOCATION UPDATE ────────────────────────────────────────────────────────
  const handleLocationUpdate = ({
    userId, role, lat, lng,
  }: { userId: string; role: string; lat: number; lng: number }) => {
    if (!userId) return;
    if (!isValidCoord(lat, lng)) {
      console.warn(`[WS] Invalid coords uid=${userId} lat=${lat} lng=${lng}`);
      return;
    }

    // Rate limit: max 1 update per LOCATION_THROTTLE_MS per user
    const now = Date.now();
    const last = locationThrottle.get(userId) ?? 0;
    if (now - last < LOCATION_THROTTLE_MS) return;
    locationThrottle.set(userId, now);

    const record: LocationRecord = { role, lat, lng, isOnline: true, lastSeen: now };
    locationRegistry.set(userId, record);

    const payload = { userId, role, lat, lng, timestamp: now };
    io.to("admin").emit("location:broadcast", payload);
    io.to("dispatch").emit("location:broadcast", payload);
    io.to(`tracking:${userId}`).emit("location:broadcast", payload);
  };

  socket.on("location:update", handleLocationUpdate);
  socket.on("locationUpdate", ({ userId, role, lat, lng, coords }: any) => {
    handleLocationUpdate({ userId, role, lat: lat ?? coords?.lat, lng: lng ?? coords?.lng });
  });

  // ── PARTNER ONLINE / OFFLINE ───────────────────────────────────────────────
  socket.on("agent_online", ({ agentId }: { agentId: string }) => {
    const loc = locationRegistry.get(agentId) ?? { role: "agent", lat: 0, lng: 0, isOnline: true, lastSeen: Date.now() };
    loc.isOnline = true;
    locationRegistry.set(agentId, loc);
  });

  socket.on("agent_offline", ({ agentId }: { agentId: string }) => {
    const loc = locationRegistry.get(agentId);
    if (loc) { loc.isOnline = false; locationRegistry.set(agentId, loc); }
  });

  // ── JOB EVENTS ────────────────────────────────────────────────────────────
  socket.on("job:accepted", ({ jobId, type, userId, agentId, driverId }: any) => {
    const partnerId = agentId || driverId;
    console.log(`[WS] job:accepted jobId=${jobId} by ${partnerId}`);
    io.to("admin").emit("admin_event",    { type: "job_accepted", jobId, jobType: type, partnerId, timestamp: Date.now() });
    io.to("dispatch").emit("dispatch_event", { type: "job_accepted", jobId, jobType: type, partnerId, timestamp: Date.now() });
    if (userId) {
      io.to(`user:${userId}`).emit("job:accepted", { jobId, type, partnerId, timestamp: Date.now() });
    }
  });

  socket.on("job:rejected", ({ jobId, type, agentId, driverId, reason }: any) => {
    const partnerId = agentId || driverId;
    io.to("admin").emit("admin_event",    { type: "job_rejected", jobId, jobType: type, partnerId, reason, timestamp: Date.now() });
    io.to("dispatch").emit("dispatch_event", { type: "job_rejected", jobId, jobType: type, partnerId, reason, timestamp: Date.now() });
  });

  // Dispatch manually assigns a job — relay to the assigned partner
  socket.on("job:assigned", ({ jobId, type, partnerId, userId, meta }: any) => {
    if (!isDispatch(socket)) { socket.emit("error", { message: "Dispatch/Admin only" }); return; }
    if (partnerId) {
      io.to(`user:${partnerId}`).emit("job:assigned", { jobId, type, meta, timestamp: Date.now() });
    }
    if (userId) {
      io.to(`user:${userId}`).emit("notification", {
        title: "Partner Assigned",
        body: "A partner has been assigned to your request",
        timestamp: Date.now(),
      });
    }
    io.to("admin").emit("admin_event",    { type: "job_assigned", jobId, jobType: type, partnerId, timestamp: Date.now() });
    io.to("dispatch").emit("dispatch_event", { type: "job_assigned", jobId, jobType: type, partnerId, timestamp: Date.now() });
  });

  socket.on("delivery_accepted", ({ orderId, agentId, type }: any) => {
    io.to("admin").emit("admin_event",    { type: "delivery_accepted", orderId, jobType: type, agentId, timestamp: Date.now() });
    io.to("dispatch").emit("dispatch_event", { type: "delivery_accepted", orderId, jobType: type, agentId, timestamp: Date.now() });
  });

  socket.on("delivery_declined", ({ id, agentId, type, reason }: any) => {
    io.to("admin").emit("admin_event",    { type: "delivery_declined", id, jobType: type, agentId, reason, timestamp: Date.now() });
    io.to("dispatch").emit("dispatch_event", { type: "delivery_declined", id, jobType: type, agentId, reason, timestamp: Date.now() });
  });

  // ── DISPATCH: QUERY NEARBY PARTNERS ───────────────────────────────────────
  socket.on("dispatch:nearby", ({
    lat, lng, radius = DEFAULT_DISPATCH_RADIUS_KM, roles = ["driver", "agent"],
  }: { lat: number; lng: number; radius?: number; roles?: string[] }) => {
    if (!isValidCoord(lat, lng)) return;
    const nearby: any[] = [];
    for (const [uid, loc] of locationRegistry.entries()) {
      if (!loc.isOnline || !roles.includes(loc.role)) continue;
      if (!isValidCoord(loc.lat, loc.lng)) continue;
      const dist = haversineKm(lat, lng, loc.lat, loc.lng);
      if (dist <= radius) {
        nearby.push({ userId: uid, role: loc.role, lat: loc.lat, lng: loc.lng, distanceKm: Math.round(dist * 100) / 100 });
      }
    }
    nearby.sort((a, b) => a.distanceKm - b.distanceKm);
    socket.emit("dispatch:nearby_result", { count: nearby.length, nearby, radiusKm: radius });
  });

  // ── USER LOCATION TRACKING ─────────────────────────────────────────────────
  socket.on("trackUser", ({ targetId }: { targetId: string }) => {
    socket.join(`tracking:${targetId}`);
    const loc = locationRegistry.get(targetId);
    if (loc) socket.emit("location:broadcast", { userId: targetId, ...loc, timestamp: loc.lastSeen });
  });

  socket.on("untrackUser", ({ targetId }: { targetId: string }) => {
    socket.leave(`tracking:${targetId}`);
  });

  // ── BUS TRIP ROOM ─────────────────────────────────────────────────────────
  // Clients (users who booked a trip) join trip_<tripId> to get live updates
  socket.on("trip:join", ({ tripId }: { tripId: string }) => {
    if (!tripId) return;
    socket.join(`trip_${tripId}`);
    console.log(`[WS] trip:join socket=${socket.id} tripId=${tripId}`);
  });

  socket.on("trip:leave", ({ tripId }: { tripId: string }) => {
    if (!tripId) return;
    socket.leave(`trip_${tripId}`);
  });

  // ── FOOD ORDER TRACKING ROOM ──────────────────────────────────────────────
  // Customers join order_<orderId> to get live order status updates
  socket.on("order:track", ({ orderId }: { orderId: string }) => {
    if (!orderId) return;
    socket.join(`order_${orderId}`);
  });

  socket.on("order:untrack", ({ orderId }: { orderId: string }) => {
    if (!orderId) return;
    socket.leave(`order_${orderId}`);
  });

  // ── CHAT ROOMS ─────────────────────────────────────────────────────────────
  // Clients must join a chat room to exchange messages
  socket.on("chat:join", ({ chatId }: { chatId: string }) => {
    if (!chatId) return;
    socket.join(`chat:${chatId}`);
  });

  socket.on("chat:leave", ({ chatId }: { chatId: string }) => {
    if (!chatId) return;
    socket.leave(`chat:${chatId}`);
  });

  // ── CHAT MESSAGE ───────────────────────────────────────────────────────────
  socket.on("chat:message", ({
    chatId, senderId, senderName, text, recipientId,
  }: { chatId: string; senderId: string; senderName: string; text: string; recipientId: string }) => {
    if (!chatId || !senderId || !text) return;
    const payload = { chatId, senderId, senderName, text, timestamp: Date.now() };
    // Relay to everyone else in the chat room
    socket.to(`chat:${chatId}`).emit("chat:message", payload);
    // Also send a notification to the recipient's personal room (handles cases where they haven't joined the chat room)
    if (recipientId) {
      io.to(`user:${recipientId}`).emit("notification", {
        title: senderName || "New Message",
        body: text.length > 80 ? text.slice(0, 80) + "…" : text,
        url: `/chat/${chatId}`,
        timestamp: Date.now(),
      });
    }
  });

  // ── DIRECT NOTIFICATION ────────────────────────────────────────────────────
  socket.on("sendNotification", ({
    targetId, message,
  }: { targetId: string; message: { title: string; body: string; url?: string } }) => {
    if (!targetId || !message) return;
    io.to(`user:${targetId}`).emit("notification", { ...message, timestamp: Date.now() });
  });

  // ── ROLE BROADCAST (admin only) ────────────────────────────────────────────
  socket.on("sendRoleNotification", ({
    role, message,
  }: { role: RoleType; message: { title: string; body: string } }) => {
    if (!isAdmin(socket)) { socket.emit("error", { message: "Admin only" }); return; }
    io.to(role).emit("notification", { ...message, timestamp: Date.now() });
  });

  // ── GLOBAL BROADCAST (admin only) ─────────────────────────────────────────
  socket.on("broadcastAll", ({ message }: { message: { title: string; body: string } }) => {
    if (!isAdmin(socket)) { socket.emit("error", { message: "Admin only" }); return; }
    io.emit("notification", { ...message, timestamp: Date.now() });
  });

  // ── DISCONNECT ─────────────────────────────────────────────────────────────
  socket.on("disconnect", (reason) => {
    const uid = socketToUid.get(socket.id);
    if (uid) {
      const identity = registry.get(uid);
      if (identity?.socketId === socket.id) {
        registry.delete(uid);
        const loc = locationRegistry.get(uid);
        if (loc) { loc.isOnline = false; locationRegistry.set(uid, loc); }

        if (SERVICE_PARTNER_ROLES.includes(identity.role)) {
          const offlineEvent = { type: "partner_offline", userId: uid, role: identity.role, timestamp: Date.now() };
          io.to("admin").emit("admin_event", offlineEvent);
          io.to("dispatch").emit("dispatch_event", offlineEvent);
        }
      }
      socketToUid.delete(socket.id);
    }
    console.log(`[WS] Disconnected socket=${socket.id} reason=${reason}`);
  });
});

// ── Start ───────────────────────────────────────────────────────────────────
httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 EataLyft WebSocket Engine v3.0 running on port ${PORT}`);
  console.log(`   Partner radius: drivers/agents ≤${DEFAULT_DRIVER_RADIUS_KM}km | dispatch ≤${DEFAULT_DISPATCH_RADIUS_KM}km`);
  console.log(`   Roles: admin | user | driver | agent | vendor | handyman | nanny | agency | dispatch`);
});
