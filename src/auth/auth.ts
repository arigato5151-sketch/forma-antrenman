import type { SQLiteDatabase } from 'expo-sqlite';

import {
  buildBackupJson,
  captureWorkspaceSnapshot,
  createEmptySnapshot,
  parseBackupJson,
  validateWorkspaceSnapshot,
  type BackupAccountData,
  type WorkspaceSnapshot,
} from '@/auth/backup';
import { hashPassword, verifyPassword } from '@/auth/crypto';
import {
  deleteAppSetting,
  getAppSetting,
  getWorkspaceCounts,
  setAppSetting,
  type WorkspaceCounts,
} from '@/db/database';
import { applyWorkspaceSnapshot } from '@/db/provider';

export const AUTH_KEY_MODE = 'auth.mode';
export const AUTH_KEY_ACTIVE_ACCOUNT_ID = 'auth.active_account_id';
export const RESUME_KEY_LAST_ROUTE = 'resume.last_route';
export const RESUME_KEY_LAST_UPDATED_AT = 'resume.last_updated_at';

export type AuthMode = 'uninitialized' | 'guest' | 'account' | 'signed_out';

export type PublicAccount = {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
};

export type AccountSummary = {
  id: string;
  fullName: string;
  email: string;
};

export type AuthSnapshot = {
  mode: AuthMode;
  account: PublicAccount | null;
  accounts: AccountSummary[];
  counts: WorkspaceCounts;
};

type AccountRow = {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  password_salt: string;
  created_at: string;
  updated_at: string;
  last_login_at: string;
  snapshot_json: string | null;
};

const makeAccountId = () => `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toPublicAccount(row: AccountRow): PublicAccount {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  };
}

function toBackupAccount(row: AccountRow): BackupAccountData {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    passwordHash: row.password_hash,
    passwordSalt: row.password_salt,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  };
}

function hasWorkspaceData(counts: WorkspaceCounts): boolean {
  return counts.programs > 0 || counts.sessions > 0 || counts.favorites > 0 || counts.notes > 0;
}

function parseAccountSnapshot(snapshotJson: string | null): WorkspaceSnapshot {
  if (!snapshotJson) return createEmptySnapshot();
  try {
    return validateWorkspaceSnapshot(JSON.parse(snapshotJson) as unknown);
  } catch {
    return createEmptySnapshot();
  }
}

async function getAccountRowById(db: SQLiteDatabase, id: string): Promise<AccountRow | null> {
  return db.getFirstAsync<AccountRow>('SELECT * FROM local_accounts WHERE id = ?', id);
}

async function getAccountRowByEmail(db: SQLiteDatabase, email: string): Promise<AccountRow | null> {
  return db.getFirstAsync<AccountRow>(
    'SELECT * FROM local_accounts WHERE email = ? COLLATE NOCASE',
    normalizeEmail(email),
  );
}

export async function readAuthState(db: SQLiteDatabase): Promise<AuthSnapshot> {
  const [rawMode, activeId, accountRows, counts] = await Promise.all([
    getAppSetting(db, AUTH_KEY_MODE),
    getAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID),
    db.getAllAsync<{ id: string; fullName: string; email: string }>(
      'SELECT id, full_name AS fullName, email FROM local_accounts ORDER BY last_login_at DESC',
    ),
    getWorkspaceCounts(db),
  ]);

  let mode: AuthMode = 'uninitialized';
  if (rawMode === 'guest' || rawMode === 'account' || rawMode === 'signed_out') {
    mode = rawMode;
  }

  let account: PublicAccount | null = null;
  if (mode === 'account') {
    if (activeId) {
      const row = await getAccountRowById(db, activeId);
      if (row) {
        account = toPublicAccount(row);
      } else {
        mode = 'signed_out';
        await setAppSetting(db, AUTH_KEY_MODE, 'signed_out');
        await deleteAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID);
      }
    } else {
      mode = 'signed_out';
      await setAppSetting(db, AUTH_KEY_MODE, 'signed_out');
    }
  }

  return {
    mode,
    account,
    accounts: accountRows,
    counts,
  };
}

export async function syncActiveAccountSnapshot(db: SQLiteDatabase): Promise<void> {
  const [mode, activeId] = await Promise.all([
    getAppSetting(db, AUTH_KEY_MODE),
    getAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID),
  ]);
  if (mode !== 'account' || !activeId) return;

  const exists = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM local_accounts WHERE id = ?',
    activeId,
  );
  if (!exists) return;

  const snapshot = await captureWorkspaceSnapshot(db);
  const now = new Date().toISOString();
  await db.runAsync(
    'UPDATE local_accounts SET snapshot_json = ?, updated_at = ? WHERE id = ?',
    JSON.stringify(snapshot),
    now,
    activeId,
  );
}

export async function registerAccount(
  db: SQLiteDatabase,
  input: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  },
): Promise<PublicAccount> {
  const fullName = input.fullName.trim();
  const email = normalizeEmail(input.email);
  const { password, confirmPassword } = input;

  if (fullName.length < 2) {
    throw new Error('Ad soyad en az 2 karakter olmalıdır.');
  }
  if (!emailRegex.test(email)) {
    throw new Error('Geçerli bir e-posta adresi girin.');
  }
  if (password.length < 6) {
    throw new Error('Şifre en az 6 karakter olmalıdır.');
  }
  if (password !== confirmPassword) {
    throw new Error('Şifreler birbiriyle eşleşmiyor.');
  }

  const existing = await getAccountRowByEmail(db, email);
  if (existing) {
    throw new Error('Bu e-posta adresi ile kayıtlı bir hesap zaten var. Giriş yapmayı deneyin.');
  }

  // Mevcut misafir veya güncelleme öncesi veriler yeni hesaba otomatik aktarılır.
  const currentSnapshot = await captureWorkspaceSnapshot(db);
  const { hash, salt } = hashPassword(password);
  const id = makeAccountId();
  const now = new Date().toISOString();

  await db.runAsync(
    `INSERT INTO local_accounts
      (id, full_name, email, password_hash, password_salt, created_at, updated_at, last_login_at, snapshot_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    fullName,
    email,
    hash,
    salt,
    now,
    now,
    now,
    JSON.stringify(currentSnapshot),
  );
  await setAppSetting(db, AUTH_KEY_MODE, 'account');
  await setAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID, id);

  return {
    id,
    fullName,
    email,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };
}

export async function signInAccount(
  db: SQLiteDatabase,
  input: { email: string; password: string },
): Promise<PublicAccount> {
  const email = normalizeEmail(input.email);
  const password = input.password;

  if (!emailRegex.test(email)) {
    throw new Error('Geçerli bir e-posta adresi girin.');
  }
  if (!password) {
    throw new Error('Şifrenizi girin.');
  }

  const account = await getAccountRowByEmail(db, email);
  if (!account || !verifyPassword(password, account.password_salt, account.password_hash)) {
    throw new Error('E-posta veya şifre hatalı.');
  }

  const [previousMode, currentCounts] = await Promise.all([
    getAppSetting(db, AUTH_KEY_MODE),
    getWorkspaceCounts(db),
  ]);

  const savedSnapshot = parseAccountSnapshot(account.snapshot_json);
  const shouldMergeGuest =
    (previousMode === 'guest' || previousMode === null || previousMode === 'uninitialized') &&
    hasWorkspaceData(currentCounts);

  if (shouldMergeGuest) {
    const guestSnapshot = await captureWorkspaceSnapshot(db);
    await applyWorkspaceSnapshot(db, savedSnapshot, 'replace');
    await applyWorkspaceSnapshot(db, guestSnapshot, 'merge');
  } else {
    await applyWorkspaceSnapshot(db, savedSnapshot, 'replace');
  }

  const refreshedSnapshot = await captureWorkspaceSnapshot(db);
  const now = new Date().toISOString();
  await db.runAsync(
    'UPDATE local_accounts SET last_login_at = ?, updated_at = ?, snapshot_json = ? WHERE id = ?',
    now,
    now,
    JSON.stringify(refreshedSnapshot),
    account.id,
  );
  await setAppSetting(db, AUTH_KEY_MODE, 'account');
  await setAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID, account.id);

  return {
    ...toPublicAccount(account),
    updatedAt: now,
    lastLoginAt: now,
  };
}

export async function continueAsGuest(db: SQLiteDatabase): Promise<void> {
  await setAppSetting(db, AUTH_KEY_MODE, 'guest');
  await deleteAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID);
}

export async function signOutAccount(db: SQLiteDatabase): Promise<void> {
  await syncActiveAccountSnapshot(db);
  await applyWorkspaceSnapshot(db, createEmptySnapshot(), 'replace');
  await setAppSetting(db, AUTH_KEY_MODE, 'signed_out');
  await deleteAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID);
}

export async function updateAccountProfile(
  db: SQLiteDatabase,
  accountId: string,
  fullNameInput: string,
): Promise<PublicAccount> {
  const fullName = fullNameInput.trim();
  if (fullName.length < 2) {
    throw new Error('Ad soyad en az 2 karakter olmalıdır.');
  }
  const now = new Date().toISOString();
  await db.runAsync(
    'UPDATE local_accounts SET full_name = ?, updated_at = ? WHERE id = ?',
    fullName,
    now,
    accountId,
  );
  const updated = await getAccountRowById(db, accountId);
  if (!updated) {
    throw new Error('Hesap bulunamadı.');
  }
  return toPublicAccount(updated);
}

export async function changeAccountPassword(
  db: SQLiteDatabase,
  accountId: string,
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
): Promise<void> {
  const account = await getAccountRowById(db, accountId);
  if (!account) {
    throw new Error('Hesap bulunamadı.');
  }
  if (!verifyPassword(currentPassword, account.password_salt, account.password_hash)) {
    throw new Error('Mevcut şifreniz hatalı.');
  }
  if (newPassword.length < 6) {
    throw new Error('Yeni şifre en az 6 karakter olmalıdır.');
  }
  if (newPassword !== confirmPassword) {
    throw new Error('Yeni şifreler birbiriyle eşleşmiyor.');
  }
  const { hash, salt } = hashPassword(newPassword);
  const now = new Date().toISOString();
  await db.runAsync(
    'UPDATE local_accounts SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?',
    hash,
    salt,
    now,
    accountId,
  );
}

export async function exportCurrentBackup(db: SQLiteDatabase): Promise<{ json: string; email: string | null }> {
  const [mode, activeId] = await Promise.all([
    getAppSetting(db, AUTH_KEY_MODE),
    getAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID),
  ]);

  let backupAccount: BackupAccountData | null = null;
  if (mode === 'account' && activeId) {
    await syncActiveAccountSnapshot(db);
    const row = await getAccountRowById(db, activeId);
    if (row) {
      backupAccount = toBackupAccount(row);
    }
  }

  const json = await buildBackupJson(db, backupAccount);
  return { json, email: backupAccount?.email ?? null };
}

export async function restoreFromBackupJson(
  db: SQLiteDatabase,
  rawJson: string,
): Promise<{ restoredAccount: PublicAccount | null; counts: WorkspaceCounts }> {
  const parsed = parseBackupJson(rawJson);
  await applyWorkspaceSnapshot(db, parsed.workspace, 'replace');

  const refreshedSnapshot = await captureWorkspaceSnapshot(db);
  const snapshotJson = JSON.stringify(refreshedSnapshot);

  let restoredAccount: PublicAccount | null = null;
  if (parsed.account) {
    const acc = parsed.account;
    await db.runAsync(
      `INSERT INTO local_accounts
        (id, full_name, email, password_hash, password_salt, created_at, updated_at, last_login_at, snapshot_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         full_name = excluded.full_name,
         password_hash = excluded.password_hash,
         password_salt = excluded.password_salt,
         updated_at = excluded.updated_at,
         last_login_at = excluded.last_login_at,
         snapshot_json = excluded.snapshot_json`,
      acc.id,
      acc.fullName,
      normalizeEmail(acc.email),
      acc.passwordHash,
      acc.passwordSalt,
      acc.createdAt,
      acc.updatedAt,
      acc.lastLoginAt,
      snapshotJson,
    );
    const saved = await getAccountRowByEmail(db, acc.email);
    if (saved) {
      restoredAccount = toPublicAccount(saved);
      await setAppSetting(db, AUTH_KEY_MODE, 'account');
      await setAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID, saved.id);
    }
  } else {
    const [mode, activeId] = await Promise.all([
      getAppSetting(db, AUTH_KEY_MODE),
      getAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID),
    ]);
    if (mode === 'account' && activeId) {
      await db.runAsync(
        'UPDATE local_accounts SET snapshot_json = ?, updated_at = ? WHERE id = ?',
        snapshotJson,
        new Date().toISOString(),
        activeId,
      );
      const saved = await getAccountRowById(db, activeId);
      if (saved) restoredAccount = toPublicAccount(saved);
    } else {
      await setAppSetting(db, AUTH_KEY_MODE, 'guest');
      await deleteAppSetting(db, AUTH_KEY_ACTIVE_ACCOUNT_ID);
    }
  }

  const counts = await getWorkspaceCounts(db);
  return { restoredAccount, counts };
}

export async function recordLastRoute(db: SQLiteDatabase, route: string): Promise<void> {
  if (!route || route.startsWith('/auth')) return;
  await Promise.all([
    setAppSetting(db, RESUME_KEY_LAST_ROUTE, route),
    setAppSetting(db, RESUME_KEY_LAST_UPDATED_AT, new Date().toISOString()),
  ]);
}
