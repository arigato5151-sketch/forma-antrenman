import type { SQLiteDatabase } from 'expo-sqlite';
import type { Draft } from '../data/planner';
import { insertDraft } from './insertDraft';

export { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';

export function saveDraft(db: SQLiteDatabase, draft: Draft) {
  return db.withExclusiveTransactionAsync(tx => insertDraft(tx, draft));
}
