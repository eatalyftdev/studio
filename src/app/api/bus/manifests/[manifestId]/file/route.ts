import { NextRequest, NextResponse } from 'next/server';
import { getClientIp, serverRateLimit } from '@/lib/api-auth';
import { manifestsEnabled } from '@/lib/manifests/flag';
import { loadManifestPdf, verifyManifestPdfToken } from '@/lib/manifests/store';
import { isValidId } from '@/lib/manifests/validate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const noStore = { 'Cache-Control': 'private, no-store' };

/**
 * GET /api/bus/manifests/[manifestId]/file?t=<token> — streams the stored PDF.
 * The token is minted by `/pdf` after session auth + authorization and expires
 * in 120s, so `window.open` works without an Authorization header.
 */
export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ manifestId: string }> },
) {
  if (!manifestsEnabled()) {
    return NextResponse.json({ error: 'MANIFESTS_DISABLED' }, { status: 403, headers: noStore });
  }
  const ip = getClientIp(request);
  if (!serverRateLimit(ip, 'manifest-file', 60, 60_000).allowed) {
    return NextResponse.json({ error: 'MANIFEST_RATE_LIMITED' }, { status: 429, headers: noStore });
  }
  const { manifestId } = await ctx.params;
  if (!isValidId(manifestId)) {
    return NextResponse.json({ error: 'MANIFEST_BAD_REQUEST' }, { status: 400, headers: noStore });
  }
  if (!verifyManifestPdfToken(manifestId, request.nextUrl.searchParams.get('t'))) {
    return NextResponse.json({ error: 'MANIFEST_FORBIDDEN' }, { status: 403, headers: noStore });
  }
  try {
    const bytes = await loadManifestPdf(manifestId);
    if (!bytes) {
      return NextResponse.json({ error: 'MANIFEST_PDF_MISSING' }, { status: 404, headers: noStore });
    }
    return new NextResponse(bytes as unknown as BodyInit, {
      headers: {
        ...noStore,
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="manifest-${manifestId}.pdf"`,
        'Content-Length': String(bytes.length),
      },
    });
  } catch {
    return NextResponse.json({ error: 'MANIFEST_PDF_READ_FAILED' }, { status: 500, headers: noStore });
  }
}
