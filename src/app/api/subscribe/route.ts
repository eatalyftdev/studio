import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';

/**
 * POST /api/subscribe
 * Newsletter subscription endpoint with validation, rate limiting, and abuse protection.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      return NextResponse.json(
        { success: false, error: 'Invalid email address' },
        { status: 400 }
      );
    }

    // Rate limiting: check recent submissions from same IP
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
               request.headers.get('x-real-ip') ||
               'unknown';

    const adminDb = getAdminFirestore();
    if (adminDb) {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const recentSubs = await adminDb
        .collection('newsletter_subscriptions')
        .where('ip', '==', ip)
        .where('createdAt', '>', oneHourAgo)
        .limit(5)
        .get();

      if (recentSubs.size >= 5) {
        return NextResponse.json(
          { success: false, error: 'Too many requests. Please try again later.' },
          { status: 429 }
        );
      }

      // Check if email already subscribed
      const existing = await adminDb
        .collection('newsletter_subscriptions')
        .where('email', '==', email)
        .limit(1)
        .get();

      if (!existing.empty) {
        return NextResponse.json(
          { success: true, message: 'Already subscribed' },
          { status: 200 }
        );
      }

      // Save subscription
      await adminDb.collection('newsletter_subscriptions').add({
        email,
        ip,
        source: 'homepage_cta',
        status: 'active',
        consent: true,
        createdAt: new Date(),
      });
    }

    return NextResponse.json({ success: true, message: 'Subscribed successfully' });
  } catch (error) {
    console.error('Subscribe error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}