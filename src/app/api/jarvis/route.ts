/**
 * @fileOverview EataLyft × Jarvis — Server-Side Proxy
 *
 * All Jarvis API calls from the browser are routed through here so that
 * JARVIS_SERVICE_KEY is never exposed to the client.
 *
 * POST /api/jarvis
 * Body: { action: string, payload?: unknown }
 */

import { NextRequest, NextResponse } from 'next/server';
import { jarvis } from '@/lib/jarvis';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as { action: string; payload?: unknown };
    const { action, payload } = body;

    switch (action) {
      case 'ping': {
        const ok = await jarvis.ping();
        return NextResponse.json({ ok });
      }

      case 'connect': {
        const result = await jarvis.connect();
        return NextResponse.json(result);
      }

      case 'job': {
        const result = await jarvis.submitJob(payload as Parameters<typeof jarvis.submitJob>[0]);
        return NextResponse.json(result);
      }

      case 'message': {
        const { to, message } = payload as { to: string; message: string };
        const result = await jarvis.sendMessage(to, message);
        return NextResponse.json(result);
      }

      case 'alert': {
        const { alert_type, user_phone, data } = payload as {
          alert_type: string;
          user_phone: string;
          data?: Record<string, unknown>;
        };
        const result = await jarvis.pushAlert(alert_type, user_phone, data ?? {});
        return NextResponse.json(result);
      }

      case 'complete': {
        const { prompt, system, maxTokens } = payload as {
          prompt: string;
          system?: string;
          maxTokens?: number;
        };
        const text = await jarvis.complete(prompt, { system, maxTokens });
        return NextResponse.json({ output: text });
      }

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Jarvis proxy error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
