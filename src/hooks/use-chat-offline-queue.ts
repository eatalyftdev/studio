'use client';

/**
 * @fileOverview EataLyft — useChatOfflineQueue
 *
 * IndexedDB-backed queue for messages sent while the device is offline.
 * When the network comes back, the queue is flushed in order.
 *
 * Usage:
 *   const { enqueue, flush, pendingCount } = useChatOfflineQueue(sendFn);
 */

import { useState, useEffect, useCallback, useRef } from 'react';

interface QueuedMessage {
  id: string;
  chatId: string;
  payload: Record<string, any>;
  queuedAt: number;
  retries: number;
}

const DB_NAME = 'eatalyft_chat_queue';
const STORE_NAME = 'messages';
const DB_VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function dbGetAll(): Promise<QueuedMessage[]> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result as QueuedMessage[]);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function dbPut(msg: QueuedMessage): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).put(msg);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {}
}

async function dbDelete(id: string): Promise<void> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {}
}

type SendFn = (payload: Record<string, any>) => Promise<boolean>;

export function useChatOfflineQueue(sendFn: SendFn) {
  const [pendingCount, setPendingCount] = useState(0);
  const [isFlushing, setIsFlushing] = useState(false);
  const sendFnRef = useRef(sendFn);
  sendFnRef.current = sendFn;

  const refreshCount = useCallback(async () => {
    if (typeof indexedDB === 'undefined') return;
    const all = await dbGetAll();
    setPendingCount(all.length);
  }, []);

  const enqueue = useCallback(async (chatId: string, payload: Record<string, any>) => {
    if (typeof indexedDB === 'undefined') return;
    const msg: QueuedMessage = {
      id: payload.messageId || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      chatId,
      payload,
      queuedAt: Date.now(),
      retries: 0,
    };
    await dbPut(msg);
    await refreshCount();
  }, [refreshCount]);

  const flush = useCallback(async () => {
    if (typeof indexedDB === 'undefined' || isFlushing) return;
    if (!navigator.onLine) return;

    setIsFlushing(true);
    try {
      const queue = await dbGetAll();
      if (queue.length === 0) return;

      // Process in order
      const sorted = queue.sort((a, b) => a.queuedAt - b.queuedAt);
      for (const msg of sorted) {
        try {
          const ok = await sendFnRef.current(msg.payload);
          if (ok) {
            await dbDelete(msg.id);
          } else {
            await dbPut({ ...msg, retries: msg.retries + 1 });
          }
        } catch {
          await dbPut({ ...msg, retries: msg.retries + 1 });
        }
      }
    } finally {
      setIsFlushing(false);
      await refreshCount();
    }
  }, [isFlushing, refreshCount]);

  // Auto-flush when coming back online
  useEffect(() => {
    if (typeof window === 'undefined') return;
    refreshCount();
    const onOnline = () => flush();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flush, refreshCount]);

  return { enqueue, flush, pendingCount, isFlushing };
}
