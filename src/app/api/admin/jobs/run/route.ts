import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth }             from '@/lib/api-auth';
import { getFirestore, Timestamp }   from 'firebase-admin/firestore';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { logger }                    from '@/lib/server-logger';
import { sendText }                  from '@/lib/meta-whatsapp';

function getAdminFirestore() {
  if (!getApps().length) {
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY!)) });
  }
  return getFirestore();
}

type JobResult = { processed: number; message: string; details?: any };

/* ── Job: cancel stale rides ─────────────────────────────────────────────── */

async function runCancelStaleRides(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const cutoff = Timestamp.fromDate(new Date(Date.now() - 30 * 60 * 1000));
  const snap = await db.collection('rides')
    .where('status', 'in', ['searching', 'requested'])
    .where('createdAt', '<', cutoff)
    .limit(50)
    .get();

  const batch = db.batch();
  snap.docs.forEach(d => {
    batch.update(d.ref, { status: 'cancelled', cancellationReason: 'Auto-cancelled: no driver found', updatedAt: Timestamp.now() });
  });
  if (!snap.empty) await batch.commit();
  return { processed: snap.size, message: `Auto-cancelled ${snap.size} stale ride(s) older than 30 minutes.` };
}

/* ── Job: cancel stale food orders ──────────────────────────────────────── */

async function runCancelStaleFoodOrders(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const cutoff = Timestamp.fromDate(new Date(Date.now() - 60 * 60 * 1000));
  const snap = await db.collection('foodOrders')
    .where('status', 'in', ['pending', 'awaiting_vendor'])
    .where('createdAt', '<', cutoff)
    .limit(50)
    .get();

  const batch = db.batch();
  snap.docs.forEach(d => {
    batch.update(d.ref, {
      status: 'cancelled',
      cancellationReason: 'Auto-cancelled: vendor unresponsive',
      updatedAt: Timestamp.now(),
    });
  });
  if (!snap.empty) await batch.commit();
  return { processed: snap.size, message: `Auto-cancelled ${snap.size} stale food order(s) older than 60 minutes.` };
}

/* ── Job: sync driver availability ──────────────────────────────────────── */

async function runSyncDriverAvailability(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const cutoff = Timestamp.fromDate(new Date(Date.now() - 15 * 60 * 1000));
  const snap = await db.collection('drivers')
    .where('isOnline', '==', true)
    .where('lastHeartbeat', '<', cutoff)
    .limit(100)
    .get();

  const batch = db.batch();
  snap.docs.forEach(d => {
    batch.update(d.ref, { isOnline: false, onlineStatus: 'offline', updatedAt: Timestamp.now() });
  });
  if (!snap.empty) await batch.commit();
  return { processed: snap.size, message: `Marked ${snap.size} driver(s) offline due to missing heartbeat (15+ min).` };
}

/* ── Job: reconcile payments ─────────────────────────────────────────────── */

async function runReconcilePayments(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const cutoff = Timestamp.fromDate(new Date(Date.now() - 24 * 60 * 60 * 1000));
  const snap = await db.collection('transactions')
    .where('status', '==', 'pending')
    .where('createdAt', '<', cutoff)
    .limit(50)
    .get();

  const batch = db.batch();
  snap.docs.forEach(d => {
    batch.update(d.ref, {
      status: 'failed',
      failureReason: 'Auto-reconciled: payment pending for over 24 hours',
      resolvedAt: Timestamp.now(),
    });
  });
  if (!snap.empty) await batch.commit();
  return { processed: snap.size, message: `Reconciled ${snap.size} stale pending transaction(s) older than 24 hours.` };
}

/* ── Job: notification dispatch queue ───────────────────────────────────── */

async function runNotificationQueue(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const now = Timestamp.now();
  const snap = await db.collection('scheduled_notifications')
    .where('status', '==', 'pending')
    .where('scheduledAt', '<=', now)
    .limit(20)
    .get();

  const batch = db.batch();
  snap.docs.forEach(d => {
    batch.update(d.ref, { status: 'dispatched', dispatchedAt: now });
  });
  if (!snap.empty) await batch.commit();
  return { processed: snap.size, message: `Dispatched ${snap.size} scheduled notification(s).` };
}

/* ── Job: WA broadcast scheduler ────────────────────────────────────────── */

const WA_COLLECTION_MAP: Record<string, string> = {
  riders:          'riders',
  drivers:         'drivers',
  delivery_agents: 'delivery_agents',
  vendors:         'vendors',
  handymen:        'handymen',
};
const WA_ALL_COLS = Object.values(WA_COLLECTION_MAP);

async function resolveWaPhones(
  audience: string,
  csvNumbers: string[],
  db: FirebaseFirestore.Firestore,
): Promise<string[]> {
  if (audience === 'csv') {
    return csvNumbers
      .filter(n => /^237[2-9]\d{8}$/.test(n.trim()))
      .map(n => n.trim());
  }
  const cols = audience === 'all'
    ? WA_ALL_COLS
    : [WA_COLLECTION_MAP[audience]].filter(Boolean);

  const phones: Set<string> = new Set();
  for (const col of cols) {
    try {
      const snap = await db.collection(col)
        .where('status', '==', 'active')
        .select('phone')
        .limit(10_000)
        .get();
      snap.forEach(doc => {
        const phone = doc.data()?.phone as string | undefined;
        if (phone && /^237[2-9]\d{8}$/.test(phone)) phones.add(phone);
      });
    } catch { /* skip unavailable collection */ }
  }
  return Array.from(phones);
}

async function runWaBroadcastScheduler(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const now = Timestamp.now();

  const snap = await db.collection('wa_campaigns')
    .where('status', '==', 'scheduled')
    .where('scheduledAt', '<=', now)
    .limit(10)
    .get();

  if (snap.empty) {
    return { processed: 0, message: 'No scheduled WA broadcasts are due.' };
  }

  let processed = 0;
  const details: string[] = [];

  for (const campaignDoc of snap.docs) {
    const data     = campaignDoc.data();
    const audience     = data.audience    as string;
    const csvNumbers   = (data.csvNumbers as string[]) || [];
    const message      = data.message     as string;
    const campaignName = data.campaignName as string;

    try {
      await campaignDoc.ref.update({ status: 'sending', updatedAt: Timestamp.now() });

      const phones = await resolveWaPhones(audience, csvNumbers, db);
      let sent = 0, failed = 0;

      const BATCH    = 10;
      const DELAY_MS = 200;

      for (let i = 0; i < phones.length; i += BATCH) {
        const chunk = phones.slice(i, i + BATCH);
        await Promise.all(chunk.map(async phone => {
          const result = await sendText(phone, message);
          if (result.success) sent++;
          else failed++;
        }));
        if (i + BATCH < phones.length) {
          await new Promise(r => setTimeout(r, DELAY_MS));
        }
      }

      await campaignDoc.ref.update({
        sent,
        failed,
        total:     phones.length,
        status:    'sent',
        sentAt:    Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      details.push(`"${campaignName}": ${sent}/${phones.length} sent`);
      processed++;
    } catch (err: any) {
      await campaignDoc.ref.update({
        status:    'failed',
        error:     err.message,
        updatedAt: Timestamp.now(),
      });
      details.push(`"${campaignName}": FAILED — ${err.message}`);
    }
  }

  return {
    processed,
    message:  `Dispatched ${processed} scheduled WA broadcast(s).`,
    details,
  };
}

/* ── Job registry ────────────────────────────────────────────────────────── */

const JOB_RUNNERS: Record<string, (db: FirebaseFirestore.Firestore) => Promise<JobResult>> = {
  'cancel-stale-rides':       runCancelStaleRides,
  'cancel-stale-food':        runCancelStaleFoodOrders,
  'sync-driver-availability': runSyncDriverAvailability,
  'reconcile-payments':       runReconcilePayments,
  'notification-queue':       runNotificationQueue,
  'wa-broadcast-scheduler':   runWaBroadcastScheduler,
};

/* ── Route handler ───────────────────────────────────────────────────────── */

export const POST = withAdminAuth(async (req: NextRequest, _res, context) => {
  const body = await req.json();
  const { jobId } = body;

  if (!jobId || typeof jobId !== 'string') {
    return NextResponse.json({ error: 'jobId is required' }, { status: 400 });
  }

  const runner = JOB_RUNNERS[jobId];
  if (!runner) {
    return NextResponse.json({ error: `Unknown job: ${jobId}` }, { status: 404 });
  }

  const db      = getAdminFirestore();
  const jobRef  = db.collection('system').doc('settings').collection('cron_jobs').doc(jobId);
  const execRef = jobRef.collection('executions').doc();

  const startTime   = Date.now();
  const executionId = execRef.id;

  await execRef.set({
    startedAt:   Timestamp.now(),
    status:      'running',
    triggeredBy: context?.uid || 'system',
  });

  try {
    const result   = await runner(db);
    const duration = Date.now() - startTime;

    await execRef.update({ status: 'success', endedAt: Timestamp.now(), duration, result });
    await jobRef.update({
      lastRun:      Timestamp.now(),
      lastStatus:   'success',
      lastDuration: duration,
      lastResult:   result.message,
    });

    logger.info(`Job ${jobId} completed: ${result.message}`, {
      extra: { jobId, executionId, processed: result.processed, duration, adminUid: context?.uid },
    });

    return NextResponse.json({ success: true, executionId, result, duration });
  } catch (err: any) {
    const duration = Date.now() - startTime;
    await execRef.update({ status: 'failed', endedAt: Timestamp.now(), duration, error: err.message });
    await jobRef.update({
      lastRun:      Timestamp.now(),
      lastStatus:   'failed',
      lastDuration: duration,
      lastResult:   err.message,
    });

    logger.error(`Job ${jobId} failed: ${err.message}`, {
      extra: { jobId, executionId, duration, adminUid: context?.uid },
    });

    return NextResponse.json({ error: err.message, executionId }, { status: 500 });
  }
}, 'settings');
