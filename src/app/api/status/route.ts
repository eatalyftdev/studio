import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
    try {
        const { getDb } = await import('@/ai/firebase');
        const db = getDb();
        const snap = await db.doc('system/settings/health_checks/services').get();
        const config = snap.data() as { services?: Record<string, any>; updatedAt?: any } | undefined;

        const services = config?.services ?? {};
        const lastUpdated = config?.updatedAt?.toDate?.()?.toISOString() ?? null;

        const summary = {
            total: Object.keys(services).length,
            healthy: Object.values(services).filter((s: any) => s.status === 'healthy').length,
            degraded: Object.values(services).filter((s: any) => s.status === 'degraded').length,
            down: Object.values(services).filter((s: any) => s.status === 'down').length,
            unknown: Object.values(services).filter(
                (s: any) => !s.status || s.status === 'unknown'
            ).length,
        };

        const overallStatus =
            summary.down > 0
                ? 'majorOutage'
                : summary.degraded > 0
                ? 'partialOutage'
                : summary.unknown === summary.total
                ? 'unknown'
                : 'operational';

        return NextResponse.json(
            { overallStatus, summary, services, lastUpdated },
            {
                headers: {
                    'Cache-Control': 'public, max-age=30, stale-while-revalidate=60',
                },
            }
        );
    } catch (err: any) {
        return NextResponse.json(
            {
                overallStatus: 'unknown',
                summary: { total: 0, healthy: 0, degraded: 0, down: 0, unknown: 0 },
                services: {},
                lastUpdated: null,
                error: 'Unable to fetch status data.',
            },
            {
                status: 200,
                headers: {
                    'Cache-Control': 'no-store',
                },
            }
        );
    }
}
