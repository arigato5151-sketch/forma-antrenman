import { useCallback, useMemo, useState } from 'react';
import { Link, Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSQLiteContext } from 'expo-sqlite';

import { addPlannedExercise, getExercises, getPlannedExercises, getTrainingDay, removePlannedExercise, startWorkout, updatePlannedExercise, type PlannedExercise, type TrainingDay } from '@/db/database';
import { equipmentLabel, muscleLabel } from '@/data/labels';
import type { Exercise } from '@/data/types';
import { colors, radius } from '@/theme';

export default function TrainingDayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const [day, setDay] = useState<TrainingDay | null>(null);
  const [planned, setPlanned] = useState<PlannedExercise[]>([]);
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [search, setSearch] = useState('');
  const refresh = useCallback(async () => {
    const [dayRow, plannedRows, allExercises] = await Promise.all([getTrainingDay(db, id), getPlannedExercises(db, id), getExercises(db)]);
    setDay(dayRow);
    setPlanned(plannedRows);
    setLibrary(allExercises);
  }, [db, id]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  const candidates = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr');
    const inPlan = new Set(planned.map((item) => item.id));
    return library.filter((item) => !inPlan.has(item.id) && (!q || `${item.name} ${item.primaryMuscles.join(' ')} ${item.equipment.join(' ')}`.toLocaleLowerCase('tr').includes(q))).slice(0, 12);
  }, [library, planned, search]);

  const add = async (exercise: Exercise) => { await addPlannedExercise(db, id, exercise.id); await refresh(); };
  const change = async (exercise: PlannedExercise, field: 'sets' | 'reps' | 'rest_seconds', amount: number) => {
    const current = field === 'sets' ? exercise.sets : field === 'reps' ? exercise.reps : exercise.restSeconds;
    const minimum = field === 'rest_seconds' ? 15 : 1;
    await updatePlannedExercise(db, exercise.planId, field, Math.max(minimum, current + amount));
    await refresh();
  };
  const begin = async () => { const sessionId = await startWorkout(db, id); router.push({ pathname: '/workout/[id]', params: { id: sessionId } }); };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ title: day?.name ?? 'Antrenman günü', headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Link href={day ? { pathname: '/program/[id]', params: { id: day.programId } } : '/(tabs)/programs'} style={styles.back}>‹  Programa dön</Link>
        <Text style={styles.eyebrow}>PROGRAM GÜNÜ</Text>
        <Text style={styles.title}>{day?.name ?? 'Antrenman günü'}</Text>
        <Text style={styles.subtitle}>Hareket ekle, hedef set ve tekrarları ayarla.</Text>
        {planned.map((exercise, index) => (
          <View key={exercise.planId} style={styles.exerciseCard}>
            <View style={styles.exerciseTop}><Text style={styles.exerciseIndex}>{String(index + 1).padStart(2, '0')}</Text><Text style={styles.exerciseName}>{exercise.name}</Text><Pressable onPress={() => void removePlannedExercise(db, exercise.planId).then(refresh)}><Text style={styles.remove}>Kaldır</Text></Pressable></View>
            <Text style={styles.meta}>{exercise.primaryMuscles.map(muscleLabel).join(' · ')}{exercise.equipment.length ? ` · ${exercise.equipment.map(equipmentLabel).join(', ')}` : ''}</Text>
            <View style={styles.controls}>
              <NumberControl label="Set" value={exercise.sets} onMinus={() => void change(exercise, 'sets', -1)} onPlus={() => void change(exercise, 'sets', 1)} />
              <NumberControl label="Tekrar" value={exercise.reps} onMinus={() => void change(exercise, 'reps', -1)} onPlus={() => void change(exercise, 'reps', 1)} />
              <NumberControl label="Dinlenme" value={exercise.restSeconds} suffix="sn" onMinus={() => void change(exercise, 'rest_seconds', -15)} onPlus={() => void change(exercise, 'rest_seconds', 15)} />
            </View>
          </View>
        ))}
        <View style={styles.pickerCard}>
          <Text style={styles.section}>Hareket ekle</Text>
          <TextInput value={search} onChangeText={setSearch} placeholder="Egzersiz veya kas ara" placeholderTextColor={colors.muted} style={styles.input} />
          {candidates.map((exercise) => (
            <Pressable key={exercise.id} onPress={() => void add(exercise)} style={styles.resultRow}>
              <View style={styles.resultCopy}><Text style={styles.resultName}>{exercise.name}</Text><Text style={styles.meta}>{exercise.primaryMuscles.slice(0, 2).map(muscleLabel).join(' · ')}</Text></View>
              <Text style={styles.addMark}>＋</Text>
            </Pressable>
          ))}
          {candidates.length === 0 ? <Text style={styles.meta}>Uygun başka hareket bulunamadı.</Text> : null}
        </View>
        {planned.length > 0 ? <Pressable onPress={() => void begin()} style={styles.start}><Text style={styles.startText}>Antrenmanı başlat  →</Text></Pressable> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function NumberControl({ label, value, suffix, onMinus, onPlus }: { label: string; value: number; suffix?: string; onMinus: () => void; onPlus: () => void }) {
  return <View style={styles.control}><Text style={styles.controlLabel}>{label}</Text><View style={styles.controlRow}><Pressable onPress={onMinus} style={styles.step}><Text style={styles.stepText}>−</Text></Pressable><Text style={styles.controlValue}>{value}{suffix ? ` ${suffix}` : ''}</Text><Pressable onPress={onPlus} style={styles.step}><Text style={styles.stepText}>＋</Text></Pressable></View></View>;
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: { alignSelf: 'center', gap: 13, maxWidth: 720, padding: 20, paddingBottom: 40, width: '100%' },
  back: { color: colors.accentDark, fontSize: 13, fontWeight: '800', marginBottom: 8, marginTop: 8 },
  eyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 32, fontWeight: '900', letterSpacing: -1 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  exerciseCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, gap: 9, padding: 15 },
  exerciseTop: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  exerciseIndex: { color: colors.accentDark, fontSize: 12, fontWeight: '900' },
  exerciseName: { color: colors.ink, flex: 1, fontSize: 14, fontWeight: '900' },
  remove: { color: '#A44D40', fontSize: 11, fontWeight: '800', padding: 5 },
  meta: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  controls: { flexDirection: 'row', gap: 6, justifyContent: 'space-between', marginTop: 3 },
  control: { flex: 1, gap: 5 },
  controlLabel: { color: colors.muted, fontSize: 9, fontWeight: '800', textAlign: 'center' },
  controlRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 5 },
  step: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: 9, height: 29, justifyContent: 'center', width: 29 },
  stepText: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  controlValue: { color: colors.ink, fontSize: 11, fontWeight: '900', minWidth: 34, textAlign: 'center' },
  pickerCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, gap: 10, marginTop: 8, padding: 15 },
  section: { color: colors.ink, fontSize: 17, fontWeight: '900' },
  input: { backgroundColor: colors.background, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, color: colors.ink, height: 46, paddingHorizontal: 13 },
  resultRow: { alignItems: 'center', borderTopColor: colors.line, borderTopWidth: 1, flexDirection: 'row', gap: 10, paddingTop: 10 },
  resultCopy: { flex: 1, gap: 3 },
  resultName: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  addMark: { color: colors.accentDark, fontSize: 21, fontWeight: '900' },
  start: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: radius.control, marginTop: 5, padding: 16 },
  startText: { color: colors.ink, fontSize: 14, fontWeight: '900' },
});
