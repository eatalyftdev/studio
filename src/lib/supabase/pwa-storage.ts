/**
 * IndexedDB-backed storage adapter for Supabase Auth.
 * More reliable than localStorage for PWA standalone on iOS —
 * localStorage gets cleared when the app is "cold-started" from
 * the home screen on some iOS versions.
 *
 * Falls back to localStorage if IndexedDB is unavailable.
 * Uses `idb` which is already in package.json.
 */

import { openDB, type IDBPDatabase } from 'idb';

const DB_NAME    = 'eatalyft_auth';
const STORE_NAME = 'session';
const DB_VERSION = 1;

let _db: IDBPDatabase | null = null;

async function getDB(): Promise<IDBPDatabase | null> {
  if (typeof window === 'undefined') return null;
  if (_db) return _db;

  try {
    _db = await openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      },
    });
    return _db;
  } catch {
    return null;
  }
}

export const pwaStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      const db = await getDB();
      if (db) {
        const value = await db.get(STORE_NAME, key);
        return value ?? null;
      }
    } catch {
      // fall through to localStorage
    }
    return localStorage.getItem(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      const db = await getDB();
      if (db) {
        await db.put(STORE_NAME, value, key);
      }
    } catch {
      // fall through to localStorage
    }
    // Always mirror to localStorage so SSR cookie-sync still works
    try { localStorage.setItem(key, value); } catch { /* quota */ }
  },

  async removeItem(key: string): Promise<void> {
    try {
      const db = await getDB();
      if (db) {
        await db.delete(STORE_NAME, key);
      }
    } catch { /* ignore */ }
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  },
};
