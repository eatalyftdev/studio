/**
 * POST /api/admin/fx/override — Publish a manual rate override (admin).
 *
 * Body: { base, quote, rate, reason? }. Overrides are immune to engine
 * refreshes until replaced. BEAC pegs can be re-asserted here too.
 *
 * Auth: `rates:override` permission.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdminAuth } from '@/lib/api-auth';
import { writeManualOverride } from '@/lib/fx/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const OverrideBody = z.object({
  base: z.string().length(3),
  quote: z.string().length(3),
  rate: z.number().positive().finite(),
  reason: z.string().max(280).optional(),
});

export const POST = withAdminAuth(async (request: NextRequest, auth) => {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { base, quote, rate, reason? }.' }, { status: 400 });
  }
  const parsed = OverrideBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { base, quote (3-letter), rate (positive), reason? }.' }, { status: 400 });
  }
  try {
    const point = await writeManualOverride({ ...parsed.data, actor: auth.uid });
    return NextResponse.json({ success: true, override: point });
  } catch (err) {
    return NextResponse.json(
      { error: 'OVERRIDE_FAILED', message: (err as Error)?.message ?? 'Could not publish override.' },
      { status: 400 },
    );
  }
}, 'rates:override');
