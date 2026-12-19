/**
 * Save/Persistence State Facade (src/state/facades)
 * Ensures src/ui/ never imports directly from src/db/ (strict ui -> state -> db flow).
 */
export {
  SAVE_DB_CONFIG,
  deleteSnapshot,
  listSaveMetas,
  loadSnapshot,
  saveSnapshot,
} from '../../db';
