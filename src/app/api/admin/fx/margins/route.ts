/**
 * POST /api/admin/fx/margins — Create/replace an FX margin row (admin).
 *
 * Body: { base?: string|null, quote?: string|null, spreadPercent, fixedFeeMinor,
 *         minQuoteMinor?, maxQuoteMinor? }. Omit base+quote (or null) for the
 * global default row.
 *
 * Auth: `fx_margins:manage` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth } from '@/lib/api-auth';
import { saveMargin } from '@/lib/fx/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MarginBody = z.object({
  base: z.string().length(3).nullable().optional(),
  quote: z.string().length(3).nullable().optional(),
  spreadPercent: z.number().min(0).max(100),
  fixedFeeMinor: z.number().int().min(0),
  minQuoteMinor: z.number().int().min(0).nullable().optional(),
  maxQuoteMinor: z.number().int().min(0).nullable().optional(),
});

export const POST = withAdminAuth(async (request: NextRequest, auth) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected margin JSON.' }, { status: 400 });
  }
  const parsed = MarginBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { base?, quote?, spreadPercent 0–100, fixedFeeMinor int≥0, min/maxQuoteMinor? }.' }, { status: 400 });
  }
  const b = parsed.data;
  const base = b.base?.toUpperCase() ?? null;
  const quote = b.quote?.toUpperCase() ?? null;
  if ((base === null) !== (quote === null)) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'base and quote must both be set (pair) or both null (global).' }, { status: 400 });
  }
  try {
    await saveMargin({
      base,
      quote,
      spreadPercent: b.spreadPercent,
      fixedFeeMinor: b.fixedFeeMinor,
      minQuoteMinor: b.minQuoteMinor ?? null,
      maxQuoteMinor: b.maxQuoteMinor ?? null,
      actor: auth.uid,
    });
    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json(
      { error: 'MARGIN_FAILED', message: (err as Error)?.message ?? 'Could not save margin.' },
      { status: 400 },
    );
  }
}, 'fx_margins:manage');
