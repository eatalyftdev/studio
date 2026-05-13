/**
 * @fileOverview EataLyft × Jarvis — JarvisService
 *
 * Server-side singleton for communicating with the Jarvis FastAPI backend.
 * All methods that require auth use JARVIS_SERVICE_KEY (never exposed to browser).
 *
 * Singleton `jarvis` is exported for use in Route Handlers and Server Actions.
 */

const JARVIS_URL = process.env.JARVIS_URL || process.env.NEXT_PUBLIC_JARVIS_URL || '';
const JARVIS_KEY = process.env.JARVIS_SERVICE_KEY || '';

export interface JarvisJob {
  job_type: string;
  payload?: Record<string, unknown>;
  user_phone?: string;
  callback_url?: string;
}

export interface JarvisJobResult {
  job_id: string;
  status: 'queued' | 'completed' | 'error';
  job_type: string;
  queued_at: number;
  output?: string;
}

export interface JarvisConnectionResult {
  connected: boolean;
  status: 'ok' | 'degraded' | 'error';
  services: {
    redis: string;
    database: string;
    ai: string;
    whatsapp: string;
  };
  capabilities: string[];
  version: string;
}

export class JarvisService {
  private base: string;
  private key: string;

  constructor(base = JARVIS_URL, key = JARVIS_KEY) {
    this.base = base.replace(/\/+$/, '');
    this.key = key;
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.key}`,
      'Content-Type': 'application/json',
    };
  }

  /** Returns true if the Jarvis URL env var is configured. */
  isConfigured(): boolean {
    return this.base.length > 0 && this.key.length > 0;
  }

  /** Public — no auth. Returns true if Jarvis is reachable. */
  async ping(): Promise<boolean> {
    if (!this.base) return false;
    try {
      const res = await fetch(`${this.base}/api/v1/ping`, { cache: 'no-store' });
      const data = await res.json();
      return data?.jarvis === 'ok';
    } catch {
      return false;
    }
  }

  /** Full handshake — returns services health + all capabilities. */
  async connect(): Promise<JarvisConnectionResult> {
    if (!this.base) throw new Error('JARVIS_URL is not configured.');
    const res = await fetch(`${this.base}/api/v1/connect`, {
      method: 'POST',
      headers: this.headers(),
      cache: 'no-store',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as Record<string, unknown>)?.detail?.toString() || `Jarvis connect failed: ${res.status}`);
    }
    return res.json();
  }

  /** Submit an async job — returns immediately with a job_id. */
  async submitJob(job: JarvisJob): Promise<JarvisJobResult> {
    if (!this.base) throw new Error('JARVIS_URL is not configured.');
    const res = await fetch(`${this.base}/api/v1/job`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(job),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as Record<string, unknown>)?.detail?.toString() || `Job submission failed: ${res.status}`);
    }
    return res.json();
  }

  /** Send a WhatsApp message to a user (E.164 phone number). */
  async sendMessage(to: string, message: string): Promise<JarvisJobResult> {
    if (!this.base) throw new Error('JARVIS_URL is not configured.');
    const res = await fetch(`${this.base}/api/v1/message`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ to, message }),
    });
    if (!res.ok) throw new Error(`Message send failed: ${res.status}`);
    return res.json();
  }

  /** Push a named alert to a user's WhatsApp. */
  async pushAlert(
    alertType: string,
    userPhone: string,
    data: Record<string, unknown> = {}
  ): Promise<JarvisJobResult> {
    if (!this.base) throw new Error('JARVIS_URL is not configured.');
    const res = await fetch(`${this.base}/api/v1/alert`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ alert_type: alertType, user_phone: userPhone, data }),
    });
    if (!res.ok) throw new Error(`Alert push failed: ${res.status}`);
    return res.json();
  }

  /** Run an AI completion and return the text response. */
  async complete(
    prompt: string,
    options: { system?: string; maxTokens?: number } = {}
  ): Promise<string> {
    const job = await this.submitJob({
      job_type: 'ai.complete',
      payload: {
        prompt,
        system: options.system ?? 'You are JARVIS, an AI assistant for EATALYFT.',
        max_tokens: options.maxTokens ?? 512,
      },
    });
    return job.output ?? '';
  }
}

/** Singleton for server-side use in Route Handlers / Server Actions. */
export const jarvis = new JarvisService();
