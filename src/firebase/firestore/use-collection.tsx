
'use client';

import { useState, useEffect } from 'react';
import { onSnapshot } from 'firebase/firestore';
import type {
  Query,
  DocumentData,
  FirestoreError,
  QuerySnapshot,
  CollectionReference,
} from '@firebase/firestore';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError, type SecurityRuleContext } from '@/firebase/errors';

export type WithId<T> = T & { id: string };

export interface UseCollectionResult<T> {
  data: WithId<T>[] | null;
  isLoading: boolean;
  error: FirestoreError | null;
}

export function useCollection<T = any>(
  target: CollectionReference<DocumentData> | Query<DocumentData> | null
): UseCollectionResult<T> {
  const [data, setData] = useState<WithId<T>[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<FirestoreError | null>(null);

  useEffect(() => {
    if (!target) {
      setIsLoading(false);
      setData(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    const unsubscribe = onSnapshot(
      target,
      (snapshot: QuerySnapshot<DocumentData>) => {
        const results = snapshot.docs.map(doc => ({
          ...(doc.data() as T),
          id: doc.id,
        }));

        setData(results);
        setIsLoading(false);
      },
      async (err: FirestoreError) => {
        if (err.code === 'permission-denied') {
          // Robust path extraction for both Collection and CollectionGroup queries
          let path = 'query-context';
          try {
              path = (target as any).path || 
                     (target as any)._query?.path?.segments?.join('/') || 
                     (target as any)._query?.collectionGroup ||
                     'restricted-collection';
          } catch (e) {
              console.warn("Failed to resolve Firestore path metadata", e);
          }
                       
          const permissionError = new FirestorePermissionError({
            path: path,
            operation: 'list',
          } satisfies SecurityRuleContext);

          errorEmitter.emit('permission-error', permissionError);
        }

        setError(err);
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [target]);

  return { data, isLoading, error };
}
