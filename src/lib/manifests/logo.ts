/**
 * Agency logo upload validation (ITEM 2). PURE helpers, unit-tested.
 *
 * Rules: PNG or JPEG only (SVG is rejected by content, to keep scriptable
 * markup out of the rendered header), maximum 1 MB, and the type is decided
 * by the file's magic bytes — never by filename extension or the browser's
 * declared MIME string, both of which a client fully controls.
 */

export const LOGO_MAX_BYTES = 1 * 1024 * 1024; // 1 MB
export const LOGO_MAX_DIMENSION = 512;

export type SniffedImageType = 'png' | 'jpeg' | 'svg' | 'webp' | 'gif' | 'pdf' | 'unknown';

function startsWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i += 1) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

/** Detect the real image type from magic bytes (SVG by its leading markup). */
export function sniffImageType(bytes: Uint8Array): SniffedImageType {
  if (!bytes || bytes.length < 4) return 'unknown';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return 'gif';
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return 'webp';
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return 'pdf';
  // SVG: optional BOM/whitespace then '<' (e.g. '<svg' or '<?xml ... <svg').
  const head = new TextDecoder('utf-8', { fatal: false })
    .decode(bytes.subarray(0, 512))
    .replace(/^\uFEFF/, '')
    .replace(/^\s+/, '');
  if (head.startsWith('<')) return 'svg';
  return 'unknown';
}

export interface LogoValidation {
  ok: boolean;
  detected: SniffedImageType;
  reason?: 'EMPTY' | 'TOO_LARGE' | 'UNSUPPORTED_TYPE' | 'SVG_REJECTED';
}

/**
 * Validate an uploaded logo buffer. `declaredType` is accepted only so the
 * caller can log the mismatch; it never decides the result.
 */
export function validateLogoUpload(bytes: Uint8Array | null | undefined, maxBytes = LOGO_MAX_BYTES): LogoValidation {
  if (!bytes || bytes.length === 0) return { ok: false, detected: 'unknown', reason: 'EMPTY' };
  if (bytes.length > maxBytes) return { ok: false, detected: 'unknown', reason: 'TOO_LARGE' };
  const detected = sniffImageType(bytes);
  if (detected === 'svg') return { ok: false, detected, reason: 'SVG_REJECTED' };
  if (detected !== 'png' && detected !== 'jpeg') return { ok: false, detected, reason: 'UNSUPPORTED_TYPE' };
  return { ok: true, detected };
}

/** Initials badge fallback (brand red is applied by the caller). */
export function initialsBadge(name: string, max = 2): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EA';
  const letters = parts.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '');
  return letters.join('').slice(0, max) || 'EA';
}
