/**
 * Proximity Broadcast Utility
 * Sends Socket.IO events to all online drivers/agents within a geo-radius.
 * Used by API routes when new jobs are created.
 */

const WS_URL = process.env.WEBSOCKET_URL || 'http://localhost:3001';
const WS_SECRET = process.env.WEBSOCKET_SECRET || 'eatalyft-ws-secret';

export interface ProximityBroadcastOptions {
  event: string;
  data: any;
  lat: number;
  lng: number;
  radiusKm: number;
  roles?: string[];
  room?: string;
}

/**
 * Broadcast an event to all online users within a geographic radius via the WebSocket engine.
 * Non-blocking — failures are logged but do not throw.
 */
export async function broadcastToNearby(opts: ProximityBroadcastOptions): Promise<void> {
  const { event, data, lat, lng, radiusKm, roles = ['driver', 'agent'], room } = opts;

  try {
    const body: Record<string, any> = { event, data, targetLat: lat, targetLng: lng, radiusKm, roles };
    if (room) body.room = room;

    const resp = await fetch(`${WS_URL}/internal/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-ws-secret': WS_SECRET,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });

    if (!resp.ok) {
      const err = await resp.text().catch(() => 'unknown');
      console.warn(`[ProximityBroadcast] WS rejected event=${event}: ${err}`);
    }
  } catch (e) {
    console.warn(`[ProximityBroadcast] Failed to send event=${event}:`, (e as Error).message);
  }
}

/**
 * Broadcast to a specific Socket.IO room (e.g., 'admin', 'dispatch', 'driver').
 * Falls back to global broadcast if no room specified.
 */
export async function broadcastToRoom(event: string, data: any, room?: string): Promise<void> {
  try {
    await fetch(`${WS_URL}/internal/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-ws-secret': WS_SECRET,
      },
      body: JSON.stringify({ event, data, room }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (e) {
    console.warn(`[ProximityBroadcast] Room broadcast failed event=${event}:`, (e as Error).message);
  }
}

/**
 * Read proximity radius config from Firestore.
 * Returns defaults (20km driver, 20km agent, 30km dispatch) if unavailable.
 */
export async function getProximityConfig(db: FirebaseFirestore.Firestore): Promise<{
  driverRadiusKm: number;
  agentRadiusKm: number;
  dispatchRadiusKm: number;
  jobTimeoutSec: number;
  autoAssign: boolean;
  fallbackToNextNearest: boolean;
}> {
  try {
    const snap = await db.collection('system').doc('settings').collection('proximity').doc('config').get();
    const data = snap.data() || {};
    return {
      driverRadiusKm: data.driverRadiusKm || 20,
      agentRadiusKm: data.agentRadiusKm || 20,
      dispatchRadiusKm: data.dispatchRadiusKm || 30,
      jobTimeoutSec: data.jobTimeoutSec || 30,
      autoAssign: data.autoAssign ?? true,
      fallbackToNextNearest: data.fallbackToNextNearest ?? true,
    };
  } catch {
    return {
      driverRadiusKm: 20,
      agentRadiusKm: 20,
      dispatchRadiusKm: 30,
      jobTimeoutSec: 30,
      autoAssign: true,
      fallbackToNextNearest: true,
    };
  }
}
