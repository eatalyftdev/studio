import { NextRequest, NextResponse } from 'next/server';
import { bootstrapSuperAdminAction } from '@/app/admin/admin-actions';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


/**
 * POST /api/admin/bootstrap
 * One-time super-admin provisioning. Protected by ADMIN_BOOTSTRAP_SECRET env var.
 * This endpoint is intentionally pre-auth (no admin user exists yet),
 * so it uses a shared secret instead of a JWT.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.ADMIN_BOOTSTRAP_SECRET;
  const provided = req.headers.get('x-bootstrap-secret') || (await req.json().catch(() => ({}))).secret;

  if (!secret || provided !== secret) {
    logger.warn('[Bootstrap] Unauthorized bootstrap attempt', {
      route: '/api/admin/bootstrap',
      extra: { ip: req.headers.get('x-forwarded-for') ?? 'unknown' },
    });
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Invalid bootstrap secret.' }, { status: 403 });
  }

  const result = await bootstrapSuperAdminAction();
  if (result.success) {
    logger.info('[Bootstrap] Super admin provisioned successfully', { route: '/api/admin/bootstrap' });
    return NextResponse.json({ success: true, message: 'Super admin bootstrapped successfully.' });
  }

  logger.error('[Bootstrap] Provisioning failed', {
    route: '/api/admin/bootstrap',
    extra: { error: (result as { error?: string }).error },
  });
  return NextResponse.json({ success: false, error: (result as { error?: string }).error }, { status: 500 });
}
