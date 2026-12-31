import { useCallback, useState } from 'react';

import { parseBackupJson, type BackupAccountData } from '@/auth/backup';
import { pickBackupFileText } from '@/auth/backupFile';
import type { PublicAccount } from '@/auth/auth';
import type { WorkspaceCounts } from '@/db/database';

export type PendingBackupPreview = {
  raw: string;
  source: 'file' | 'paste';
  programs: number;
  sessions: number;
  email: string | null;
};

export type RestoreBackupResult = {
  restoredAccount: PublicAccount | null;
  backupProfile: BackupAccountData | null;
  counts: WorkspaceCounts;
};

type UseBackupImportOptions = {
  hasExistingData: boolean;
  restoreBackup: (rawJson: string) => Promise<RestoreBackupResult>;
  onSuccess: (result: RestoreBackupResult, source: 'file' | 'paste') => void | Promise<void>;
  onError: (message: string) => void;
};

export function useBackupImport({
  hasExistingData,
  restoreBackup,
  onSuccess,
  onError,
}: UseBackupImportOptions) {
  const [busy, setBusy] = useState(false);
  const [pendingBackup, setPendingBackup] = useState<PendingBackupPreview | null>(null);

  const executeRestore = useCallback(
    async (raw: string, source: 'file' | 'paste') => {
      setBusy(true);
      try {
        const result = await restoreBackup(raw);
        setPendingBackup(null);
        await onSuccess(result, source);
      } catch (error) {
        onError(error instanceof Error ? error.message : 'Yedek geri yüklenemedi.');
      } finally {
        setBusy(false);
      }
    },
    [onError, onSuccess, restoreBackup],
  );

  const prepareRestore = useCallback(
    async (raw: string, source: 'file' | 'paste') => {
      try {
        const parsed = parseBackupJson(raw);
        if (hasExistingData) {
          setPendingBackup({
            raw,
            source,
            programs: parsed.workspace.programs.length,
            sessions: parsed.workspace.sessions.length,
            email: parsed.account?.email ?? null,
          });
          return;
        }
        await executeRestore(raw, source);
      } catch (error) {
        onError(error instanceof Error ? error.message : 'Yedek doğrulanamadı.');
      }
    },
    [executeRestore, hasExistingData, onError],
  );

  const importFromFile = useCallback(async () => {
    setBusy(true);
    try {
      const raw = await pickBackupFileText();
      if (!raw) return;
      await prepareRestore(raw, 'file');
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Yedek dosyası okunamadı.');
    } finally {
      setBusy(false);
    }
  }, [onError, prepareRestore]);

  const importFromPaste = useCallback(
    async (pasteText: string) => {
      await prepareRestore(pasteText, 'paste');
    },
    [prepareRestore],
  );

  const confirmPendingImport = useCallback(async () => {
    if (!pendingBackup) return;
    await executeRestore(pendingBackup.raw, pendingBackup.source);
  }, [executeRestore, pendingBackup]);

  const cancelPendingImport = useCallback(() => {
    setPendingBackup(null);
  }, []);

  return {
    busy,
    pendingBackup,
    importFromFile,
    importFromPaste,
    confirmPendingImport,
    cancelPendingImport,
  };
}
