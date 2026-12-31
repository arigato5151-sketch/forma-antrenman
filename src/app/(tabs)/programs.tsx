import { useCallback, useState } from 'react';
import { Link, router, useFocusEffect } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSQLiteContext } from '@/db/provider';

import { ResumeBanner } from '@/components/ResumeBanner';
import { createProgram, getPrograms, type TrainingProgram } from '@/db/database';
import { colors, radius } from '@/theme';

export default function ProgramsScreen() {
  const db = useSQLiteContext();
  const [name, setName] = useState('');
  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const rows = await getPrograms(db);
      setPrograms(rows);
      setError('');
    } catch {
      setError('Programlar yüklenemedi. Tekrar dene.');
    }
  }, [db]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const add = async () => {
    if (!name.trim()) return;
    try {
      setError('');
      const id = await createProgram(db, name);
      setName('');
      await refresh();
      router.push({ pathname: '/program/[id]', params: { id } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Program oluşturulamadı.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>ANTRENMANINI PLANLA</Text>
        <Text style={styles.title}>Programlar</Text>
        <Text style={styles.subtitle}>Haftana uygun günleri ve hareketleri oluştur.</Text>
        <ResumeBanner compact />
        <Link href="/planner" asChild>
          <Pressable style={styles.programCard}>
            <View style={styles.programCopy}>
              <Text style={styles.cardTitle}>Bana program hazırla</Text>
              <Text style={styles.meta}>Hedefine ve ekipmanına göre düzenlenebilir taslak</Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
        </Link>
        <Link href={{ pathname: '/coach', params: { mode: 'program' } }} asChild>
          <Pressable style={styles.aiProgramCard}>
            <View style={styles.aiMark}><Text style={styles.aiMarkText}>✦</Text></View>
            <View style={styles.programCopy}>
              <Text style={styles.cardTitle}>AI Koç ile program hazırla</Text>
              <Text style={styles.meta}>Sana sorular sorarak kişisel program oluşturur ve kaydeder</Text>
            </View>
            <Text style={styles.aiArrow}>›</Text>
          </Pressable>
        </Link>
        <View style={styles.createCard}>
          <Text style={styles.cardTitle}>Yeni program</Text>
          <TextInput accessibilityLabel="Program adı" value={name} onChangeText={setName} placeholder="Örn. Güç antrenmanı" placeholderTextColor={colors.muted} style={styles.input} returnKeyType="done" onSubmitEditing={() => void add()} />
          <Pressable accessibilityRole="button" onPress={() => void add()} style={styles.primary}><Text style={styles.primaryText}>Program oluştur</Text></Pressable>
        </View>
        {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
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
  primaryText: { color: colors.background, fontSize: 13, fontWeight: '900' },
  section: { color: colors.ink, fontSize: 17, fontWeight: '900', marginTop: 18 },
  empty: { backgroundColor: colors.surface, borderRadius: radius.card, color: colors.muted, lineHeight: 20, padding: 18 },
  errorText: { backgroundColor: 'rgba(197, 78, 68, 0.18)', borderRadius: radius.control, color: '#FFB4AC', fontSize: 12, fontWeight: '700', lineHeight: 18, padding: 12 },
  programCard: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, flexDirection: 'row', gap: 12, padding: 15 },
  aiProgramCard: { alignItems: 'center', backgroundColor: 'rgba(198, 243, 107, 0.1)', borderColor: colors.accent, borderRadius: radius.card, borderWidth: 1, flexDirection: 'row', gap: 12, padding: 15 },
  aiMark: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: 12, height: 42, justifyContent: 'center', width: 42 },
  aiMarkText: { color: colors.background, fontSize: 19, fontWeight: '900' },
  aiArrow: { color: colors.accent, fontSize: 28 },
  programMark: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: 12, height: 44, justifyContent: 'center', width: 44 },
  programMarkText: { color: colors.accentDark, fontSize: 20, fontWeight: '900' },
  programCopy: { flex: 1, gap: 5 },
  meta: { color: colors.muted, fontSize: 11 },
  arrow: { color: colors.muted, fontSize: 28 },
});
