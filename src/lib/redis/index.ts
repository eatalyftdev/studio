/**
 * Eatalyft Redis — Public Barrel
 *
 * Server-side only. Import this instead of reaching into individual modules
 * when you need more than one piece of the layer:
 *
 *   import { redis } from "@/lib/redis";
 *   await redis.session.setSession(uid, payload);
 *   await redis.queues.notifications.add({ ... });
 */

export { isRedisConfigured, getRedis, getPublisher, getSubscriber, pingRedis, requireRedis, closeRedis } from "./client";
export { buildKey, KEY_PREFIX, VERTICALS, type Vertical } from "./keys";
export { REDIS_FLAGS, isFlagEnabled, type RedisFlagName } from "./flags";

export {
  withCache,
  withLock,
  atomicIncrement,
  atomicDecrement,
  safeGetJSON,
  safeSetJSON,
  mGetCached,
  runPipeline,
  delKey,
  LockAcquisitionError,
} from "./helpers";

import * as session from "./session";
import * as rateLimiter from "./rateLimiter";
import * as geoIndex from "./geoIndex";
import * as pubsub from "./pubsub";
import * as queues from "./queues";
import * as invalidation from "./invalidation";
import * as monitoring from "./monitoring";

import * as rides from "./services/rides";
import * as logistics from "./services/logistics";
import * as food from "./services/food";
import * as grocery from "./services/grocery";
import * as bus from "./services/bus";
import * as hotel from "./services/hotel";
import * as flights from "./services/flights";
import * as homeservices from "./services/homeservices";
import * as nanny from "./services/nanny";
import * as rentals from "./services/rentals";

export const redis = {
  session,
  rateLimiter,
  geoIndex,
  pubsub,
  queues,
  invalidation,
  monitoring,
  services: {
    rides,
    logistics,
    food,
    grocery,
    bus,
    hotel,
    flights,
    homeservices,
    nanny,
    rentals,
  },
};

export {
  session,
  rateLimiter,
  geoIndex,
  pubsub,
  queues,
  invalidation,
  monitoring,
  rides,
  logistics,
  food,
  grocery,
  bus,
  hotel,
  flights,
  homeservices,
  nanny,
  rentals,
};
