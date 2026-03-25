import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';

export const runtime = "nodejs";
export const dynamic = 'force-dynamic';

/**
 * @fileOverview Privileged Food Mission Fetch Node.
 * Uses Admin SDK to retrieve vendor-specific manifests.
 * Synchronized with the Railway backend architecture.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const vendorId = searchParams.get('vendorId');

    if (!vendorId) {
      return NextResponse.json({ error: "Missing identity node (vendorId)." }, { status: 400 });
    }

    const db = getDb();
    
    console.log(`[Food API] Fetching manifest for Hub: ${vendorId}`);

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

  } catch (error) {
    console.error('Operation failed:', (error as Error).message);
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
