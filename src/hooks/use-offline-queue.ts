'use client';

/**
 * @fileOverview useOfflineQueue — React hook for the offline action queue.
 * Provides reactive queue state, online status, and action helpers (retry / dismiss).
 * Re-renders whenever the queue changes via the `offline-queue-update` CustomEvent.
 */

import { useState, useEffect, useCallback } from 'react';
import { getQueue, removeFromQueue, type OfflineAction } from '@/lib/offline-queue';
import { retryAction, initNetworkSync } from '@/lib/sync-engine';

export interface OfflineQueueState {
  items:    OfflineAction[];
  isOnline: boolean;
  queued:   number;
  syncing:  number;
  failed:   number;
}

export function useOfflineQueue() {
  const [items,    setItems]    = useState<OfflineAction[]>([]);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  const refresh = useCallback(async () => {
    try {
      const q = await getQueue();
      setItems([...q].sort((a, b) => a.createdAt - b.createdAt));
    } catch {
      /* IndexedDB unavailable (SSR / private browsing) */
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    setIsOnline(navigator.onLine);
    refresh();

    const onUpdate  = () => refresh();
    const onOnline  = () => { setIsOnline(true);  refresh(); };
    const onOffline = () => { setIsOnline(false); refresh(); };

    window.addEventListener('offline-queue-update', onUpdate);
    window.addEventListener('online',  onOnline);
    window.addEventListener('offline', onOffline);

    const cleanup = initNetworkSync();

    return () => {
      window.removeEventListener('offline-queue-update', onUpdate);
      window.removeEventListener('online',  onOnline);
      window.removeEventListener('offline', onOffline);
      cleanup();
    };
  }, [refresh]);

  const retry = useCallback(async (id: string) => {
    await retryAction(id);
    await refresh();
  }, [refresh]);

  const dismiss = useCallback(async (id: string) => {
    await removeFromQueue(id);
    await refresh();
  }, [refresh]);

  return {
    items,
    isOnline,
    queued:  items.filter(i => i.status === 'queued').length,
    syncing: items.filter(i => i.status === 'syncing').length,
    failed:  items.filter(i => i.status === 'failed').length,
    retry,
    dismiss,
  };
}
