import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';
import { logger } from '@/lib/server-logger';
import type { AuthContext } from '@/lib/api-auth';
import { FieldValue } from 'firebase-admin/firestore';

type JobResult = { processed: number; message: string };

async function runCancelStaleRides(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const cutoffMs = Date.now() - 30 * 60 * 1000;
  const cutoff = new Date(cutoffMs);
  const snap = await db.collection('rides')
    .where('status', 'in', ['searching', 'requested'])
    .where('createdAt', '<', cutoff)
    .limit(50)
    .get();

  if (!snap.empty) {
    const batch = db.batch();
    snap.docs.forEach(d => batch.update(d.ref, {
      status: 'cancelled',
      cancellationReason: 'Auto-cancelled: no driver found within 30 minutes',
      updatedAt: FieldValue.serverTimestamp(),
    }));
    await batch.commit();
  }
  return { processed: snap.size, message: `Auto-cancelled ${snap.size} stale ride(s) older than 30 min.` };
}

async function runCancelStaleFoodOrders(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const cutoff = new Date(Date.now() - 60 * 60 * 1000);
  const snap = await db.collection('foodOrders')
    .where('status', 'in', ['pending', 'awaiting_vendor'])
    .where('createdAt', '<', cutoff)
    .limit(50)
    .get();

  if (!snap.empty) {
    const batch = db.batch();
    snap.docs.forEach(d => batch.update(d.ref, {
      status: 'cancelled',
      cancellationReason: 'Auto-cancelled: vendor unresponsive for 60+ minutes',
      updatedAt: FieldValue.serverTimestamp(),
    }));
    await batch.commit();
  }
  return { processed: snap.size, message: `Auto-cancelled ${snap.size} stale food order(s) older than 60 min.` };
}

async function runSyncDriverAvailability(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const cutoff = new Date(Date.now() - 15 * 60 * 1000);
  const snap = await db.collection('drivers')
    .where('isOnline', '==', true)
    .where('lastHeartbeat', '<', cutoff)
    .limit(100)
    .get();

  if (!snap.empty) {
    const batch = db.batch();
    snap.docs.forEach(d => batch.update(d.ref, {
      isOnline: false,
      onlineStatus: 'offline',
      updatedAt: FieldValue.serverTimestamp(),
    }));
    await batch.commit();
  }
  return { processed: snap.size, message: `Marked ${snap.size} driver(s) offline — heartbeat missing 15+ min.` };
}

async function runReconcilePayments(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const snap = await db.collection('transactions')
    .where('status', '==', 'pending')
    .where('createdAt', '<', cutoff)
    .limit(50)
    .get();

  if (!snap.empty) {
    const batch = db.batch();
    snap.docs.forEach(d => batch.update(d.ref, {
      status: 'failed',
      failureReason: 'Auto-reconciled: pending for over 24 hours',
      resolvedAt: FieldValue.serverTimestamp(),
    }));
    await batch.commit();
  }
  return { processed: snap.size, message: `Reconciled ${snap.size} stale pending transaction(s).` };
}

async function runNotificationQueue(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const now = new Date();
  const snap = await db.collection('scheduled_notifications')
    .where('status', '==', 'pending')
    .where('scheduledAt', '<=', now)
    .limit(20)
    .get();

  if (!snap.empty) {
    const batch = db.batch();
    snap.docs.forEach(d => batch.update(d.ref, {
      status: 'dispatched',
      dispatchedAt: FieldValue.serverTimestamp(),
    }));
    await batch.commit();
  }
  return { processed: snap.size, message: `Dispatched ${snap.size} scheduled notification(s).` };
}

async function runWaBroadcastScheduler(db: FirebaseFirestore.Firestore): Promise<JobResult> {
  const now = new Date();
  const snap = await db.collection('wa_campaigns')
    .where('status', '==', 'scheduled')
    .where('scheduledAt', '<=', now)
    .limit(5)
    .get();

  if (!snap.empty) {
    const batch = db.batch();
    snap.docs.forEach(d => batch.update(d.ref, {
      status: 'processing',
      startedAt: FieldValue.serverTimestamp(),
    }));
    await batch.commit();
  }
  return { processed: snap.size, message: `Queued ${snap.size} WhatsApp broadcast campaign(s) for processing.` };
}

const JOB_RUNNERS: Record<string, (db: FirebaseFirestore.Firestore) => Promise<JobResult>> = {
  'cancel-stale-rides': runCancelStaleRides,
  'cancel-stale-food': runCancelStaleFoodOrders,
  'sync-driver-availability': runSyncDriverAvailability,
  'reconcile-payments': runReconcilePayments,
  'notification-queue': runNotificationQueue,
  'wa-broadcast-scheduler': runWaBroadcastScheduler,
};

export const POST = withAdminAuth(async (req: NextRequest, auth: AuthContext) => {
  if (!isAdminConfigured()) {
    return NextResponse.json({ error: 'Firebase Admin not configured' }, { status: 503 });
  }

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
  if (!db) {
    return NextResponse.json({ error: 'Firestore not initialized' }, { status: 503 });
  }
  const jobRef = db
    .collection('system').doc('settings')
    .collection('cron_jobs').doc(jobId);
  const execRef = jobRef.collection('executions').doc();
  const executionId = execRef.id;
  const startTime = Date.now();

  await execRef.set({
    startedAt: FieldValue.serverTimestamp(),
    status: 'running',
    triggeredBy: auth.uid,
  });

  try {
    const result = await runner(db);
    const duration = Date.now() - startTime;

    await Promise.all([
      execRef.update({ status: 'success', endedAt: FieldValue.serverTimestamp(), duration, result }),
      jobRef.set({
        lastRun: FieldValue.serverTimestamp(),
        lastStatus: 'success',
        lastDuration: duration,
        lastResult: result.message,
      }, { merge: true }),
    ]);

    await logger.info(`cron_job_run: Job ${jobId} completed: ${result.message}`, {
      extra: { jobId, executionId, processed: result.processed, duration, adminUid: auth.uid },
    });

    return NextResponse.json({ success: true, executionId, result, duration });
  } catch (err: any) {
    const duration = Date.now() - startTime;

    await Promise.all([
      execRef.update({ status: 'failed', endedAt: FieldValue.serverTimestamp(), duration, error: err.message }),
      jobRef.set({
        lastRun: FieldValue.serverTimestamp(),
        lastStatus: 'failed',
        lastDuration: duration,
        lastResult: err.message,
      }, { merge: true }),
    ]);

    await logger.error(`cron_job_error: Job ${jobId} failed: ${err.message}`, {
      extra: { jobId, executionId, duration, adminUid: auth.uid },
    });

    return NextResponse.json({ error: err.message, executionId }, { status: 500 });
  }
}, 'settings');
