'use client';

import { useEffect, useState } from 'react';
import { collection, getDocs, query } from 'firebase/firestore';
import { useFirestore } from '@/firebase';

type FetchStatus = 'idle' | 'loading' | 'success' | 'error';

interface UseSubcollectionProps {
  rootCollection: string; 
  docId: string;
  subcollection: string;
}

export function useSubcollection({ rootCollection, docId, subcollection }: UseSubcollectionProps) {
  const [data, setData] = useState<any[]>([]);
  const [status, setStatus] = useState<FetchStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const firestore = useFirestore();

  useEffect(() => {
    if (!docId || !firestore) return;

    const fetchData = async () => {
      setStatus('loading');
      try {
        const colRef = collection(firestore, rootCollection, docId, subcollection);
        const q = query(colRef);
        const snapshot = await getDocs(q);

        if (snapshot.empty) {
          setData([]);
        } else {
          const items: any[] = [];
          snapshot.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
          setData(items);
        }

        setStatus('success');
      } catch (err: any) {
        console.error('Error fetching subcollection:', err);
        setError(err.message);
        setStatus('error');
      }
    };

    fetchData();
  }, [rootCollection, docId, subcollection, firestore]);

  return { data, status, error, isEmpty: data.length === 0 };
}
