import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme';

export default function NotFoundScreen() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: 'Sayfa bulunamadı' }} />
      <Text style={styles.title}>Bu sayfa bulunamadı.</Text>
      <Link href="/" style={styles.link}>Egzersiz kütüphanesine dön</Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', backgroundColor: colors.background, flex: 1, gap: 14, justifyContent: 'center', padding: 24 },
  title: { color: colors.ink, fontSize: 20, fontWeight: '900' },
  link: { color: colors.accentDark, fontSize: 14, fontWeight: '800' },
});
