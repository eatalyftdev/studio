/**
 * Bounded retries with exponential backoff for flaky network / Firebase / Supabase calls.
 */
export async function withRetries<T>(
  label: string,
  fn: () => Promise<T>,
  opts?: { max?: number; baseMs?: number }
): Promise<T> {
  const max = opts?.max ?? 3;
  let delay = opts?.baseMs ?? 400;
  let lastErr: unknown;
  for (let attempt = 1; attempt <= max; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (attempt >= max) break;
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 2, 8_000);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`${label}: ${String(lastErr)}`);
}
