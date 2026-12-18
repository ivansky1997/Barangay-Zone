import { Incident, OfflineQueueEntry } from '../types';
import { SEED_INCIDENTS } from '../data/seedIncidents';

const DB_NAME = 'smartpoblacion_offline_db';
const DB_VERSION = 1;
const STORE_INCIDENTS = 'incidents';
const STORE_QUEUE = 'sync_queue';
const STORE_META = 'meta';

const LS_INCIDENTS = 'smartpoblacion_incidents_v1';
const LS_QUEUE = 'smartpoblacion_sync_queue_v2';
const LS_SYNCED_IDS = 'smartpoblacion_synced_tx_ids_v1';

export function generateClientTxId(prefix = 'tx'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

function canUseIDB(): boolean {
  return typeof window !== 'undefined' && 'indexedDB' in window;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_INCIDENTS)) {
        db.createObjectStore(STORE_INCIDENTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'client_tx_id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function saveToLS<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage quota or private browsing
  }
}

function loadFromLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function dbLoadIncidents(): Promise<Incident[]> {
  if (!canUseIDB()) {
    const ls = loadFromLS<Incident[]>(LS_INCIDENTS, SEED_INCIDENTS);
    return Array.isArray(ls) && ls.length > 0 ? ls : SEED_INCIDENTS;
  }
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_INCIDENTS, 'readonly');
      const store = tx.objectStore(STORE_INCIDENTS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = req.result as Incident[];
        if (rows && rows.length > 0) {
          resolve(rows);
        } else {
          const fallback = loadFromLS<Incident[]>(LS_INCIDENTS, SEED_INCIDENTS);
          resolve(Array.isArray(fallback) && fallback.length > 0 ? fallback : SEED_INCIDENTS);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    const fallback = loadFromLS<Incident[]>(LS_INCIDENTS, SEED_INCIDENTS);
    return Array.isArray(fallback) && fallback.length > 0 ? fallback : SEED_INCIDENTS;
  }
}

export async function dbSaveIncidents(incidents: Incident[]): Promise<void> {
  saveToLS(LS_INCIDENTS, incidents);
  if (!canUseIDB()) return;
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_INCIDENTS, 'readwrite');
      const store = tx.objectStore(STORE_INCIDENTS);
      store.clear();
      incidents.forEach((item) => store.put(item));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback already written to localStorage
  }
}

export async function dbLoadQueue(): Promise<OfflineQueueEntry[]> {
  if (!canUseIDB()) {
    const ls = loadFromLS<OfflineQueueEntry[]>(LS_QUEUE, []);
    return Array.isArray(ls) ? ls : [];
  }
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const store = tx.objectStore(STORE_QUEUE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as OfflineQueueEntry[]) || [];
        rows.sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    const ls = loadFromLS<OfflineQueueEntry[]>(LS_QUEUE, []);
    return Array.isArray(ls) ? ls : [];
  }
}

export async function dbSaveQueue(queue: OfflineQueueEntry[]): Promise<void> {
  saveToLS(LS_QUEUE, queue);
  if (!canUseIDB()) return;
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      const store = tx.objectStore(STORE_QUEUE);
      store.clear();
      queue.forEach((entry) => store.put(entry));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback already persisted to localStorage
  }
}

export async function dbLoadSyncedTxIds(): Promise<string[]> {
  if (!canUseIDB()) {
    return loadFromLS<string[]>(LS_SYNCED_IDS, []);
  }
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('syncedTxIds');
      req.onsuccess = () => {
        const record = req.result as { key: string; value: string[] } | undefined;
        resolve(record?.value || loadFromLS<string[]>(LS_SYNCED_IDS, []));
      };
      req.onerror = () => resolve(loadFromLS<string[]>(LS_SYNCED_IDS, []));
    });
  } catch {
    return loadFromLS<string[]>(LS_SYNCED_IDS, []);
  }
}

export async function dbSaveSyncedTxIds(ids: string[]): Promise<void> {
  const trimmed = ids.slice(-200);
  saveToLS(LS_SYNCED_IDS, trimmed);
  if (!canUseIDB()) return;
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key: 'syncedTxIds', value: trimmed });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Fallback saved
  }
}
