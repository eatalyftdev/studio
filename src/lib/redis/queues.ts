/**
 * Eatalyft Redis — BullMQ Job Queues
 *
 * All queues use BullMQ with the shared Redis primary client. Queues are
 * created lazily and cached in a Map. Workers must be started inside the
 * server process (e.g. WebSocket Engine, dedicated worker dyno) — calling
 * `processQueue` from a serverless edge runtime is not supported.
 *
 * Queues defined here:
 *   - dispatch:{vertical}:{zoneId}  (one per vertical+zone)
 *   - notifications
 *   - settlements
 *   - surge
 *   - analytics
 *   - flights:holdexpiry
 */

import { Queue, QueueEvents, Worker, type JobsOptions, type Processor } from "bullmq";
import { getRedis, isRedisConfigured } from "./client";
import { KEY_PREFIX } from "./keys";
import { isFlagEnabled } from "./flags";

export type QueueName =
  | `dispatch:${string}:${string}`
  | "notifications"
  | "settlements"
  | "surge"
  | "analytics"
  | "flights:holdexpiry";

export interface DispatchJob {
  orderId: string;
  orderType: string;
  location: { lat: number; lng: number };
  priority: "low" | "normal" | "high";
}

export interface NotificationJob {
  userId: string;
  channel: "push" | "sms" | "email" | "whatsapp";
  template: string;
  data: Record<string, unknown>;
}

export interface SettlementJob {
  providerId: string;
  amount: number;
  currency: "XAF";
  vertical: string;
}

export interface SurgeJob {
  vertical: string;
  zoneId: string;
}

export interface AnalyticsJob {
  eventType: string;
  payload: Record<string, unknown>;
  occurredAt: number;
}

export interface FlightHoldExpiryJob {
  holdId: string;
  pnr: string;
  gdsProvider: string;
}

const queues = new Map<string, Queue>();
const queueEvents = new Map<string, QueueEvents>();
const workers = new Map<string, Worker>();

function bullPrefix(): string {
  // BullMQ adds its own ":" segment internally; trailing colon would create "::"
  return KEY_PREFIX.replace(/:$/, "") + ":queue";
}

function ensureQueue(name: QueueName): Queue | null {
  if (!isRedisConfigured() || !isFlagEnabled("jobQueues")) return null;
  if (queues.has(name)) return queues.get(name)!;
  const connection = getRedis();
  if (!connection) return null;
  const q = new Queue(name, {
    connection: connection as unknown as ConstructorParameters<typeof Queue>[1]["connection"],
    prefix: bullPrefix(),
    defaultJobOptions: {
      removeOnComplete: { age: 3_600, count: 1_000 },
      removeOnFail: { age: 86_400, count: 5_000 },
    },
  });
  queues.set(name, q);
  return q;
}

const RETRY_POLICY: Record<string, JobsOptions> = {
  dispatch: { attempts: 3, backoff: { type: "exponential", delay: 1_000 } },
  notifications: { attempts: 5, backoff: { type: "exponential", delay: 2_000 } },
  settlements: { attempts: 1 }, // no auto-retry — manual review
  surge: { attempts: 2, backoff: { type: "fixed", delay: 5_000 } },
  analytics: { attempts: 3, backoff: { type: "exponential", delay: 1_000 } },
  "flights:holdexpiry": { attempts: 1 },
};

function policyFor(name: QueueName): JobsOptions {
  if (name.startsWith("dispatch:")) return RETRY_POLICY.dispatch;
  return RETRY_POLICY[name] ?? {};
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

export async function addJob<T>(
  name: QueueName,
  data: T,
  options: JobsOptions = {},
): Promise<string | null> {
  const q = ensureQueue(name);
  if (!q) return null;
  const merged: JobsOptions = { ...policyFor(name), ...options };
  const job = await q.add(name, data, merged);
  return job.id ?? null;
}

export function processQueue<T>(
  name: QueueName,
  processor: Processor<T>,
  concurrency = 10,
): Worker | null {
  if (!isRedisConfigured() || !isFlagEnabled("jobQueues")) return null;
  if (workers.has(name)) return workers.get(name)!;
  const connection = getRedis();
  if (!connection) return null;
  const w = new Worker<T>(name, processor, {
    connection: connection as unknown as ConstructorParameters<typeof Worker>[2]["connection"],
    prefix: bullPrefix(),
    concurrency,
  });
  w.on("failed", (job, err) => {
    // eslint-disable-next-line no-console
    console.error(`[bullmq:${name}] job ${job?.id} failed:`, err.message);
  });
  workers.set(name, w);
  return w;
}

export async function getQueueStats(name: QueueName): Promise<{
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
} | null> {
  const q = ensureQueue(name);
  if (!q) return null;
  const counts = await q.getJobCounts("waiting", "active", "completed", "failed", "delayed");
  return {
    waiting: counts.waiting ?? 0,
    active: counts.active ?? 0,
    completed: counts.completed ?? 0,
    failed: counts.failed ?? 0,
    delayed: counts.delayed ?? 0,
  };
}

export async function retryFailed(name: QueueName, max = 100): Promise<number> {
  const q = ensureQueue(name);
  if (!q) return 0;
  const failed = await q.getJobs(["failed"], 0, max - 1);
  let retried = 0;
  for (const job of failed) {
    try {
      await job.retry();
      retried++;
    } catch {
      /* skip */
    }
  }
  return retried;
}

export async function clearCompleted(name: QueueName, olderThanHours = 24): Promise<number> {
  const q = ensureQueue(name);
  if (!q) return 0;
  const ms = olderThanHours * 3_600_000;
  return q.clean(ms, 1_000, "completed");
}

// ─────────────────────────────────────────────────────────────────────────────
// Convenience producers
// ─────────────────────────────────────────────────────────────────────────────

export const Queues = {
  dispatch: {
    add: (vertical: string, zoneId: string, job: DispatchJob, opts?: JobsOptions) =>
      addJob(`dispatch:${vertical}:${zoneId}` as QueueName, job, opts),
  },
  notifications: {
    add: (job: NotificationJob, opts?: JobsOptions) => addJob("notifications", job, opts),
  },
  settlements: {
    add: (job: SettlementJob, opts?: JobsOptions) => addJob("settlements", job, opts),
  },
  surge: {
    add: (job: SurgeJob, opts?: JobsOptions) => addJob("surge", job, opts),
  },
  analytics: {
    add: (job: AnalyticsJob, opts?: JobsOptions) => addJob("analytics", job, opts),
  },
  flightHoldExpiry: {
    add: (job: FlightHoldExpiryJob, expiresAt: number, opts?: JobsOptions) =>
      addJob("flights:holdexpiry", job, { ...opts, delay: Math.max(0, expiresAt - Date.now()) }),
  },
};

export async function closeAllQueues(): Promise<void> {
  for (const w of workers.values()) await w.close().catch(() => undefined);
  for (const e of queueEvents.values()) await e.close().catch(() => undefined);
  for (const q of queues.values()) await q.close().catch(() => undefined);
  workers.clear();
  queueEvents.clear();
  queues.clear();
}
