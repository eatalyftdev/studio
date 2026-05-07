/**
 * @fileOverview EataLyft Offline Queue — IndexedDB persistence layer.
 * Stores booking actions (ride, food, parcel, wallet) that could not be
 * dispatched due to network unavailability. Survives page refresh and
 * app restarts with zero data loss.
 *
 * Uses `idb` (lightweight IndexedDB wrapper) — never localStorage.
 */
import { openDB, IDBPDatabase } from 'idb';
import { v4 as uuidv4 } from 'uuid';

export type ActionType = 'ride' | 'food' | 'parcel' | 'wallet';
export type ActionStatus = 'queued' | 'syncing' | 'failed';

export interface OfflineAction {
  id: string;
  type: ActionType;
  payload: Record<string, unknown>;
  status: ActionStatus;
  retries: number;
  createdAt: number;
  clientRef: string;
  endpoint: string;
  label: string;
}

const DB_NAME = 'eatalyft-offline-queue';
const STORE   = 'actions';
const VERSION = 1;

let _db: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  if (!_db) {
    _db = openDB(DB_NAME, VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains(STORE)) {
          const store = database.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('status',    'status');
          store.createIndex('createdAt', 'createdAt');
        }
      },
    });
  }
  return _db;
}

export async function addToQueue(
  type: ActionType,
  endpoint: string,
  payload: Record<string, unknown>,
  label: string,
): Promise<OfflineAction> {
  const action: OfflineAction = {
    id:        uuidv4(),
    type,
    payload,
    status:    'queued',
    retries:   0,
    createdAt: Date.now(),
    clientRef: uuidv4(),
    endpoint,
    label,
  };
  const d = await db();
  await d.add(STORE, action);
  return action;
}

export async function getQueue(): Promise<OfflineAction[]> {
  const d = await db();
  return d.getAll(STORE);
}

export async function updateQueueItem(
  id: string,
  updates: Partial<Omit<OfflineAction, 'id'>>,
): Promise<void> {
  const d = await db();
  const existing = await d.get(STORE, id);
  if (!existing) return;
  await d.put(STORE, { ...existing, ...updates });
}

export async function removeFromQueue(id: string): Promise<void> {
  const d = await db();
  await d.delete(STORE, id);
}

export async function clearQueue(): Promise<void> {
  const d = await db();
  await d.clear(STORE);
}
