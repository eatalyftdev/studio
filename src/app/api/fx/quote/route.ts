/**
 * POST /api/fx/quote — Public signed conversion quote.
 *
 * Body: { from: "USD", to: "XAF", amountMinor: 10000, idempotencyKey?, quoteId? }
 * Returns a strict-20s HMAC-signed quote (see src/lib/fx/quotes.ts).
 * When a `quoteId` is supplied and that quote is missing or expired, the route
 * responds `409 QUOTE_EXPIRED` with a freshly priced `newQuote` so clients can
 * retry once with current rates. No auth, IP rate-limited. Amounts are
 * integer minor units.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit } from '@/lib/api-auth';
import { FxQuoteError, getSignedQuote, loadQuoteById } from '@/lib/fx/quotes';
import type { FxQuoteErrorCode } from '@/lib/fx/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const QuoteBody = z.object({
  from: z.string().min(3).max(3),
  to: z.string().min(3).max(3),
  amountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  idempotencyKey: z.string().min(8).max(128).optional(),
  quoteId: z.string().min(8).max(128).optional(),
});

const ERROR_STATUS: Record<FxQuoteErrorCode, number> = {
  UNKNOWN_CURRENCY: 400,
  INVALID_AMOUNT: 400,
  STALE_RATES: 503,
  RATE_UNAVAILABLE: 503,
  BELOW_MINIMUM: 422,
  LIMIT_EXCEEDED: 422,
  QUOTE_EXPIRED: 409,
  QUOTE_NOT_CONFIGURED: 500,
};

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/fx/quote', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  let body: z.infer<typeof QuoteBody>;
  try {
    body = QuoteBody.parse(await request.json());
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { from, to, amountMinor, idempotencyKey?, quoteId? }.' }, { status: 400 });
  }

  try {
    if (body.quoteId) {
      const prior = await loadQuoteById(body.quoteId);
      if (prior && new Date(prior.expiresAt).getTime() > Date.now()) {
        return NextResponse.json({ quote: prior });
      }
      const newQuote = await getSignedQuote(body);
      return NextResponse.json(
        { error: 'QUOTE_EXPIRED', message: 'Quote expired; retry with newQuote.', newQuote },
        { status: 409 },
      );
    }
    const quote = await getSignedQuote(body);
    return NextResponse.json({ quote });
  } catch (err) {
    if (err instanceof FxQuoteError) {
      return NextResponse.json({ error: err.code, message: err.message }, { status: ERROR_STATUS[err.code] });
    }
    return NextResponse.json({ error: 'QUOTE_FAILED', message: 'Could not price this conversion.' }, { status: 500 });
  }
}
