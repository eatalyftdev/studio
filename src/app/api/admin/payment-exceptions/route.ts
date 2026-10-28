/**
 * EataLyft PayCore — Admin Payment Exceptions
 * Admin exception system for flagging financial discrepancies.
 * Per SPEC #21: Flag amount mismatch, unknown provider transaction,
 *   missing webhook, duplicate webhook, ledger mismatch, wallet mismatch,
 *   payout timeout, provider status mismatch, unknown external reference.
 * Status: OPEN, INVESTIGATING, RESOLVED, IGNORED with audit history.
 */

import { NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { logServerError } from '@/lib/error-logger';
import { Query, DocumentData } from 'firebase-admin/firestore';

export async function handler(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action');

    const db = getDb();

    switch (action) {
      case 'list': {
        const status = searchParams.get('status');
        const category = searchParams.get('category');

        let query: Query<DocumentData, DocumentData> = db.collection('reconciliation_exceptions');

        if (status) {
          query = query.where('status', '==', status);
        }
        if (category) {
          query = query.where('category', '==', category);
        }

        query = query.orderBy('created_at', 'desc');

        const snap = await query.limit(50).get();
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
      }

      case 'resolve': {
        const { id } = await request.json();

        if (!id) {
          return NextResponse.json(
            { error: 'Exception ID required', status: 'validation_error' },
            { status: 400 }
          );
        }

        await db.collection('reconciliation_exceptions').doc(id).update({
          status: 'RESOLVED',
          resolvedAt: new Date(),
        });

        return NextResponse.json({ success: true }, { status: 200 });
      }

      case 'create': {
        const { category, description, metadata } = await request.json();

        if (!category || !description) {
          return NextResponse.json(
            { error: 'Category and description required', status: 'validation_error' },
            { status: 400 }
          );
        }

        const runId = `recon-${Date.now()}`;

        await db.collection('reconciliation_exceptions').add({
          runId,
          category,
          description,
          status: 'OPEN',
          metadata,
          createdAt: new Date(),
        });

        // Also create a reconciliation run record
        await db.collection('reconciliation_runs').add({
          runId,
          timestamp: new Date(),
          piDiscrepanciesCount: 0,
          payoutDiscrepanciesCount: 0,
          ledgerDiscrepanciesCount: 0,
          allCleared: false,
        });

        return NextResponse.json(
          { success: true, runId },
          { status: 201 }
        );
      }

      default: {
        return NextResponse.json(
          { error: 'Invalid action. Use: list, resolve, or create', status: 'validation_error' },
          { status: 400 }
        );
      }
    }
  } catch (error) {
    logServerError({ title: 'admin_payment_exceptions', userMessage: (error as Error).message, rawError: (error as Error).message });
    return NextResponse.json(
      { error: 'Internal admin error', status: 'failed' },
      { status: 500 }
    );
  }
}