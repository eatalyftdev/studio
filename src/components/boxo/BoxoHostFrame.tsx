'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/firebase';

/**
 * Web/PWA Boxo host frame.
 *
 * Exchanges the signed-in user's Firebase ID token for miniapp-scoped Boxo
 * tokens via `POST /api/boxo/connect` (validates the appId against the server
 * registry), then hosts the in-app services shell in an iframe and bridges
 * Boxo `postMessage` payment events to the host order APIs:
 * `POST /api/boxo/order-intents` → wallet confirm via
 * `POST /api/boxo/order-payments/{id}/confirm`.
 */

export interface BoxoHostFrameProps {
  appId: string;
}

type HostStatus = 'connecting' | 'ready' | 'unauthenticated' | 'error';

async function authedFetch(auth: { currentUser: { getIdToken: () => Promise<string> } | null }, path: string, init: RequestInit = {}) {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  if (!token) throw new Error('AUTHENTICATION_REQUIRED');
  const res = await fetch(path, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) throw new Error(typeof body?.message === 'string' ? body.message : `HTTP_${res.status}`);
  return body;
}

export function BoxoHostFrame({ appId }: BoxoHostFrameProps) {
  const auth = useAuth();
  const [status, setStatus] = useState<HostStatus>('connecting');
  const [message, setMessage] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const connect = useCallback(async () => {
    setStatus('connecting');
    setMessage(null);
    try {
      if (!auth.currentUser) {
        setStatus('unauthenticated');
        return;
      }
      await authedFetch(auth, '/api/boxo/connect', {
        method: 'POST',
        body: JSON.stringify({ app_id: appId }),
      });
      setStatus('ready');
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Could not connect to this service.');
    }
  }, [auth, appId]);

  useEffect(() => {
    void connect();
  }, [connect]);

  // postMessage bridge: forward miniapp payment requests to host order APIs.
  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { handler?: string; params?: Record<string, unknown> } | null;
      if (!data || data.handler !== 'payment_request') return;
      const params = data.params ?? {};
      const amount = typeof params.amount === 'number' ? params.amount : Number(params.amount ?? 0);
      const currency = typeof params.currency === 'string' ? params.currency : 'XAF';
      const miniappOrderId = typeof params.orderId === 'string' ? params.orderId : `web_${Date.now()}`;
      try {
        const intent = await authedFetch(auth, '/api/boxo/order-intents', {
          method: 'POST',
          body: JSON.stringify({ kind: 'boxo_payment', amount, currency, miniappOrderId }),
        });
        const orderPaymentId = typeof intent?.id === 'string' ? intent.id : null;
        if (orderPaymentId) {
          await authedFetch(auth, `/api/boxo/order-payments/${encodeURIComponent(orderPaymentId)}/confirm`, {
            method: 'POST',
            body: JSON.stringify({ status: 'paid' }),
          });
        }
        iframeRef.current?.contentWindow?.postMessage(
          { handler: 'payment_result', params: { orderId: miniappOrderId, status: 'paid' } },
          window.location.origin,
        );
      } catch {
        iframeRef.current?.contentWindow?.postMessage(
          { handler: 'payment_result', params: { orderId: miniappOrderId, status: 'failed' } },
          window.location.origin,
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [auth]);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <Link href="/services" className="text-sm font-semibold hover:underline">
          ← All services
        </Link>
        <span className="text-xs uppercase tracking-wide text-muted-foreground">Boxo mini-app</span>
      </header>

      {status === 'connecting' && (
        <p className="px-4 py-10 text-center text-sm text-muted-foreground">Connecting securely…</p>
      )}

      {status === 'unauthenticated' && (
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="text-xl font-bold">Sign in to continue</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Boxo services are linked to your EataLyft wallet. Sign in, then reopen this service.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-block rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
          >
            Sign in
          </Link>
        </div>
      )}

      {status === 'error' && (
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="text-xl font-bold">Service unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">{message ?? 'This mini-app is not currently configured.'}</p>
          <button
            type="button"
            onClick={() => void connect()}
            className="mt-6 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground"
          >
            Try again
          </button>
        </div>
      )}

      {status === 'ready' && (
        <iframe
          ref={iframeRef}
          title="Boxo mini-app"
          src={`/services/app?appId=${encodeURIComponent(appId)}`}
          className="min-h-0 flex-1 border-0"
          sandbox="allow-scripts allow-same-origin allow-popups"
        />
      )}
    </div>
  );
}
