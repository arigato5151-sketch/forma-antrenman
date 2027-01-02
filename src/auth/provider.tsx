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
import type { BackupAccountData } from '@/auth/backup';
import { supabase } from '@/cloud/supabase';
import { CLOUD_LAST_SYNCED_KEY, deleteCloudAccount, syncWorkspaceWithCloud } from '@/cloud/sync';
import { getAppSetting, type WorkspaceCounts } from '@/db/database';
import { useSQLiteContext } from '@/db/provider';

export type CloudUser = {
  id: string;
  email: string;
  fullName: string;
};

type AuthContextValue = {
  loading: boolean;
  mode: AuthMode;
  account: PublicAccount | null;
  accounts: AccountSummary[];
  counts: WorkspaceCounts;
  cloudUser: CloudUser | null;
  cloudSyncing: boolean;
  lastSyncedAt: string | null;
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
  restoreBackup: (rawJson: string) => Promise<{
    restoredAccount: PublicAccount | null;
    backupProfile: BackupAccountData | null;
    counts: WorkspaceCounts;
  }>;
  syncSnapshot: () => Promise<void>;
  cloudSignUp: (input: { fullName: string; email: string; password: string }) => Promise<void>;
  cloudSignIn: (input: { email: string; password: string }) => Promise<void>;
  cloudSignOut: () => Promise<void>;
  cloudResetPassword: (email: string) => Promise<void>;
  cloudDeleteAccount: () => Promise<void>;
  syncNow: () => Promise<void>;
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
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [state, syncedAt] = await Promise.all([
      readAuthState(db),
      getAppSetting(db, CLOUD_LAST_SYNCED_KEY),
    ]);
    setMode(state.mode);
    setAccount(state.account);
    setAccounts(state.accounts);
    setCounts(state.counts);
    setLastSyncedAt(syncedAt);
    setLoading(false);
  }, [db]);

  const runCloudSync = useCallback(
    async (userId: string) => {
      setCloudSyncing(true);
      try {
        const result = await syncWorkspaceWithCloud(db, userId);
        setLastSyncedAt(result.syncedAt);
        await refresh();
      } finally {
        setCloudSyncing(false);
      }
    },
    [db, refresh],
  );

  useEffect(() => {
    let active = true;
    void Promise.all([readAuthState(db), getAppSetting(db, CLOUD_LAST_SYNCED_KEY)]).then(
      ([state, syncedAt]) => {
        if (!active) return;
        setMode(state.mode);
        setAccount(state.account);
        setAccounts(state.accounts);
        setCounts(state.counts);
        setLastSyncedAt(syncedAt);
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [db]);

  useEffect(() => {
    let active = true;
    const mapUser = (user: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null): CloudUser | null => {
      if (!user) return null;
      return {
        id: user.id,
        email: user.email ?? '',
        fullName: typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '',
      };
    };

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setCloudUser(mapUser(data.session?.user ?? null));
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const mapped = mapUser(session?.user ?? null);
      setCloudUser(mapped);
      if (event === 'SIGNED_IN' && mapped) {
        void runCloudSync(mapped.id).catch(() => {});
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [runCloudSync]);

  const syncSnapshot = useCallback(async () => {
    await syncActiveAccountSnapshot(db).catch(() => {});
  }, [db]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        void syncActiveAccountSnapshot(db).catch(() => {});
      } else if (nextState === 'active' && cloudUser) {
        const lastMs = lastSyncedAt ? Date.parse(lastSyncedAt) : 0;
        if (!lastMs || Date.now() - lastMs > 60_000) {
          void runCloudSync(cloudUser.id).catch(() => {});
        }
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
  }, [cloudUser, db, lastSyncedAt, runCloudSync]);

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

  const cloudSignUp = useCallback(async (input: { fullName: string; email: string; password: string }) => {
    const email = input.email.trim().toLowerCase();
    const fullName = input.fullName.trim();
    if (fullName.length < 2) throw new Error('Ad soyad en az 2 karakter olmalıdır.');
    if (!email.includes('@')) throw new Error('Geçerli bir e-posta adresi gir.');
    if (input.password.length < 6) throw new Error('Şifre en az 6 karakter olmalıdır.');
    const { data, error } = await supabase.auth.signUp({
      email,
      password: input.password,
      options: { data: { full_name: fullName } },
    });
    if (error) throw new Error(error.message);
    if (data.user && data.session) {
      await runCloudSync(data.user.id);
    }
  }, [runCloudSync]);

  const cloudSignIn = useCallback(async (input: { email: string; password: string }) => {
    const email = input.email.trim().toLowerCase();
    if (!email.includes('@')) throw new Error('Geçerli bir e-posta adresi gir.');
    if (!input.password) throw new Error('Şifreni gir.');
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password: input.password,
    });
    if (error) throw new Error(error.message);
    if (data.user) {
      await runCloudSync(data.user.id);
    }
  }, [runCloudSync]);

  const cloudSignOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    setCloudUser(null);
  }, []);

  const cloudResetPassword = useCallback(async (emailInput: string) => {
    const email = emailInput.trim().toLowerCase();
    if (!email.includes('@')) throw new Error('Şifre sıfırlamak için geçerli bir e-posta gir.');
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) throw new Error(error.message);
  }, []);

  const cloudDeleteAccount = useCallback(async () => {
    if (!cloudUser) throw new Error('Önce bulut hesabına giriş yap.');
    await deleteCloudAccount(db);
    setCloudUser(null);
    setLastSyncedAt(null);
    await refresh();
  }, [cloudUser, db, refresh]);

  const syncNow = useCallback(async () => {
    if (!cloudUser) throw new Error('Önce bulut hesabına giriş yap.');
    await runCloudSync(cloudUser.id);
  }, [cloudUser, runCloudSync]);

  return (
    <AuthContext.Provider
      value={{
        loading,
        mode,
        account,
        accounts,
        counts,
        cloudUser,
        cloudSyncing,
        lastSyncedAt,
        refresh,
        register,
        signIn,
        continueAsGuest,
        signOut,
        updateProfile,
        changePassword,
        restoreBackup,
        syncSnapshot,
        cloudSignUp,
        cloudSignIn,
        cloudSignOut,
        cloudResetPassword,
        cloudDeleteAccount,
        syncNow,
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
