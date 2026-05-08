import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { verifyToken } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';
import { notifyHandymanConfirmed } from '@/lib/whatsapp/triggers/handyman';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ error: 'DATABASE_OFFLINE', message: 'Service temporarily unavailable.' }, { status: 503 });
  }

  try {
    const body = await request.json();
    const {
      handymanId,
      category,
      description,
      address,
      scheduledAt,
      estimatedCost,
      paymentMethod,
      publicId,
      subtotal,
      taxAmount,
      taxRate,
      deliveryFee,
      discountAmount,
      amount,
      fee,
      totalAmount,
      paymentStatus,
      promoId,
    } = body;

    if (!handymanId || !category || !address) {
      return NextResponse.json({ error: 'MISSING_FIELDS', message: 'handymanId, category, and address are required.' }, { status: 400 });
    }

    // Fetch user + handyman profiles for notification data
    const [userSnap, handymanSnap] = await Promise.all([
      db.collection('users').doc(userId).get(),
      db.collection('handymen').doc(handymanId).get(),
    ]);

    const u = userSnap.data() || {};
    const h = handymanSnap.data() || {};

    const customerName = `${u.firstName || 'Customer'} ${u.lastName || ''}`.trim();
    const technicianName = `${h.firstName || 'Technician'} ${h.lastName || ''}`.trim();

    const scheduledDate = scheduledAt ? new Date(scheduledAt) : new Date();

    // Create handyman job document
    const jobRef = db.collection('handyman_jobs').doc();
    await jobRef.set({
      id: jobRef.id,
      publicId: publicId || jobRef.id,
      userId,
      handymanId,
      category,
      description: description || '',
      address,
      scheduledAt: Timestamp.fromDate(scheduledDate),
      status: 'requested',
      estimatedCost: estimatedCost || amount || 0,
      paymentMethod: paymentMethod || 'momo',
      paymentStatus: paymentStatus || 'pending',
      // commonData fields
      subtotal: subtotal || 0,
      taxAmount: taxAmount || 0,
      taxRate: taxRate || 0,
      deliveryFee: deliveryFee || 0,
      discountAmount: discountAmount || 0,
      amount: amount || 0,
      fee: fee || 0,
      totalAmount: totalAmount || 0,
      promoId: promoId || null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    logger.info('[Handyman/Create] Job created', {
      route: '/api/services/handyman/create',
      userId,
      extra: { jobId: jobRef.id, handymanId, category },
    });

    // WhatsApp confirmation — fire-and-forget
    if (u.phone || u.phoneNumber) {
      notifyHandymanConfirmed({
        id: jobRef.id,
        customer: { name: customerName, phone: u.phone || u.phoneNumber || '' },
        serviceType: category,
        technician: {
          name: technicianName,
          phone: h.phone || h.phoneNumber || '',
        },
        scheduledDate: scheduledDate.toLocaleDateString('en-GB', { dateStyle: 'medium' }),
        scheduledTime: scheduledDate.toLocaleTimeString('en-GB', { timeStyle: 'short' }),
        serviceAddress: address,
        estimatedCost: `XAF ${Number(estimatedCost || amount || 0).toLocaleString()}`,
      }).catch(err =>
        logger.warn('[Handyman/Create] WhatsApp trigger failed', { extra: { error: err.message } }),
      );
    }

    return NextResponse.json({ success: true, id: jobRef.id });

  } catch (error) {
    logger.error('[Handyman/Create] Job creation failed', {
      route: '/api/services/handyman/create',
      userId,
      extra: { error: (error as Error).message },
    });
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' }, { status: 500 });
  }
}
