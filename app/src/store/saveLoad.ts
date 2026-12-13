import type { PersistedGameSnapshot, SaveSlotMeta } from '../types/game';

// 이전 통합판과 동일한 저장 형식을 유지한다. 체험판과 일반판은 분리한다.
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

// 완료 전에 목록에 반영하면 공간 부족 등으로 트랜잭션이 취소되어도 저장 성공으로 보인다.
async function transact<T>(mode: IDBTransactionMode, issue: (store: IDBObjectStore) => () => T): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      tx.onabort = () => reject(tx.error ?? new Error('저장소 트랜잭션 중단'));
      const read = issue(tx.objectStore(STORE_NAME));
      tx.oncomplete = () => resolve(read());
    });
  } finally {
    db.close();
  }
}

// 다른 탭에는 슬롯 번호만 알린다. 해당 탭은 완료된 내용만 저장소에서 읽는다.
let channel: BroadcastChannel | undefined;
export function watchSlots(update: (slotId: number, meta?: SaveSlotMeta) => void) {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const active = new BroadcastChannel(DB_NAME + ':slots');
    channel = active;
    active.onmessage = ({ data }) => {
      if (!Number.isInteger(data) || data < 0 || data > 5) return;
      void loadSnapshot(data)
        .then((value) => {
          if (channel === active) update(data, value?.meta);
        })
        .catch(() => {
          /* 읽기에 실패하면 기존 슬롯을 빈칸으로 바꾸지 않는다. */
        });
    };
    return () => {
      if (channel === active) channel = undefined;
      active.close();
    };
  } catch {
    // 브라우저가 탭 간 통신을 금지해도 개인 저장은 계속 동작한다.
    return;
  }
}

export async function saveSnapshot(snapshot: PersistedGameSnapshot): Promise<void> {
  await transact('readwrite', (store) => {
    store.put(snapshot);
    return () => undefined;
  });
  channel?.postMessage(snapshot.meta.slotId);
}

export async function loadSnapshot(slotId: number): Promise<PersistedGameSnapshot | null> {
  return transact('readonly', (store) => {
    const req = store.get(slotId);
    return () => req.result ?? null;
  });
}

export async function deleteSnapshot(slotId: number): Promise<void> {
  await transact('readwrite', (store) => {
    store.delete(slotId);
    return () => undefined;
  });
  channel?.postMessage(slotId);
}

export async function listSaveMetas(): Promise<SaveSlotMeta[]> {
  // 최초 조회 때도 50시즌치 저장 여섯 개를 한꺼번에 보관하지 않는다.
  return transact('readonly', (store) => {
    const rows: SaveSlotMeta[] = [];
    const req = store.openCursor();
    req.onsuccess = () => {
      const cur = req.result;
      if (!cur) return;
      rows.push(cur.value.meta);
      cur.continue();
    };
    return () => rows;
  });
}
