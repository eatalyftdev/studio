/**
 * @fileOverview Post-response background work for route handlers.
 *
 * On Vercel a serverless function is frozen as soon as the response is
 * returned. Work started with a bare detached promise (`fn().catch(() => {})`)
 * is therefore frozen mid-flight and may only resume on a *later* request to
 * the same instance — so an email "sent from" a `GET /api/notifications` or
 * the log line pointing at a `HEAD /api/health`. `runInBackground` registers
 * the task with the platform (`after()` from `next/server`) so it runs to
 * completion after the response, while the function is still alive.
 *
 * Rules:
 *  - Only for best-effort side effects (email, push, WhatsApp, CRM mirror).
 *  - Never for anything the caller's response depends on — `await` that.
 *  - `GET`/`HEAD` handlers must not call this to trigger *sends* (no side
 *    effects on read paths); only writes/notifications belong here.
 */

import { after } from 'next/server';
import { logger } from '@/lib/server-logger';

export type BackgroundTask = () => unknown;

/**
 * Register `task` to run after the response has been sent. The task is always
 * awaited by the platform and its rejection is logged, never surfaced to the
 * client. Falls back to a detached promise when called outside a request scope
 * (scripts, tests) so behaviour stays predictable.
 */
export function runInBackground(task: BackgroundTask, label = 'background'): void {
  const run = () => {
    Promise.resolve()
      .then(task)
      .catch((err) => {
        logger.warn(`[${label}] background task failed`, {
          extra: { error: err instanceof Error ? err.message : String(err) },
        });
      });
  };

  try {
    after(run);
  } catch {
    // No request store (e.g. invoked from a script/test): run detached.
    run();
  }
}
