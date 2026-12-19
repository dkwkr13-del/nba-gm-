/**
 * Persistence Storage Layer (src/db)
 * Depends ONLY on src/types. Preserves IndexedDB 'nba-gm-2026-db' v1 save compatibility.
 */
export {
  deleteSnapshot,
  listSaveMetas,
  loadSnapshot,
  saveSnapshot,
} from './saveLoad';

export const SAVE_DB_CONFIG = {
  dbName: 'nba-gm-2026-db',
  dbVersion: 1,
  storeName: 'saves',
} as const;
