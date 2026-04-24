import { addDoc, collection, serverTimestamp, query, where, orderBy, onSnapshot, limit } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase';

export type PayoutMethod = 'mtn' | 'orange' | 'bank';
export type PayoutStatus = 'pending' | 'processing' | 'paid' | 'rejected';

export type PayoutRequest = {
  id: string;
  userId: string;
  role: 'driver' | 'agent' | 'vendor';
  amount: number;
  method: PayoutMethod;
  account: string;
  accountName?: string;
  status: PayoutStatus;
  notes?: string;
  createdAt: any;
  processedAt?: any;
};

export async function requestPayout(input: {
  userId: string;
  role: 'driver' | 'agent' | 'vendor';
  amount: number;
  method: PayoutMethod;
  account: string;
  accountName?: string;
}): Promise<string> {
  const ref = await addDoc(collection(db, 'payoutRequests'), {
    ...input,
    status: 'pending' as PayoutStatus,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export function usePayoutRequests(userId: string | null) {
  const [data, setData] = useState<PayoutRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) { setLoading(false); return; }
    const q = query(
      collection(db, 'payoutRequests'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(20),
    );
    const unsub = onSnapshot(q, snap => {
      setData(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })));
      setLoading(false);
    }, () => setLoading(false));
    return () => unsub();
  }, [userId]);

  return { data, loading };
}
