'use server';
/**
 * @fileOverview High-integrity promo code validation engine.
 * Uses Admin SDK to bypass security rules and verify usage limits securely.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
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
        creatorId?: string | null;
    };
};

/**
 * Normalizes service names to handle pluralization and variations.
 */
function normalizeServiceType(type: string): string[] {
    const t = type.toLowerCase().trim();
    if (t === 'ride' || t === 'rides' || t === 'mobility') return ['Rides', 'Ride'];
    if (t === 'food' || t === 'eatz' || t === 'foods') return ['Food', 'Foods'];
    if (t === 'parcel' || t === 'parcels' || t === 'logistics') return ['Parcels', 'Parcel'];
    if (t === 'bus' || t === 'travey' || t === 'travel') return ['Bus', 'Travey'];
    return [type];
}

const ValidatePromoInputSchema = z.object({
    code: z.string(),
    userId: z.string(),
    serviceType: z.string(),
    orderAmount: z.number(),
});

export async function validatePromoAction(input: z.infer<typeof ValidatePromoInputSchema>): Promise<PromoValidationResult> {
    return validatePromoFlow(input);
}

const validatePromoFlow = ai.defineFlow(
    {
        name: 'validatePromoFlow',
        inputSchema: ValidatePromoInputSchema,
        outputSchema: z.any(),
    },
    async ({ code, userId, serviceType, orderAmount }) => {
        const db = getDb();
        const cleanCode = code.trim().toUpperCase();
        const normalizedTypes = normalizeServiceType(serviceType);

        try {
            console.log(`[Promo Engine] Validating ${cleanCode} for ${serviceType} (Amt: ${orderAmount})`);

            // 1. Fetch Active Promo Node from /promo_codes (Root Collection)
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

            // 3. Service Scope Audit (Intelligent Matching)
            const applicableServices = promo.applicableServices || [];
            // If applicableServices is empty, it's a GLOBAL voucher
            const isCompatible = applicableServices.length === 0 || applicableServices.some((s: string) => 
                normalizedTypes.map(t => t.toLowerCase()).includes(s.toLowerCase())
            );

            if (!isCompatible) {
                return { isValid: false, error: `Voucher is not valid for ${serviceType} missions.` };
            }

            // 4. Threshold Audit
            if (promo.minimumOrderAmount && orderAmount < promo.minimumOrderAmount) {
                return { isValid: false, error: `Minimum settlement of ₣${promo.minimumOrderAmount} required.` };
            }

            // 5. Global Quota Audit
            if (promo.maxUses && (promo.usedCount || 0) >= promo.maxUses) {
                return { isValid: false, error: 'Global claim quota reached.' };
            }

            // 6. Identity Usage Audit
            const usageRef = db.collection('promo_usage').doc(`${promo.id}_${userId}`);
            const usageSnap = await usageRef.get();
            
            if (usageSnap.exists && promo.maxUsesPerUser && (usageSnap.data()?.usedCount || 0) >= promo.maxUsesPerUser) {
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
                discountAmount: Math.min(Math.round(discount), orderAmount),
                promo: {
                    id: promo.id,
                    code: promo.code,
                    discountType: promo.discountType,
                    discountValue: promo.discountValue,
                    creatorId: (promo.creatorId && promo.creatorId !== 'none') ? promo.creatorId : null
                }
            };

        } catch (error: any) {
            console.error("Promo Engine Node Failure:", error.message);
            return { isValid: false, error: "Validation registry offline." };
        }
    }
);
