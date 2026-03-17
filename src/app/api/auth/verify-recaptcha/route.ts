import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';

export async function POST(req: NextRequest) {
  try {
    const { token, action } = await req.json();
    if (!token) {
      return NextResponse.json({ success: false, error: 'Missing token' }, { status: 400 });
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
      // If no secret configured, skip verification (treat as passed)
      return NextResponse.json({ success: true, score: 1.0, skipped: true });
    }

    const response = await fetch(
      `https://www.google.com/recaptcha/api/siteverify?secret=${secretKey}&response=${token}`,
      { method: 'POST' }
    );
    const data = await response.json();

    if (!data.success || data.score < 0.5) {
      return NextResponse.json(
        { success: false, score: data.score, error: 'Bot detected' },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true, score: data.score });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
