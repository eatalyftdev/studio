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

/**
 * EataLyft Horizon — Real-Time WebSocket Engine
 * Production Ready for Railway Deployment
 */

import { createServer } from "http";
import { Server, Socket } from "socket.io";

/**
 * Railway automatically provides PORT
 */
const PORT = parseInt(process.env.PORT || "3001", 10);

/**
 * Allowed origins for CORS
 */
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

/**
 * HTTP server
 */
const httpServer = createServer((req, res) => {
  if (req.url === "/" || req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        service: "EataLyft WebSocket Engine",
        status: "running",
        connections: io?.engine?.clientsCount ?? 0,
        uptime: process.uptime(),
      })
    );
    return;
  }

  // ── Internal emit endpoint — called by Next.js API routes ──────────────
  // POST /internal/emit  { event: string, data: any }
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
        const { event, data, room } = JSON.parse(body);
        if (!event) throw new Error("Missing event");
        // If a room name is provided, emit only to that room (role-specific delivery).
        // Otherwise broadcast to all connected clients.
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

  res.writeHead(404);
  res.end();
});

/**
 * Socket.IO Server
 */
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

/**
 * Types
 */
type RoleType =
  | "admin"
  | "user"
  | "driver"
  | "agent"
  | "vendor"
  | "handyman"
  | "nanny"
  | "agency"
  | "dispatch";

interface Identity {
  socketId: string;
  role: RoleType;
  connectedAt: number;
}

/**
 * In-memory registries
 */
const registry = new Map<string, Identity>();
const socketToUid = new Map<string, string>();

function isAdmin(socket: Socket): boolean {
  const uid = socketToUid.get(socket.id);
  if (!uid) return false;
  return registry.get(uid)?.role === "admin";
}

/**
 * Connection handler
 */
io.on("connection", (socket: Socket) => {
  console.log(`[WS] Connected socket=${socket.id}`);

  /**
   * REGISTER
   */
  socket.on(
    "register",
    ({ userId, role }: { userId: string; role: RoleType }) => {
      if (!userId || !role) return;

      const old = registry.get(userId);

      if (old && old.socketId !== socket.id) {
        socketToUid.delete(old.socketId);
      }

      registry.set(userId, {
        socketId: socket.id,
        role,
        connectedAt: Date.now(),
      });

      socketToUid.set(socket.id, userId);

      socket.join(role);
      socket.join(`user:${userId}`);

      console.log(`[WS] Registered uid=${userId} role=${role}`);

      socket.emit("registered", {
        userId,
        role,
        socketId: socket.id,
      });

      // Only notify admin about operational field roles (drivers & agents), not regular users
      if (role === "driver" || role === "agent") {
        io.to("admin").emit("admin_event", {
          type: "partner_online",
          userId,
          role,
          timestamp: Date.now(),
        });
      }
    }
  );

  /**
   * LOCATION UPDATE
   */
  socket.on(
    "locationUpdate",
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
      const payload = {
        userId,
        role,
        lat,
        lng,
        timestamp: Date.now(),
      };

      io.to("admin").emit("locationBroadcast", payload);
      io.to(`tracking:${userId}`).emit("locationBroadcast", payload);
    }
  );

  /**
   * TRACK USER
   */
  socket.on("trackUser", ({ targetId }: { targetId: string }) => {
    socket.join(`tracking:${targetId}`);
  });

  socket.on("untrackUser", ({ targetId }: { targetId: string }) => {
    socket.leave(`tracking:${targetId}`);
  });

  /**
   * DIRECT NOTIFICATION
   */
  socket.on(
    "sendNotification",
    ({
      targetId,
      message,
    }: {
      targetId: string;
      message: { title: string; body: string };
    }) => {
      io.to(`user:${targetId}`).emit("notification", {
        ...message,
        timestamp: Date.now(),
      });
    }
  );

  /**
   * ADMIN ROLE BROADCAST
   */
  socket.on(
    "sendRoleNotification",
    ({
      role,
      message,
    }: {
      role: RoleType;
      message: { title: string; body: string };
    }) => {
      if (!isAdmin(socket)) {
        socket.emit("error", { message: "Admin only" });
        return;
      }

      io.to(role).emit("notification", {
        ...message,
        timestamp: Date.now(),
      });
    }
  );

  /**
   * ADMIN GLOBAL BROADCAST
   */
  socket.on("broadcastAll", ({ message }: any) => {
    if (!isAdmin(socket)) {
      socket.emit("error", { message: "Admin only" });
      return;
    }

    io.emit("notification", {
      ...message,
      timestamp: Date.now(),
    });
  });

  /**
   * CHAT MESSAGE
   */
  socket.on(
    "chat:message",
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
      const payload = {
        chatId,
        senderId,
        senderName,
        text,
        timestamp: Date.now(),
      };

      socket.to(`chat:${chatId}`).emit("chat:message", payload);

      io.to(`user:${recipientId}`).emit("notification", {
        title: senderName,
        body: text,
        url: `/chat/${chatId}`,
        timestamp: Date.now(),
      });
    }
  );

  /**
   * DISCONNECT
   */
  socket.on("disconnect", (reason) => {
    const uid = socketToUid.get(socket.id);

    if (uid) {
      const identity = registry.get(uid);

      if (identity?.socketId === socket.id) {
        registry.delete(uid);

        // Only notify admin about operational field roles (drivers & agents) going offline
        if (identity.role === "driver" || identity.role === "agent") {
          io.to("admin").emit("admin_event", {
            type: "partner_offline",
            userId: uid,
            role: identity.role,
            timestamp: Date.now(),
          });
        }
      }

      socketToUid.delete(socket.id);
    }

    console.log(`[WS] Disconnected socket=${socket.id} reason=${reason}`);
  });
});

/**
 * Start Server
 */
httpServer.listen(PORT, "0.0.0.0", () => {
  console.log(`🚀 EataLyft WebSocket running on port ${PORT}`);
});