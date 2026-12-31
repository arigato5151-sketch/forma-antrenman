import type { SQLiteDatabase } from 'expo-sqlite';
import { applyWorkspaceSnapshotToTx, type ApplySnapshotMode, type WorkspaceSnapshot } from '../auth/backup';
import type { Draft } from '../data/planner';
import { saveGeneratedProgramToTx, type GeneratedProgramInput } from './database';
import { insertDraft } from './insertDraft';

export { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';

export function saveDraft(db: SQLiteDatabase, draft: Draft) {
  return db.withExclusiveTransactionAsync(tx => insertDraft(tx, draft));
}

export async function saveGeneratedProgram(db: SQLiteDatabase, input: GeneratedProgramInput): Promise<string> {
  let id = '';
  await db.withExclusiveTransactionAsync(async (tx) => {
    id = await saveGeneratedProgramToTx(tx, input);
  });
  return id;
}

export function applyWorkspaceSnapshot(
  db: SQLiteDatabase,
  snapshot: WorkspaceSnapshot,
  mode: ApplySnapshotMode = 'replace',
) {
  return db.withExclusiveTransactionAsync(tx => applyWorkspaceSnapshotToTx(tx, snapshot, mode));
}
