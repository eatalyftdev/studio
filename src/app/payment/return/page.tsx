'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * Hosted-checkout return page (Notch Pay `callback`).
 * NEVER trusts query params — polls Firestore `payments/{trxID}` (via
 * GET /api/transactions/[reference]) until terminal, then links onward.
 */
function ReturnInner() {
  const params = useSearchParams();
  const trxID = params.get('trxID') || params.get('reference') || '';
  const [status, setStatus] = useState<'pending' | 'processing' | 'success' | 'failed' | 'review'>('pending');

  useEffect(() => {
    if (!trxID) return;
    let stop = false;
    let count = 0;
    const poll = async () => {
      try {
        const res = await fetch(`/api/transactions/${encodeURIComponent(trxID)}`);
        const j = await res.json().catch(() => ({}));
        const s = String(j?.status || 'processing').toLowerCase();
        if (!stop && ['success', 'failed', 'review'].includes(s)) {
          setStatus(s as 'success' | 'failed' | 'review');
          return;
        }
        if (!stop) setStatus('processing');
      } catch { if (!stop) setStatus('processing'); }
      count += 1;
      if (!stop && count < 60) setTimeout(poll, 3000);
    };
    poll();
    return () => { stop = true; };
  }, [trxID]);

  return (
    <main style={{ padding: 24, maxWidth: 520, margin: '0 auto', fontFamily: 'system-ui' }}>
      <h1>Payment {status === 'success' ? 'confirmed' : status === 'failed' ? 'failed' : status === 'review' ? 'under review' : 'processing'}</h1>
      <p style={{ opacity: 0.7 }}>Reference: {trxID || '—'}</p>
      {status === 'success' && <p>Your payment was confirmed. You can safely close this page.</p>}
      {status === 'failed' && <p>The payment did not complete. Please try again.</p>}
      {status === 'review' && <p>Your payment is under manual review. Support will contact you.</p>}
      {(status === 'pending' || status === 'processing') && <p>Waiting for confirmation… do not close this page.</p>}
      <a href="/profile/wallet">Back to wallet</a>
    </main>
  );
}

export default function PaymentReturnPage() {
  return (
    <Suspense>
      <ReturnInner />
    </Suspense>
  );
}
