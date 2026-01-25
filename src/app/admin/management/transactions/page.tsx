'use client';
/**
 * Admin Transactions Page: lists debits/credits with reasons and links to related rides/parcels/users.
 */

import React from 'react';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';

export default function TransactionsPage() {
  const firestore = useFirestore();

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'transactions'), orderBy('createdAt', 'desc'), limit(200));
  }, [firestore]);

  const { data: transactions, isLoading } = useCollection(transactionsQuery);

  if (!transactions && isLoading) return <LoadingSpinner />;

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4">Transactions</h2>
      <div className="overflow-auto">
        <table className="w-full">
          <thead>
            <tr>
              <th>ID</th>
              <th>User</th>
              <th>Driver</th>
              <th>Amount</th>
              <th>Method</th>
              <th>Reason</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {(transactions || []).map((t: any) => (
              <tr key={t.id} className="border-t">
                <td>{t.id}</td>
                <td>{t.userId}</td>
                <td>{t.driverId || '-'}</td>
                <td>{(t.amount || 0) / 100}</td>
                <td>{t.method}</td>
                <td>{t.metadata?.reason || t.reason || '-'}</td>
                <td>{t.createdAt ? new Date(t.createdAt.seconds * 1000).toLocaleString() : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
