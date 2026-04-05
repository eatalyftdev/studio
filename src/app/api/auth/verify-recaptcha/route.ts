import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


export async function POST(req: NextRequest) {
  try {
    const { token, action } = await req.json();
    if (!token) {
      // No token means recaptcha wasn't loaded — allow through
      return NextResponse.json({ success: true, score: 1.0, skipped: true });
    }

    // Read secret key from Firestore admin (admin-only readable)
    let secretKey = process.env.RECAPTCHA_SECRET_KEY || '';
    try {
      const db = getDb();
      if (db) {
        const snap = await db.doc('system/settings/security/private').get();
        if (snap.exists) {
          const data = snap.data();
          secretKey = data?.recaptchaSecretKey || secretKey;
        }
      }
    } catch { /* fall back to env var */ }

    if (!secretKey) {
      // No secret configured — skip verification and allow through
      return NextResponse.json({ success: true, score: 1.0, skipped: true });
    }

    let data: any = {};
    try {
      const response = await fetch(
        `https://www.google.com/recaptcha/api/siteverify?secret=${secretKey}&response=${token}`,
        { method: 'POST' }
      );
      data = await response.json();
    } catch {
      // Network error reaching Google — allow through rather than blocking legit users
      return NextResponse.json({ success: true, score: 1.0, skipped: true });
    }

    // Use a lenient threshold of 0.3 to avoid blocking legitimate admin logins
    // Google reCAPTCHA v3 scores can be lower in some environments
    const threshold = action === 'admin_login' ? 0.3 : 0.4;

    if (!data.success || (typeof data.score === 'number' && data.score < threshold)) {
      return NextResponse.json(
        { success: false, score: data.score, error: 'Bot detected' },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true, score: data.score });
  } catch (error) {
    // On any unexpected error, allow through to avoid blocking legitimate users
    return NextResponse.json({ success: true, score: 1.0, skipped: true });
  }
}
