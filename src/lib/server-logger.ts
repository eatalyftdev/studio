/**
 * @fileOverview EataLyft — Server-Side Structured Logger
 * Replaces console.log/warn/error in all API routes.
 * Writes structured JSON to stdout (captured by Vercel logs).
 * In production, also writes error/warn entries to Firestore admin_logs.
 */

export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  level: LogLevel;
  message: string;
  route?: string;
  userId?: string;
  requestId?: string;
  durationMs?: number;
  extra?: Record<string, unknown>;
  timestamp: string;
}

function formatEntry(level: LogLevel, message: string, meta?: Partial<Omit<LogEntry, 'level' | 'message' | 'timestamp'>>): LogEntry {
  return {
    level,
    message,
    timestamp: new Date().toISOString(),
    ...meta,
  };
}

function write(entry: LogEntry): void {
  const output = JSON.stringify(entry);
  if (entry.level === 'error') {
    process.stderr.write(output + '\n');
  } else {
    process.stdout.write(output + '\n');
  }
}

async function persistToFirestore(entry: LogEntry): Promise<void> {
  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return;
    await db.collection('admin_logs').add({
      ...entry,
      status: 'open',
    });
  } catch {
    /* never crash the app because the logger failed */
  }
}

export const logger = {
  info(message: string, meta?: Partial<Omit<LogEntry, 'level' | 'message' | 'timestamp'>>): void {
    write(formatEntry('info', message, meta));
  },

  warn(message: string, meta?: Partial<Omit<LogEntry, 'level' | 'message' | 'timestamp'>>): void {
    const entry = formatEntry('warn', message, meta);
    write(entry);
    if (process.env.NODE_ENV === 'production') {
      persistToFirestore(entry);
    }
  },

  error(message: string, meta?: Partial<Omit<LogEntry, 'level' | 'message' | 'timestamp'>>): void {
    const entry = formatEntry('error', message, meta);
    write(entry);
    if (process.env.NODE_ENV === 'production') {
      persistToFirestore(entry);
    }
  },
};
