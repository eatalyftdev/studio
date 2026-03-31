/**
 * @fileOverview EataLyft — Zod Request Validation Utility
 * Provides a type-safe helper that parses and validates JSON request bodies.
 * Returns parsed data on success or a formatted 400 NextResponse on failure.
 */

import { NextRequest, NextResponse } from 'next/server';
import { z, ZodSchema, ZodError } from 'zod';

export { z };

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; response: NextResponse };

/**
 * Parse and validate the JSON body of a NextRequest against a Zod schema.
 * Usage:
 *   const result = await validateBody(req, z.object({ email: z.string().email() }));
 *   if (!result.success) return result.response;
 *   const { email } = result.data;
 */
export async function validateBody<T>(
  request: NextRequest,
  schema: ZodSchema<T>
): Promise<ValidationResult<T>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      success: false,
      response: NextResponse.json(
        { error: 'INVALID_BODY', message: 'Request body must be valid JSON.' },
        { status: 400 }
      ),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issues = (parsed.error as ZodError).issues.map((i) => ({
      field: i.path.join('.'),
      message: i.message,
    }));
    return {
      success: false,
      response: NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Invalid request payload.', issues },
        { status: 400 }
      ),
    };
  }

  return { success: true, data: parsed.data };
}

/**
 * Sanitize a string — strips leading/trailing whitespace and removes
 * dangerous HTML characters to prevent XSS in stored/reflected data.
 */
export function sanitizeString(input: string): string {
  return input
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Sanitize all string values in a plain object (shallow).
 */
export function sanitizeObject<T extends Record<string, unknown>>(obj: T): T {
  const result = { ...obj };
  for (const key of Object.keys(result)) {
    if (typeof result[key] === 'string') {
      (result as Record<string, unknown>)[key] = sanitizeString(result[key] as string);
    }
  }
  return result;
}

/* ── Common reusable schemas ─────────────────────────────────────────────── */

export const EmailSchema = z.string().email('Must be a valid email address').max(320);
export const PhoneSchema = z.string().min(8).max(20).regex(/^\+?[0-9\s\-()]+$/, 'Invalid phone number');
export const UidSchema   = z.string().min(10).max(128).regex(/^[a-zA-Z0-9_-]+$/);
export const UrlSchema   = z.string().url().max(2048);
export const AmountSchema = z.number().positive('Amount must be positive').max(10_000_000);
