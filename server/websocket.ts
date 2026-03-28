/**
 * @fileOverview EataLyft Horizon — Real-Time WebSocket Engine v2.0
 * Proximity-aware dispatch system with geo-filtering.
 *
 * Roles: admin | user | driver | agent | vendor | handyman | nanny | agency | dispatch
 *
 * Events supported:
 *   register              — client registers with userId + role
 *   location:update       — driver/agent broadcasts GPS position (new v2)
 *   locationUpdate        — legacy alias for location:update
 *   job:new               — internal: broadcast new job to nearby drivers/agents
 *   job:accepted          — driver/agent accepts a job
 *   job:rejected          — driver/agent rejects a job
 *   job:assigned          — dispatch manually assigns a job
 *   dispatch:nearby       — dispatch queries nearby drivers/agents
 *   sendNotification      — send to a specific user by uid
 *   sendRoleNotification  — admin-only: broadcast to an entire role room
 *   broadcastAll          — admin-only: send to every connected client
 *   trackUser / untrackUser — subscribe to a user's live location
 *   chat:message          — real-time chat relay
 *   admin_event           — system-wide event for admin dashboard
 */

import { createServer } from "http";
import { Server, Socket } from "socket.io";

const PORT = parseInt(process.env.PORT || "3001", 10);

/** Default proximity radii (km) — overridden per-job by payload values */
const DEFAULT_DRIVER_RADIUS_KM = 20;
const DEFAULT_DISPATCH_RADIUS_KM = 30;

const ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:5000",
  "http://0.0.0.0:5000",
  "https://eatalyft.cm",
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
function haversineKm(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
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

// ── Validate lat/lng ────────────────────────────────────────────────────────
function isValidCoord(lat: any, lng: any): boolean {
  return (
    typeof lat === "number" && typeof lng === "number" &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 &&
    isFinite(lat) && isFinite(lng)
  );
}

// ── HTTP server ─────────────────────────────────────────────────────────────
const httpServer = createServer((req, res) => {
  // ── Health check ──────────────────────────────────────────────────────────
  if (req.url === "/" || req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      service: "EataLyft WebSocket Engine",
      version: "2.0",
      status: "running",
      connections: io?.engine?.clientsCount ?? 0,
      onlineDrivers: [...locationRegistry.values()].filter(l => l.role === "driver" && l.isOnline).length,
      onlineAgents: [...locationRegistry.values()].filter(l => l.role === "agent" && l.isOnline).length,
      uptime: process.uptime(),
    }));
    return;
  }

  // ── Internal emit endpoint — called by Next.js API routes ─────────────────
  // POST /internal/emit
  // Body: { event, data, room?, targetLat?, targetLng?, radiusKm?, roles? }
  // Protected by WEBSOCKET_SECRET env var.
  if (req.url === "/internal/emit" && req.method === "POST") {
    const secret = process.env.WEBSOCKET_SECRET || "eatalyft-ws-secret";
    if (req.headers["x-ws-secret"] !== secret) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      try {
        const { event, data, room, targetLat, targetLng, radiusKm, roles } = JSON.parse(body);
        if (!event) throw new Error("Missing event");

        // Geo-proximity broadcast: send only to online users within radiusKm
        if (
          typeof targetLat === "number" &&
          typeof targetLng === "number" &&
          typeof radiusKm === "number"
        ) {
          const targetRoles: string[] = Array.isArray(roles) ? roles : ["driver", "agent"];
          let notified = 0;

          for (const [uid, loc] of locationRegistry.entries()) {
            if (!loc.isOnline) continue;
            if (!targetRoles.includes(loc.role)) continue;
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

        // Room-based or global broadcast
        if (room && typeof room === "string") {
          io.to(room).emit(event, data);
        } else {
          io.emit(event, data);
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, event, room: room || "all", clients: io.engine.clientsCount }));
      } catch (e: any) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // ── Nearby drivers endpoint — for dispatch ─────────────────────────────────
  // GET /internal/nearby-drivers?lat=...&lng=...&radius=30&roles=driver,agent
  if (req.url?.startsWith("/internal/nearby-drivers") && req.method === "GET") {
    const secret = process.env.WEBSOCKET_SECRET || "eatalyft-ws-secret";
    if (req.headers["x-ws-secret"] !== secret) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }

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
      if (!loc.isOnline) continue;
      if (!targetRoles.includes(loc.role)) continue;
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
  pingTimeout: 30000,
  pingInterval: 15000,
});

// ── Types ───────────────────────────────────────────────────────────────────
type RoleType =
  | "admin" | "user" | "driver" | "agent"
  | "vendor" | "handyman" | "nanny" | "agency" | "dispatch";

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
const registry = new Map<string, Identity>();
const socketToUid = new Map<string, string>();

/** Live location store: userId → LocationRecord */
const locationRegistry = new Map<string, LocationRecord>();

function isAdmin(socket: Socket): boolean {
  const uid = socketToUid.get(socket.id);
  if (!uid) return false;
  return registry.get(uid)?.role === "admin";
}

// ── Connection handler ──────────────────────────────────────────────────────
io.on("connection", (socket: Socket) => {
  console.log(`[WS] Connected socket=${socket.id}`);

  // ── REGISTER ──────────────────────────────────────────────────────────────
  socket.on("register", ({ userId, role }: { userId: string; role: RoleType }) => {
    if (!userId || !role) return;

    const old = registry.get(userId);
    if (old && old.socketId !== socket.id) {
      socketToUid.delete(old.socketId);
    }

    registry.set(userId, { socketId: socket.id, role, connectedAt: Date.now() });
    socketToUid.set(socket.id, userId);

    socket.join(role);
    socket.join(`user:${userId}`);

    // Restore isOnline in location registry if exists
    const existingLoc = locationRegistry.get(userId);
    if (existingLoc) {
      existingLoc.isOnline = true;
      locationRegistry.set(userId, existingLoc);
    }

    console.log(`[WS] Registered uid=${userId} role=${role}`);

    socket.emit("registered", { userId, role, socketId: socket.id });

    if (role === "driver" || role === "agent") {
      io.to("admin").emit("admin_event", {
        type: "partner_online",
        userId, role,
        timestamp: Date.now(),
      });
      io.to("dispatch").emit("dispatch_event", {
        type: "partner_online",
        userId, role,
        timestamp: Date.now(),
      });
    }
  });

  // ── LOCATION UPDATE (v2) ──────────────────────────────────────────────────
  const handleLocationUpdate = ({
    userId, role, lat, lng,
  }: { userId: string; role: string; lat: number; lng: number }) => {
    if (!userId) return;

    // Basic GPS spoofing protection: validate coordinate ranges
    if (!isValidCoord(lat, lng)) {
      console.warn(`[WS] Invalid coords from uid=${userId}: lat=${lat} lng=${lng}`);
      return;
    }

    const record: LocationRecord = {
      role,
      lat,
      lng,
      isOnline: true,
      lastSeen: Date.now(),
    };
    locationRegistry.set(userId, record);

    const payload = { userId, role, lat, lng, timestamp: Date.now() };

    // Broadcast to admins and dispatchers for live map
    io.to("admin").emit("location:broadcast", payload);
    io.to("dispatch").emit("location:broadcast", payload);

    // Broadcast to anyone tracking this user
    io.to(`tracking:${userId}`).emit("location:broadcast", payload);
  };

  socket.on("location:update", handleLocationUpdate);
  // Keep backward-compat alias for older app versions
  socket.on("locationUpdate", ({ userId, role, lat, lng, coords }: any) => {
    handleLocationUpdate({
      userId, role,
      lat: lat ?? coords?.lat,
      lng: lng ?? coords?.lng,
    });
  });

  // ── AGENT/DRIVER ONLINE/OFFLINE STATUS ────────────────────────────────────
  socket.on("agent_online", ({ agentId }: { agentId: string }) => {
    const loc = locationRegistry.get(agentId) || { role: "agent", lat: 0, lng: 0, isOnline: true, lastSeen: Date.now() };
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

    // Notify admin + dispatch
    io.to("admin").emit("admin_event", { type: "job_accepted", jobId, jobType: type, partnerId, timestamp: Date.now() });
    io.to("dispatch").emit("dispatch_event", { type: "job_accepted", jobId, jobType: type, partnerId, timestamp: Date.now() });

    // Notify the customer
    if (userId) {
      io.to(`user:${userId}`).emit("job:accepted", { jobId, type, partnerId, timestamp: Date.now() });
    }
  });

  socket.on("job:rejected", ({ jobId, type, agentId, driverId, reason }: any) => {
    const partnerId = agentId || driverId;
    console.log(`[WS] job:rejected jobId=${jobId} by ${partnerId} reason=${reason}`);
    io.to("admin").emit("admin_event", { type: "job_rejected", jobId, jobType: type, partnerId, reason, timestamp: Date.now() });
    io.to("dispatch").emit("dispatch_event", { type: "job_rejected", jobId, jobType: type, partnerId, reason, timestamp: Date.now() });
  });

  socket.on("delivery_accepted", ({ orderId, agentId, type }: any) => {
    io.to("admin").emit("admin_event", { type: "delivery_accepted", orderId, jobType: type, agentId, timestamp: Date.now() });
    io.to("dispatch").emit("dispatch_event", { type: "delivery_accepted", orderId, jobType: type, agentId, timestamp: Date.now() });
  });

  socket.on("delivery_declined", ({ id, agentId, type, reason }: any) => {
    io.to("admin").emit("admin_event", { type: "delivery_declined", id, jobType: type, agentId, reason, timestamp: Date.now() });
    io.to("dispatch").emit("dispatch_event", { type: "delivery_declined", id, jobType: type, agentId, reason, timestamp: Date.now() });
  });

  // ── DISPATCH: QUERY NEARBY DRIVERS ────────────────────────────────────────
  socket.on("dispatch:nearby", ({
    lat, lng, radius = DEFAULT_DISPATCH_RADIUS_KM, roles = ["driver", "agent"]
  }: { lat: number; lng: number; radius?: number; roles?: string[] }) => {
    if (!isValidCoord(lat, lng)) return;

    const nearby: any[] = [];
    for (const [uid, loc] of locationRegistry.entries()) {
      if (!loc.isOnline) continue;
      if (!roles.includes(loc.role)) continue;
      if (!isValidCoord(loc.lat, loc.lng)) continue;

      const dist = haversineKm(lat, lng, loc.lat, loc.lng);
      if (dist <= radius) {
        nearby.push({ userId: uid, role: loc.role, lat: loc.lat, lng: loc.lng, distanceKm: Math.round(dist * 100) / 100 });
      }
    }

    nearby.sort((a, b) => a.distanceKm - b.distanceKm);
    socket.emit("dispatch:nearby_result", { count: nearby.length, nearby, radiusKm: radius });
  });

  // ── TRACK USER ────────────────────────────────────────────────────────────
  socket.on("trackUser", ({ targetId }: { targetId: string }) => {
    socket.join(`tracking:${targetId}`);
    // Send current location immediately if available
    const loc = locationRegistry.get(targetId);
    if (loc) {
      socket.emit("location:broadcast", { userId: targetId, ...loc, timestamp: loc.lastSeen });
    }
  });

  socket.on("untrackUser", ({ targetId }: { targetId: string }) => {
    socket.leave(`tracking:${targetId}`);
  });

  // ── DIRECT NOTIFICATION ───────────────────────────────────────────────────
  socket.on("sendNotification", ({ targetId, message }: { targetId: string; message: { title: string; body: string } }) => {
    io.to(`user:${targetId}`).emit("notification", { ...message, timestamp: Date.now() });
  });

  // ── ADMIN ROLE BROADCAST ──────────────────────────────────────────────────
  socket.on("sendRoleNotification", ({ role, message }: { role: RoleType; message: { title: string; body: string } }) => {
    if (!isAdmin(socket)) { socket.emit("error", { message: "Admin only" }); return; }
    io.to(role).emit("notification", { ...message, timestamp: Date.now() });
  });

  // ── ADMIN GLOBAL BROADCAST ────────────────────────────────────────────────
  socket.on("broadcastAll", ({ message }: any) => {
    if (!isAdmin(socket)) { socket.emit("error", { message: "Admin only" }); return; }
    io.emit("notification", { ...message, timestamp: Date.now() });
  });

  // ── CHAT MESSAGE ──────────────────────────────────────────────────────────
  socket.on("chat:message", ({
    chatId, senderId, senderName, text, recipientId,
  }: { chatId: string; senderId: string; senderName: string; text: string; recipientId: string }) => {
    const payload = { chatId, senderId, senderName, text, timestamp: Date.now() };
    socket.to(`chat:${chatId}`).emit("chat:message", payload);
    io.to(`user:${recipientId}`).emit("notification", {
      title: senderName, body: text, url: `/chat/${chatId}`, timestamp: Date.now(),
    });
  });

  // ── DISCONNECT ────────────────────────────────────────────────────────────
  socket.on("disconnect", (reason) => {
    const uid = socketToUid.get(socket.id);

    if (uid) {
      const identity = registry.get(uid);

      if (identity?.socketId === socket.id) {
        registry.delete(uid);

        // Mark location as offline but keep last known position
        const loc = locationRegistry.get(uid);
        if (loc) { loc.isOnline = false; locationRegistry.set(uid, loc); }

        if (identity.role === "driver" || identity.role === "agent") {
          io.to("admin").emit("admin_event", { type: "partner_offline", userId: uid, role: identity.role, timestamp: Date.now() });
          io.to("dispatch").emit("dispatch_event", { type: "partner_offline", userId: uid, role: identity.role, timestamp: Date.now() });
        }
      }
      socketToUid.delete(socket.id);
    }

    console.log(`[WS] Disconnected socket=${socket.id} reason=${reason}`);
  });
});

httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 EataLyft WebSocket Engine v2.0 running on port ${PORT}`);
  console.log(`   Proximity rules: drivers/agents ≤${DEFAULT_DRIVER_RADIUS_KM}km | dispatch ≤${DEFAULT_DISPATCH_RADIUS_KM}km`);
});
