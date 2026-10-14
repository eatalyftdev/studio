/**
 * EataLyft KYC — Didit adapter (Phase 1).
 *
 * Implements KycProvider against the live v3 API (see KYC-INTEGRATION.md):
 *   POST https://verification.didit.me/v3/session/  (x-api-key)
 *   GET  https://verification.didit.me/v3/session/{id}/decision/
 * Webhooks: X-Signature-V2 (canonical JSON, recommended) → X-Signature
 * (raw bytes) → X-Signature-Simple (envelope only; caller MUST re-fetch
 * the decision before acting on Simple-verified events).
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  KycCheckFlags,
  KycCreateSessionInput,
  KycDecision,
  KycProvider,
  KycSessionInfo,
  KycWebhookEnvelope,
} from '../types';
import { mapProviderStatus } from '../types';

export const DIDIT_API_BASE = 'https://verification.didit.me';
const FETCH_TIMEOUT_MS = 10_000;
export const WEBHOOK_TOLERANCE_SEC = 300;

async function diditFetch(apiKey: string, path: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(`${DIDIT_API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Canonical JSON for V2, per https://docs.didit.me/integration/webhooks:
 * keys sorted RECURSIVELY, compact separators, Unicode preserved
 * (ensure_ascii=False). Whole-valued floats serialize short in JS
 * (JSON.stringify(1.0) === "1"), matching the docs' shorten step.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortDeep(value));
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value !== null && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>).sort().reduce<Record<string, unknown>>((acc, k) => {
      acc[k] = sortDeep((value as Record<string, unknown>)[k]);
      return acc;
    }, {});
  }
  return value;
}

function hmacHex(secret: string, data: string): string {
  return createHmac('sha256', secret).update(data, 'utf8').digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export function isFreshTimestamp(ts: number, toleranceSec = WEBHOOK_TOLERANCE_SEC): boolean {
  if (!Number.isFinite(ts) || ts <= 0) return false;
  return Math.abs(Date.now() / 1000 - ts) <= toleranceSec;
}

function header(headers: Record<string, string | null>, name: string): string {
  return (headers[name] ?? headers[name.toLowerCase()] ?? '').trim();
}

function flag(v: unknown): boolean | null {
  if (v === true || v === 'pass' || v === 'passed' || v === 'approved') return true;
  if (v === false || v === 'fail' || v === 'failed' || v === 'declined') return false;
  return null;
}

/** First PASS/FAIL-ish value found across V3 plural feature arrays. */
function scanFeatures(decision: Record<string, unknown>, keys: string[]): boolean | null {
  for (const key of keys) {
    const arr = decision[key];
    if (!Array.isArray(arr)) continue;
    for (const item of arr as Array<Record<string, unknown>>) {
      const f = flag(item.status ?? item.result ?? item.verdict);
      if (f !== null) return f;
      for (const sub of ['checks', 'items', 'results'] as const) {
        const inner = item[sub];
        if (Array.isArray(inner)) {
          for (const s of inner as Array<Record<string, unknown>>) {
            const g = flag(s.status ?? s.result ?? s.verdict);
            if (g !== null) return g;
          }
        }
      }
    }
  }
  return null;
}

function firstString(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null;
}

export const diditProvider: KycProvider = {
  id: 'didit',
  label: 'Didit identity verification',

  async createSession(apiKey: string, input: KycCreateSessionInput): Promise<KycSessionInfo> {
    const body: Record<string, unknown> = {
      workflow_id: input.workflowId,
      vendor_data: input.vendorData,
    };
    if (input.callback) body.callback = input.callback;
    if (input.metadata) body.metadata = input.metadata;
    if (input.sandboxScenario) body.sandbox_scenario = input.sandboxScenario;
    const res = await diditFetch(apiKey, '/v3/session/', { method: 'POST', body: JSON.stringify(body), cache: 'no-store' });
    if (res.status === 401) throw new Error('DIDIT_UNAUTHORIZED');
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`DIDIT_SESSION_FAILED: ${res.status} ${text.slice(0, 200)}`);
    }
    const j = (await res.json()) as Record<string, unknown>;
    // Docs field is `url` (marketing pages say `session_url` — accept both).
    const url = firstString(j.url) ?? firstString(j.session_url);
    const sessionId = firstString(j.session_id);
    if (!url || !sessionId) throw new Error('DIDIT_BAD_RESPONSE');
    return { providerSessionId: sessionId, url, providerStatus: String(j.status ?? 'Not Started') };
  },

  async getDecision(apiKey: string, sessionId: string): Promise<KycDecision> {
    const res = await diditFetch(apiKey, `/v3/session/${encodeURIComponent(sessionId)}/decision/`, { cache: 'no-store' });
    // Decision endpoint surfaces auth failures as 403 (docs), not 401.
    if (res.status === 401 || res.status === 403) throw new Error('DIDIT_UNAUTHORIZED');
    if (res.status === 404) throw new Error('DIDIT_SESSION_NOT_FOUND');
    if (!res.ok) throw new Error(`DIDIT_DECISION_FAILED: ${res.status}`);
    const j = (await res.json()) as Record<string, unknown>;
    const providerStatus = String(j.status ?? '');
    const decision = (j.decision ?? j) as Record<string, unknown>;
    const personal = (decision.personal ?? decision.identity ?? {}) as Record<string, unknown>;
    const doc = (decision.document ?? (Array.isArray(decision.id_verifications) ? decision.id_verifications[0] : {}) ?? {}) as Record<string, unknown>;
    const flags: KycCheckFlags = {
      livenessPass: scanFeatures(decision, ['liveness_checks', 'liveness']),
      faceMatchPass: scanFeatures(decision, ['face_matches', 'face_match']),
      ipCheckPass: scanFeatures(decision, ['ip_analysis', 'device_checks']),
      amlPass: scanFeatures(decision, ['aml_screenings', 'aml']),
      addressPass: scanFeatures(decision, ['proof_of_address_checks', 'proof_of_address']),
    };
    return {
      ...flags,
      providerStatus,
      internalStatus: mapProviderStatus(providerStatus),
      documentType: firstString(doc.document_type ?? doc.type),
      issuingCountry: firstString(doc.issuing_country ?? doc.country),
      fullName: firstString(personal.full_name ?? personal.fullName),
      dob: firstString(personal.date_of_birth ?? personal.dob),
      rejectReasonCode: firstString(decision.decision_reason_code ?? decision.reason_code),
    };
  },

  parseWebhook(body: unknown): KycWebhookEnvelope {
    if (!body || typeof body !== 'object') throw new Error('WEBHOOK_BAD_BODY');
    const b = body as Record<string, unknown>;
    const eventId = firstString(b.event_id);
    const sessionId = firstString(b.session_id);
    const status = firstString(b.status);
    const webhookType = firstString(b.webhook_type);
    if (!eventId || !sessionId || !status || !webhookType) throw new Error('WEBHOOK_BAD_ENVELOPE');
    const ts = Number(b.timestamp ?? b.created_at);
    const env = b.environment === 'production' ? 'production' : 'sandbox';
    return {
      eventId,
      sessionId,
      status,
      webhookType,
      timestamp: Number.isFinite(ts) ? ts : 0,
      environment: env,
      workflowId: firstString(b.workflow_id),
      vendorData: firstString(b.vendor_data),
      sandboxScenario: typeof b.sandbox_scenario === 'string' ? (b.sandbox_scenario as string) : null,
      hasDecision: typeof b.decision === 'object' && b.decision !== null,
      raw: b,
    };
  },

  verifySignature(rawBody: string, headers: Record<string, string | null>, secret: string): { valid: boolean; method: 'v2' | 'raw' | 'simple' | null } {
    const v2 = header(headers, 'x-signature-v2');
    const raw = header(headers, 'x-signature');
    const simple = header(headers, 'x-signature-simple');
    const tsHeader = header(headers, 'x-timestamp');
    if (!secret) return { valid: false, method: null };

    // V2: canonical JSON (recommended).
    if (v2) {
      try {
        const parsed = JSON.parse(rawBody) as Record<string, unknown>;
        if (safeEqualHex(v2.toLowerCase(), hmacHex(secret, canonicalJson(parsed)).toLowerCase())) {
          return { valid: true, method: 'v2' };
        }
      } catch {
        // fall through
      }
    }
    // Raw bytes (exact, pre-parse).
    if (raw && safeEqualHex(raw.toLowerCase(), hmacHex(secret, rawBody).toLowerCase())) {
      return { valid: true, method: 'raw' };
    }
    // Simple: envelope-only "{timestamp}:{session_id}:{status}:{webhook_type}".
    if (simple && tsHeader) {
      try {
        const parsed = JSON.parse(rawBody) as Record<string, unknown>;
        const material = [tsHeader, String(parsed.session_id ?? ''), String(parsed.status ?? ''), String(parsed.webhook_type ?? '')].join(':');
        if (safeEqualHex(simple.toLowerCase(), hmacHex(secret, material).toLowerCase())) {
          return { valid: true, method: 'simple' };
        }
      } catch {
        // fall through
      }
    }
    return { valid: false, method: null };
  },

  mapStatus: (raw: unknown) => mapProviderStatus(raw),
};
