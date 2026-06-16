'use server';

import { getAdminFirestore } from '@/lib/firebase-admin';
import { adminAuth } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';

export async function createShopAction(data: {
  ownerName: string;
  email: string;
  password: string;
  phoneNumber: string;
  shopName: string;
  shopType: string;
  address: string;
  city: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  logoUrl?: string | null;
  bannerUrl?: string | null;
}) {
  try {
    const db = getAdminFirestore();
    if (!db) return { error: 'DB unavailable' };

    const userRecord = await adminAuth.createUser({
      email: data.email,
      password: data.password,
      displayName: data.ownerName,
    });

    const uid = userRecord.uid;

    const shopData = {
      uid,
      ownerName:   data.ownerName,
      email:       data.email,
      phoneNumber: data.phoneNumber,
      shopName:    data.shopName,
      shop_type:   data.shopType,
      address:     data.address,
      city:        data.city,
      description: data.description || '',
      logoUrl:     data.logoUrl || '',
      bannerUrl:   data.bannerUrl || '',
      role:        'shop',
      status:      'active',
      isVerified:  false,
      rating:      0,
      reviewCount: 0,
      ...(data.latitude  != null && { latitude:  data.latitude }),
      ...(data.longitude != null && { longitude: data.longitude }),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    const batch = db.batch();

    batch.set(db.collection('shops').doc(uid), shopData);

    batch.set(db.collection('wallets').doc(uid), {
      uid,
      role:      'shop',
      balance:   0,
      currency:  'XAF',
      createdAt: FieldValue.serverTimestamp(),
    });

    await batch.commit();

    return { success: true, uid };
  } catch (err: any) {
    console.error('[createShopAction]', err);
    return { error: err.message || 'Failed to create shop' };
  }
}
