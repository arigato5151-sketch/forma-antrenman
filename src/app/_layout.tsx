import { router, Stack, usePathname } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from '@/db/provider';
import { Suspense, useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { recordLastRoute } from '@/auth/auth';
import { AuthProvider, useAuth } from '@/auth/provider';
import { initializeDatabase } from '@/db/database';
import { colors } from '@/theme';

export const unstable_settings = {
  anchor: '(tabs)',
};

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  return (
    <View style={styles.errorScreen}>
      <StatusBar style="light" />
      <Text style={styles.errorTitle}>Bir sorun oluştu</Text>
      <Text style={styles.errorMessage}>
        {error?.message || 'Uygulama beklenmedik bir hatayla karşılaştı.'}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => void retry()}
        style={styles.errorButton}
      >
        <Text style={styles.errorButtonText}>Tekrar dene</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <SQLiteProvider databaseName="forma.db" onInit={initializeDatabase} useSuspense>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </SQLiteProvider>
    </Suspense>
  );
}

function AppShell() {
  const db = useSQLiteContext();
  const { loading, mode } = useAuth();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;
    const isAuthRoute = pathname === '/auth';
    if (mode === 'account' && isAuthRoute) {
      router.replace('/(tabs)');
      return;
    }
    if (!isAuthRoute && pathname && pathname !== '/_sitemap' && pathname !== '/+not-found') {
      void recordLastRoute(db, pathname).catch(() => {});
    }
  }, [db, loading, mode, pathname]);

  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="planner" options={{ headerShown: false }} />
        <Stack.Screen name="exercise/[id]" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}

function LoadingScreen() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.accentDark} size="large" />
      <Text style={styles.loadingText}>Egzersiz kütüphanesi hazırlanıyor</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loading: {
    alignItems: 'center',
    backgroundColor: colors.background,
    flex: 1,
    gap: 14,
    justifyContent: 'center',
  },
  loadingText: {
    color: colors.muted,
    fontSize: 14,
  },
  errorScreen: {
    alignItems: 'center',
    backgroundColor: colors.background,
    flex: 1,
    gap: 14,
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  errorTitle: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '900',
  },
  errorMessage: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  errorButton: {
    backgroundColor: colors.accent,
    borderRadius: 16,
    marginTop: 6,
    paddingHorizontal: 22,
    paddingVertical: 13,
  },
  errorButtonText: {
    color: colors.background,
    fontSize: 14,
    fontWeight: '900',
  },
});
