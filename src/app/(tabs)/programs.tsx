import { useCallback, useState } from 'react';
import { Link, router, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSQLiteContext } from 'expo-sqlite';

import { createProgram, getPrograms, type TrainingProgram } from '@/db/database';
import { colors, radius } from '@/theme';

export default function ProgramsScreen() {
  const db = useSQLiteContext();
  const [name, setName] = useState('');
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const refresh = useCallback(async () => setPrograms(await getPrograms(db)), [db]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const add = async () => {
    if (!name.trim()) return;
    const id = await createProgram(db, name);
    setName('');
    await refresh();
    router.push({ pathname: '/program/[id]', params: { id } });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>ANTRENMANINI PLANLA</Text>
        <Text style={styles.title}>Programlar</Text>
        <Text style={styles.subtitle}>Haftana uygun günleri ve hareketleri oluştur.</Text>
        <View style={styles.createCard}>
          <Text style={styles.cardTitle}>Yeni program</Text>
          <TextInput value={name} onChangeText={setName} placeholder="Örn. Güç antrenmanı" placeholderTextColor={colors.muted} style={styles.input} returnKeyType="done" onSubmitEditing={() => void add()} />
          <Pressable onPress={() => void add()} style={styles.primary}><Text style={styles.primaryText}>Program oluştur</Text></Pressable>
        </View>
        <Text style={styles.section}>Programlarım · {programs.length}</Text>
        {programs.length === 0 ? <Text style={styles.empty}>Henüz program yok. İlk programını yukarıdan oluştur.</Text> : programs.map((program) => (
          <Link key={program.id} href={{ pathname: '/program/[id]', params: { id: program.id } }} asChild>
            <Pressable style={styles.programCard}>
              <View style={styles.programMark}><Text style={styles.programMarkText}>▤</Text></View>
              <View style={styles.programCopy}><Text style={styles.cardTitle}>{program.name}</Text><Text style={styles.meta}>{program.dayCount} gün · {program.exerciseCount} hareket</Text></View>
              <Text style={styles.arrow}>›</Text>
            </Pressable>
          </Link>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: { alignSelf: 'center', gap: 13, maxWidth: 720, padding: 20, paddingBottom: 40, width: '100%' },
  eyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginTop: 12 },
  title: { color: colors.ink, fontSize: 32, fontWeight: '900', letterSpacing: -1 },
  subtitle: { color: colors.muted, fontSize: 13, marginTop: -7 },
  createCard: { backgroundColor: colors.dark, borderRadius: radius.card, gap: 12, marginTop: 10, padding: 18 },
  cardTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  input: { backgroundColor: colors.surface, borderRadius: radius.control, color: colors.ink, height: 48, paddingHorizontal: 14 },
  primary: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: radius.control, padding: 13 },
  primaryText: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  section: { color: colors.ink, fontSize: 17, fontWeight: '900', marginTop: 18 },
  empty: { backgroundColor: colors.surface, borderRadius: radius.card, color: colors.muted, lineHeight: 20, padding: 18 },
  programCard: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, flexDirection: 'row', gap: 12, padding: 15 },
  programMark: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: 12, height: 44, justifyContent: 'center', width: 44 },
  programMarkText: { color: colors.accentDark, fontSize: 20, fontWeight: '900' },
  programCopy: { flex: 1, gap: 5 },
  meta: { color: colors.muted, fontSize: 11 },
  arrow: { color: colors.muted, fontSize: 28 },
});
