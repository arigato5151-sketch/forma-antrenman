import { Tabs } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { colors } from '@/theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: styles.label,
        tabBarStyle: styles.bar,
        tabBarActiveBackgroundColor: colors.accent,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Egzersizler',
          tabBarIcon: ({ color }) => <Text style={[styles.icon, { color }]}>✳</Text>,
        }}
      />
      <Tabs.Screen
        name="programs"
        options={{
          title: 'Programlar',
          tabBarIcon: ({ color }) => <Text style={[styles.icon, { color }]}>▤</Text>,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Geçmiş',
          tabBarIcon: ({ color }) => <Text style={[styles.icon, { color }]}>▥</Text>,
        }}
      />
      <Tabs.Screen
        name="coach"
        options={{
          title: 'Koç',
          tabBarIcon: ({ color }) => <Text style={[styles.icon, { color }]}>✦</Text>,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Ayarlar',
          tabBarIcon: ({ color }) => <Text style={[styles.icon, { color }]}>⚙</Text>,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.line,
    height: 76,
    paddingBottom: 12,
    paddingTop: 8,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
  },
  icon: {
    fontSize: 18,
    fontWeight: '800',
  },
});
