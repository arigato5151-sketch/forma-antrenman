import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import {
  continueAsGuest as continueAsGuestService,
  readAuthState,
  registerAccount as registerAccountService,
  restoreFromBackupJson as restoreFromBackupJsonService,
  signInAccount as signInAccountService,
  signOutAccount as signOutAccountService,
  syncActiveAccountSnapshot,
  updateAccountProfile as updateAccountProfileService,
  changeAccountPassword as changeAccountPasswordService,
  type AccountSummary,
  type AuthMode,
  type PublicAccount,
} from '@/auth/auth';
import type { WorkspaceCounts } from '@/db/database';
import { useSQLiteContext } from '@/db/provider';

type AuthContextValue = {
  loading: boolean;
  mode: AuthMode;
  account: PublicAccount | null;
  accounts: AccountSummary[];
  counts: WorkspaceCounts;
  refresh: () => Promise<void>;
  register: (input: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) => Promise<PublicAccount>;
  signIn: (input: { email: string; password: string }) => Promise<PublicAccount>;
  continueAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (fullName: string) => Promise<PublicAccount>;
  changePassword: (currentPassword: string, newPassword: string, confirmPassword: string) => Promise<void>;
  restoreBackup: (rawJson: string) => Promise<{ restoredAccount: PublicAccount | null; counts: WorkspaceCounts }>;
  syncSnapshot: () => Promise<void>;
};

const EMPTY_COUNTS: WorkspaceCounts = { programs: 0, sessions: 0, favorites: 0, notes: 0 };

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<AuthMode>('uninitialized');
  const [account, setAccount] = useState<PublicAccount | null>(null);
  const [accounts, setAccounts] = useState<AccountSummary[]>([]);
  const [counts, setCounts] = useState<WorkspaceCounts>(EMPTY_COUNTS);

  const refresh = useCallback(async () => {
    const state = await readAuthState(db);
    setMode(state.mode);
    setAccount(state.account);
    setAccounts(state.accounts);
    setCounts(state.counts);
    setLoading(false);
  }, [db]);

  useEffect(() => {
    let active = true;
    void readAuthState(db).then((state) => {
      if (!active) return;
      setMode(state.mode);
      setAccount(state.account);
      setAccounts(state.accounts);
      setCounts(state.counts);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [db]);

  const syncSnapshot = useCallback(async () => {
    await syncActiveAccountSnapshot(db).catch(() => {});
  }, [db]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        void syncActiveAccountSnapshot(db).catch(() => {});
      }
    });

    let cleanupVisibility: (() => void) | undefined;
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const onVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          void syncActiveAccountSnapshot(db).catch(() => {});
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      cleanupVisibility = () => document.removeEventListener('visibilitychange', onVisibilityChange);
    }

    return () => {
      subscription.remove();
      cleanupVisibility?.();
    };
  }, [db]);

  const register = useCallback(
    async (input: { fullName: string; email: string; password: string; confirmPassword: string }) => {
      const created = await registerAccountService(db, input);
      await refresh();
      return created;
    },
    [db, refresh],
  );

  const signIn = useCallback(
    async (input: { email: string; password: string }) => {
      const signed = await signInAccountService(db, input);
      await refresh();
      return signed;
    },
    [db, refresh],
  );

  const continueAsGuest = useCallback(async () => {
    await continueAsGuestService(db);
    await refresh();
  }, [db, refresh]);

  const signOut = useCallback(async () => {
    await signOutAccountService(db);
    await refresh();
  }, [db, refresh]);

  const updateProfile = useCallback(
    async (fullName: string) => {
      if (!account) throw new Error('Önce giriş yapın.');
      const updated = await updateAccountProfileService(db, account.id, fullName);
      await refresh();
      return updated;
    },
    [account, db, refresh],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string, confirmPassword: string) => {
      if (!account) throw new Error('Önce giriş yapın.');
      await changeAccountPasswordService(db, account.id, currentPassword, newPassword, confirmPassword);
    },
    [account, db],
  );

  const restoreBackup = useCallback(
    async (rawJson: string) => {
      const result = await restoreFromBackupJsonService(db, rawJson);
      await refresh();
      return result;
    },
    [db, refresh],
  );

  return (
    <AuthContext.Provider
      value={{
        loading,
        mode,
        account,
        accounts,
        counts,
        refresh,
        register,
        signIn,
        continueAsGuest,
        signOut,
        updateProfile,
        changePassword,
        restoreBackup,
        syncSnapshot,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth yalnızca AuthProvider içinde kullanılabilir.');
  }
  return value;
}
