'use server';
/**
 * @fileOverview High-integrity promo code validation engine.
 * Uses Admin SDK to bypass security rules and verify usage limits securely.
 */

import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';

export type PromoValidationResult = {
    isValid: boolean;
    error?: string;
    discountAmount?: number;
    promo?: {
        id: string;
        code: string;
        discountType: 'percentage' | 'fixed';
        discountValue: number;
    };
};

/**
 * Validates a promo code for any service vertical.
 */
export async function validatePromoAction({
    code,
    userId,
    serviceType,
    orderAmount
}: {
    code: string;
    userId: string;
    serviceType: 'Rides' | 'Food' | 'Parcels' | 'Bus' | string;
    orderAmount: number;
}): Promise<PromoValidationResult> {
    const db = getDb();
    const cleanCode = code.trim().toUpperCase();

    try {
        // 1. Fetch Active Promo Node
        const promoSnap = await db.collection('promo_codes')
            .where('code', '==', cleanCode)
            .where('isActive', '==', true)
            .limit(1)
            .get();

        if (promoSnap.empty) {
            return { isValid: false, error: 'Invalid or expired voucher.' };
        }

        const promoDoc = promoSnap.docs[0];
        const promo = { id: promoDoc.id, ...promoDoc.data() } as any;

        // 2. Lifecycle Audit
        const now = Timestamp.now();
        if (promo.validUntil && promo.validUntil.toMillis() < now.toMillis()) {
            return { isValid: false, error: 'This campaign has ended.' };
        }

        // 3. Service Scope Audit
        if (promo.applicableServices && !promo.applicableServices.includes(serviceType)) {
            return { isValid: false, error: `Voucher is not valid for ${serviceType} missions.` };
        }

        // 4. Threshold Audit
        if (promo.minimumOrderAmount && orderAmount < promo.minimumOrderAmount) {
            return { isValid: false, error: `Minimum settlement of ₣${promo.minimumOrderAmount} required.` };
        }

        // 5. Global Quota Audit
        if (promo.maxUses && promo.usedCount >= promo.maxUses) {
            return { isValid: false, error: 'Global claim quota reached.' };
        }

        // 6. Identity Usage Audit
        const usageRef = db.collection('promo_usage').doc(`${promo.id}_${userId}`);
        const usageSnap = await usageRef.get();
        if (usageSnap.exists && promo.maxUsesPerUser && usageSnap.data()?.usedCount >= promo.maxUsesPerUser) {
            return { isValid: false, error: 'You have already utilized this voucher.' };
        }

        // 7. Yield Calculation
        let discount = 0;
        if (promo.discountType === 'percentage') {
            discount = orderAmount * (promo.discountValue / 100);
            if (promo.maximumDiscountAmount && discount > promo.maximumDiscountAmount) {
                discount = promo.maximumDiscountAmount;
            }
        } else {
            discount = promo.discountValue;
        }

        return {
            isValid: true,
            discountAmount: Math.min(discount, orderAmount),
            promo: {
                id: promo.id,
                code: promo.code,
                discountType: promo.discountType,
                discountValue: promo.discountValue
            }
        };

    } catch (error: any) {
        console.error("Promo Engine Failure:", error.message);
        return { isValid: false, error: "Validation node offline." };
    }
}
