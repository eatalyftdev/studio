
'use client';

import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import type { Firestore } from '@firebase/firestore';

export type PromoValidationResult = {
    isValid: boolean;
    error?: string;
    discountAmount?: number;
    promo?: any;
};

/**
 * Validates a promo code against platform constraints.
 */
export async function validatePromoCode(
    firestore: Firestore,
    code: string,
    userId: string,
    serviceType: string,
    orderAmount: number
): Promise<PromoValidationResult> {
    const cleanCode = code.trim().toUpperCase();
    
    // 1. Fetch the promo code definition
    const promoQuery = query(collection(firestore, 'promo_codes'), where('code', '==', cleanCode), where('isActive', '==', true));
    const promoSnap = await getDocs(promoQuery);

    if (promoSnap.empty) {
        return { isValid: false, error: 'Invalid or expired promo code.' };
    }

    const promoDoc = promoSnap.docs[0];
    const promo = { id: promoDoc.id, ...(promoDoc.data() as any) };

    // 2. Check Dates
    const now = new Date();
    if (promo.validFrom && promo.validFrom.toDate() > now) {
        return { isValid: false, error: 'This promo is not yet active.' };
    }
    if (promo.validUntil && promo.validUntil.toDate() < now) {
        return { isValid: false, error: 'This promo has expired.' };
    }

    // 3. Check Global Usage
    if (promo.maxUses && promo.usedCount >= promo.maxUses) {
        return { isValid: false, error: 'Promo usage limit reached.' };
    }

    // 4. Check Service Compatibility
    if (promo.applicableServices && !promo.applicableServices.includes(serviceType)) {
        return { isValid: false, error: `Not applicable for ${serviceType} services.` };
    }

    // 5. Check Minimum Order
    if (promo.minimumOrderAmount && orderAmount < promo.minimumOrderAmount) {
        return { isValid: false, error: `Minimum order of ₣${promo.minimumOrderAmount} required.` };
    }

    // 6. Check Per-User Usage
    const usageId = `${promo.id}_${userId}`;
    const usageRef = doc(firestore, 'promo_usage', usageId);
    const usageSnap = await getDoc(usageRef);
    
    if (usageSnap.exists()) {
        const usage = usageSnap.data();
        if (promo.maxUsesPerUser && usage && usage.usedCount >= promo.maxUsesPerUser) {
            return { isValid: false, error: 'You have reached the usage limit for this code.' };
        }
    }

    // 7. Calculate Discount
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
        promo
    };
}
