import { getAdminFirestore } from '@/lib/firebase-admin';
import { EmailService } from './service';

export async function triggerWelcomeEmailWithPromo(params: {
  uid: string;
  email: string;
  displayName?: string | null;
}) {
  const db = getAdminFirestore();
  let promoCode = 'WELCOME2026';
  let discountLabel = '1,000 XAF off your first booking';

  if (db) {
    try {
      const snap = await db
        .collection('promo_codes')
        .where('isActive', '==', true)
        .limit(5)
        .get();

      const welcomeDoc = snap.docs.find((d) => d.data()?.isWelcome) || snap.docs[0];
      if (welcomeDoc) {
        const p = welcomeDoc.data();
        promoCode = String(p.code || promoCode).toUpperCase();
        if (p.discountAmount) {
          discountLabel = `${p.discountAmount} ${p.currency || 'XAF'} off`;
        } else if (p.discountPercent) {
          discountLabel = `${p.discountPercent}% off`;
        }
      } else {
        await db.collection('promo_codes').doc('WELCOME2026').set({
          code: 'WELCOME2026',
          isActive: true,
          isWelcome: true,
          discountAmount: 1000,
          currency: 'XAF',
          usedCount: 0,
          maxUses: 10000,
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.warn('[welcome-trigger] Promo lookup warning:', (err as Error).message);
    }
  }

  const firstName = (params.displayName || params.email.split('@')[0] || 'Explorer').trim();
  const svc = new EmailService();

  try {
    const provider = svc.getProvider();
    await provider.send({
      to: params.email,
      subject: `Welcome to EataLyft, ${firstName}! Here is your gift code: ${promoCode}`,
      html: `
        <div style="font-family:Arial,sans-serif;background:#0A0A0A;color:#FFFFFF;padding:28px;border-radius:16px;max-width:560px;margin:auto;">
          <h1 style="color:#E31E24;margin:0 0 12px;">Welcome to EataLyft, ${firstName}!</h1>
          <p style="color:#D4D4D8;line-height:1.6;">
            Your account is active. Book verified intercity bus tickets, activate global eSIMs in 190+ countries, redeem gift cards, pay utility bills, and send money seamlessly across borders.
          </p>
          <div style="background:#141414;border:1px solid #E31E24;border-radius:12px;padding:18px;margin:20px 0;text-align:center;">
            <div style="font-size:11px;letter-spacing:1.5px;color:#A1A1AA;text-transform:uppercase;">Your Welcome Promo Code</div>
            <div style="font-size:26px;font-weight:900;color:#FFFFFF;letter-spacing:2px;margin:6px 0;">${promoCode}</div>
            <div style="font-size:13px;color:#FCA5A5;">${discountLabel}</div>
          </div>
          <p style="color:#71717A;font-size:12px;">Apply this code at checkout inside the EataLyft app.</p>
        </div>
      `,
    });
  } catch (err) {
    console.warn('[welcome-trigger] Email dispatch skipped:', (err as Error).message);
  }

  return promoCode;
}