/**
 * EataLyft PayCore — Reconciliation Engine (partial)
 * Admin endpoint to check reconciliation status.
 */

import { NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { logServerError } from '@/lib/error-logger';
import { Query, DocumentData } from 'firebase-admin/firestore';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const runId = searchParams.get('runId');
    const category = searchParams.get('category');
    const statusFilter = searchParams.get('status');

    const db = getDb();

    let exceptionQuery: Query<DocumentData, DocumentData> = db.collection('reconciliation_exceptions');

    if (category) {
      exceptionQuery = exceptionQuery.where('category', '==', category);
    }
    if (statusFilter) {
      exceptionQuery = exceptionQuery.where('status', '==', statusFilter);
    }
    if (runId) {
      exceptionQuery = exceptionQuery.where('runId', '==', runId);
    }

    const snap = await exceptionQuery.orderBy('created_at', 'desc').limit(50).get();

    const exceptions = snap.docs.map(doc => ({
      id: doc.id,
      runId: doc.data().runId,
      category: doc.data().category,
      documentId: doc.data().documentId,
      description: doc.data().description,
      status: doc.data().status,
      createdAt: doc.data().created_at?.toDate?.()?.toISOString() || doc.data().created_at,
    }));

    return NextResponse.json(exceptions, { status: 200 });
  } catch (error) {
    logServerError({ title: 'get_reconciliation_exceptions', userMessage: (error as Error).message, rawError: (error as Error).message });
    return NextResponse.json(
      { error: 'Internal reconciliation error', status: 'failed' },
      { status: 500 }
    );
  }
}