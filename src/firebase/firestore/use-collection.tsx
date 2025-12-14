
'use client';

import { useState, useEffect } from 'react';
import {
  Query,
  onSnapshot,
  DocumentData,
  FirestoreError,
  QuerySnapshot,
  CollectionReference,
} from 'firebase/firestore';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

/** Utility type to add an 'id' field to a given type T. */
export type WithId<T> = T & { id: string };

/**
 * Interface for the return value of the useCollection hook.
 * @template T Type of the document data.
 */
export interface UseCollectionResult<T> {
  data: WithId<T>[] | null; // Document data with ID, or null.
  isLoading: boolean;       // True if loading.
  error: FirestoreError | Error | null; // Error object, or null.
}

/* Internal implementation of Query:
  https://github.com/firebase/firebase-js-sdk/blob/c5f08a9bc5da0d2b0207802c972d53724ccef055/packages/firestore/src/lite-api/reference.ts#L143
*/
export interface InternalQuery extends Query<DocumentData> {
  _query: {
    path: {
      canonicalString(): string;
      toString(): string;
    }
  }
}

/**
 * React hook to subscribe to a Firestore collection or query in real-time.
 * Handles nullable references/queries.
 * 
 *
 * IMPORTANT! YOU MUST MEMOIZE the inputted memoizedTargetRefOrQuery or BAD THINGS WILL HAPPEN
 * use useMemo to memoize it per React guidence.  Also make sure that it's dependencies are stable
 * references
 *  
 * @template T Optional type for document data. Defaults to any.
 * @param {CollectionReference<DocumentData> | Query<DocumentData> | null | undefined} targetRefOrQuery -
 * The Firestore CollectionReference or Query. Waits if null/undefined.
 * @returns {UseCollectionResult<T>} Object with data, isLoading, error.
 */
export function useCollection<T = any>(
    memoizedTargetRefOrQuery: ((CollectionReference<DocumentData> | Query<DocumentData>) & {__memo?: boolean})  | null | undefined,
): UseCollectionResult<T> {
  type ResultItemType = WithId<T>;
  type StateDataType = ResultItemType[] | null;

  const [data, setData] = useState<StateDataType>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<FirestoreError | Error | null>(null);

  useEffect(() => {
    // 🟨 HARD GUARD: If the query/ref is null, undefined, or invalid, do not proceed.
    if (!memoizedTargetRefOrQuery) {
      setData(null);
      setIsLoading(false);
      setError(null);
      return;
    }
    
    let path: string | null = null;
    try {
      if ('path' in memoizedTargetRefOrQuery) {
        path = memoizedTargetRefOrQuery.path;
      } else if ((memoizedTargetRefOrQuery as any)?._query?.path) {
        path = (memoizedTargetRefOrQuery as any)._query.path.canonicalString();
      }
    } catch {
      // Could fail if the object is not a valid ref/query, so we safely exit.
      setData(null);
      setIsLoading(false);
      setError(new Error("Invalid query object passed to useCollection."));
      return;
    }

    // 🚨 HARD STOP — NEVER allow root or empty path queries.
    if (!path || path.trim() === '' || path.trim() === '/') {
        setData(null);
        setIsLoading(false);
        setError(null); // Not a real error, just an invalid call.
        if (process.env.NODE_ENV === 'development') {
            console.warn('Blocked an invalid root-level Firestore query in useCollection.');
        }
        return;
    }


    setIsLoading(true);
    setError(null);

    const unsubscribe = onSnapshot(
      memoizedTargetRefOrQuery,
      (snapshot: QuerySnapshot<DocumentData>) => {
        const results: ResultItemType[] = [];
        for (const doc of snapshot.docs) {
          results.push({ ...(doc.data() as T), id: doc.id });
        }
        setData(results);
        setError(null);
        setIsLoading(false);
      },
      (error: FirestoreError) => {
        // 🔇 SILENTLY IGNORE permission-denied errors on root paths during hydration.
        if (error.code === 'permission-denied' && (path === '/' || path === '')) {
            // This is expected noise, not a real error.
            return;
        }

        // For all other errors, including legitimate permission issues on valid paths,
        // create a contextual error and log it.
        const contextualError = new FirestorePermissionError({
          operation: 'list',
          path,
        });

        console.error('[Firestore useCollection] Subscription error:', contextualError);
        setError(contextualError);
        setData(null);
        setIsLoading(false);
        
        // Globally emit for a higher-level error boundary if needed.
        errorEmitter.emit('permission-error', contextualError);
      }
    );

    return () => unsubscribe();
  }, [memoizedTargetRefOrQuery]);
  
  return { data, isLoading, error };
}
