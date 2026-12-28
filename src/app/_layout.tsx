import { router, Stack, usePathname } from 'expo-router';
import { SQLiteProvider, useSQLiteContext } from '@/db/provider';
import { Suspense, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { recordLastRoute } from '@/auth/auth';
import { AuthProvider, useAuth } from '@/auth/provider';
import { initializeDatabase } from '@/db/database';
import { colors } from '@/theme';

export const unstable_settings = {
  anchor: '(tabs)',
};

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
    if ((mode === 'uninitialized' || mode === 'signed_out') && !isAuthRoute) {
      router.replace('/auth');
      return;
    }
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
      <StatusBar style="dark" />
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
});
