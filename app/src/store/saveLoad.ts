import type { PersistedGameSnapshot, SaveSlotMeta } from '../types/game';

// 같은 주소에 배포해도 체험판의 자동 저장과 일반 커리어는 겹치지 않는다.
const DB_NAME = import.meta.env.MODE === 'tour' ? 'nba-gm-tour-db' : 'nba-gm-unified-db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'meta.slotId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveSnapshot(snapshot: PersistedGameSnapshot): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(snapshot);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadSnapshot(slotId: number): Promise<PersistedGameSnapshot | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(slotId);
    req.onsuccess = () => resolve((req.result as PersistedGameSnapshot) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteSnapshot(slotId: number): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(slotId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listSaveMetas(): Promise<SaveSlotMeta[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const rows = (req.result as PersistedGameSnapshot[]) ?? [];
      resolve(rows.map((r) => r.meta).sort((a, b) => a.slotId - b.slotId));
    };
    req.onerror = () => reject(req.error);
  });
}
