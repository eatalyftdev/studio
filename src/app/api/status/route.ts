import { NextResponse } from 'next/server';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

function getAdminFirestore() {
    if (!getApps().length) {
        initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY!)) });
    }
    return getFirestore();
}

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
    try {
        const db = getAdminFirestore();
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
            { overallStatus: 'unknown', error: 'Unable to fetch status data.' },
            { status: 500 }
        );
    }
}
