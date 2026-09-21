/**
 * mobile/shared/logger.ts — structured, secret-safe logging (Phase 6).
 * Levels mirror the web server-logger. Values that look like tokens/keys
 * are redacted before they ever reach the console or Sentry breadcrumbs.
 */
import { Platform } from 'react-native';

type Level = 'debug' | 'info' | 'warn' | 'error';

const SECRET_HINT = /(token|secret|password|otp|code|authorization|cookie)/i;

function redact(value: unknown, key = ''): unknown {
  if (typeof value === 'string') {
    if (SECRET_HINT.test(key)) return '[redacted]';
    if (/^[A-Za-z0-9-_]{20,}$/.test(value) && /\d/.test(value)) return '[redacted?]';
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (Array.isArray(value)) return value.map((v) => redact(v, key));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, redact(v, k)]));
  }
  return value;
}

function emit(level: Level, tag: string, message: string, extra?: Record<string, unknown>): void {
  const line = JSON.stringify({
    level,
    tag,
    message,
    extra: extra ? redact(extra) : undefined,
    platform: Platform.OS,
    ts: new Date().toISOString(),
  });
  if (level === 'error') {
    // eslint-disable-next-line no-console
    console.error(line);
  } else if (level === 'warn') {
    // eslint-disable-next-line no-console
    console.warn(line);
  } else if (__DEV__) {
    // eslint-disable-next-line no-console
    console.log(line);
  }
  try {
    const { addBreadcrumb } = require('./sentry') as { addBreadcrumb?: (b: Record<string, unknown>) => void };
    addBreadcrumb?.({ level, tag, message });
  } catch {
    // sentry optional
  }
}

export const logger = {
  debug: (tag: string, message: string, extra?: Record<string, unknown>) => emit('debug', tag, message, extra),
  info: (tag: string, message: string, extra?: Record<string, unknown>) => emit('info', tag, message, extra),
  warn: (tag: string, message: string, extra?: Record<string, unknown>) => emit('warn', tag, message, extra),
  error: (tag: string, message: string, extra?: Record<string, unknown>) => emit('error', tag, message, extra),
};
