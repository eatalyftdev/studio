import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { verifyToken } from '@/lib/api-auth';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Privileged Food Mission Fetch Node.
 * Uses Admin SDK to retrieve vendor-specific manifests.
 * Synchronized with the Railway backend architecture.
 */
export async function GET(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;

  try {
    const { searchParams } = new URL(request.url);
    const vendorId = searchParams.get('vendorId');

    if (!vendorId) {
      return NextResponse.json({ error: 'MISSING_VENDOR_ID', message: 'vendorId is required.' }, { status: 400 });
    }

    const db = getDb();

    const ordersSnap = await db.collection('food_orders')
        .where('vendorId', '==', vendorId)
        .orderBy('orderDate', 'desc')
        .limit(100)
        .get();

    const orders = ordersSnap.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        // Normalize dates for JSON serialization
        orderDate: doc.data().orderDate?.toDate?.() || new Date(),
        updatedAt: doc.data().updatedAt?.toDate?.() || new Date(),
    }));

    return NextResponse.json({ 
        success: true, 
        count: orders.length,
        orders 
    });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' }, { status: 500 });
  }
}
