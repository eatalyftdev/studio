import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { logger } from '@/lib/server-logger';

function getAdminFirestore() {
  if (!getApps().length) {
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY!)) });
  }
  return getFirestore();
}

type JobResult = { processed: number; message: string; details?: any };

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

async function runCancelStaleFoodOrders(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const cutoff = Timestamp.fromDate(new Date(Date.now() - 60 * 60 * 1000));
  const snap = await db.collection('foodOrders')
    .where('status', 'in', ['pending', 'awaiting_vendor'])
    .where('createdAt', '<', cutoff)
    .limit(50)
    .get();

  const batch = db.batch();
  snap.docs.forEach(d => {
    batch.update(d.ref, { status: 'cancelled', cancellationReason: 'Auto-cancelled: vendor unresponsive', updatedAt: Timestamp.now() });
  });
  if (!snap.empty) await batch.commit();
  return { processed: snap.size, message: `Auto-cancelled ${snap.size} stale food order(s) older than 60 minutes.` };
}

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

const JOB_RUNNERS: Record<string, (db: FirebaseFirestore.Firestore) => Promise<JobResult>> = {
  'cancel-stale-rides': runCancelStaleRides,
  'cancel-stale-food': runCancelStaleFoodOrders,
  'sync-driver-availability': runSyncDriverAvailability,
  'reconcile-payments': runReconcilePayments,
  'notification-queue': runNotificationQueue,
};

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

  const db = getAdminFirestore();
  const jobRef = db.collection('system').doc('settings').collection('cron_jobs').doc(jobId);
  const execRef = jobRef.collection('executions').doc();

  const startTime = Date.now();
  const executionId = execRef.id;

  await execRef.set({ startedAt: Timestamp.now(), status: 'running', triggeredBy: context?.uid || 'system' });

  try {
    const result = await runner(db);
    const duration = Date.now() - startTime;

    await execRef.update({ status: 'success', endedAt: Timestamp.now(), duration, result });
    await jobRef.update({ lastRun: Timestamp.now(), lastStatus: 'success', lastDuration: duration, lastResult: result.message });

    await logger.info('cron_job_run', `Job ${jobId} completed: ${result.message}`, {
      jobId, executionId, processed: result.processed, duration, adminUid: context?.uid,
    });

    return NextResponse.json({ success: true, executionId, result, duration });
  } catch (err: any) {
    const duration = Date.now() - startTime;
    await execRef.update({ status: 'failed', endedAt: Timestamp.now(), duration, error: err.message });
    await jobRef.update({ lastRun: Timestamp.now(), lastStatus: 'failed', lastDuration: duration, lastResult: err.message });

    await logger.error('cron_job_error', `Job ${jobId} failed: ${err.message}`, {
      jobId, executionId, duration, adminUid: context?.uid,
    });

    return NextResponse.json({ error: err.message, executionId }, { status: 500 });
  }
}, 'settings');
