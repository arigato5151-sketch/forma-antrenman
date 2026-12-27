import { useCallback, useState } from 'react';
import { Link, Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExerciseThumb } from '@/components/ExerciseMedia';
import { ProgramScienceCard } from '@/components/ProgramScienceCard';
import {
  createTrainingDay,
  getPlannedExercises,
  getProgram,
  getProgramDays,
  type PlannedExercise,
  type TrainingDay,
} from '@/db/database';
import { useSQLiteContext } from '@/db/provider';
import { colors, radius } from '@/theme';

type DayWithExercises = TrainingDay & { exercises: PlannedExercise[] };

export default function ProgramDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const [name, setName] = useState('');
  const [programName, setProgramName] = useState('Program');
  const [days, setDays] = useState<DayWithExercises[]>([]);

  const refresh = useCallback(async () => {
    const [program, dayRows] = await Promise.all([getProgram(db, id), getProgramDays(db, id)]);
    const exercisesByDay = await Promise.all(dayRows.map((day) => getPlannedExercises(db, day.id)));
    setProgramName(program?.name ?? 'Program');
    setDays(dayRows.map((day, index) => ({ ...day, exercises: exercisesByDay[index] ?? [] })));
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const addDay = async () => {
    const dayName = name.trim() || `Gün ${days.length + 1}`;
    const dayId = await createTrainingDay(db, id, dayName);
    setName('');
    router.push({ pathname: '/program/day/[id]', params: { id: dayId } });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ title: programName, headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Link href="/(tabs)/programs" style={styles.back}>‹  Programlar</Link>
        <Text style={styles.eyebrow}>ANTRENMAN PROGRAMI</Text>
        <Text style={styles.title}>{programName}</Text>
        <Text style={styles.subtitle}>Antrenman günlerini ve her gündeki hareketleri incele veya düzenle.</Text>
        <ProgramScienceCard days={days} />
        <View style={styles.addCard}>
          <Text style={styles.cardTitle}>Yeni antrenman günü</Text>
          <TextInput
            accessibilityLabel="Gün adı"
            value={name}
            onChangeText={setName}
            placeholder={`Gün ${days.length + 1} · ör. Üst vücut`}
            placeholderTextColor={colors.muted}
            style={styles.input}
            returnKeyType="done"
            onSubmitEditing={() => void addDay()}
          />
          <Pressable accessibilityRole="button" onPress={() => void addDay()} style={styles.primary}>
            <Text style={styles.primaryText}>Günü ekle</Text>
          </Pressable>
        </View>
        <Text style={styles.section}>Program günleri · {days.length}</Text>
        {days.length === 0 ? (
          <Text style={styles.empty}>Örneğin “Pazartesi · Üst vücut” adında bir gün ekle.</Text>
        ) : (
          days.map((day, index) => (
            <View key={day.id} style={styles.dayCard}>
              <Link href={{ pathname: '/program/day/[id]', params: { id: day.id } }} asChild>
                <Pressable style={styles.dayHeader}>
                  <View style={styles.dayNumber}>
                    <Text style={styles.dayNumberText}>{String(index + 1).padStart(2, '0')}</Text>
                  </View>
                  <View style={styles.dayHeaderCopy}>
                    <Text style={styles.cardTitle}>{day.name}</Text>
                    <Text style={styles.dayMeta}>{day.exercises.length} hareket</Text>
                  </View>
                  <Text style={styles.arrow}>›</Text>
                </Pressable>
              </Link>

              {day.exercises.length > 0 ? (
                <View style={styles.exerciseList}>
                  {day.exercises.map((exercise) => (
                    <Link
                      key={exercise.planId}
                      href={{ pathname: '/exercise/[id]', params: { id: exercise.id } }}
                      asChild
                    >
                      <Pressable accessibilityRole="button" style={styles.exerciseRow}>
                        <ExerciseThumb exerciseId={exercise.id} size={44} />
                        <View style={styles.exerciseCopy}>
                          <Text style={styles.exerciseName} numberOfLines={1}>{exercise.name}</Text>
                          <Text style={styles.exercisePrescription}>
                            {exercise.sets} set × {exercise.durationSeconds ? `${exercise.durationSeconds} sn` : `${exercise.reps} tekrar`} · {exercise.restSeconds} sn
                          </Text>
                        </View>
                        <Text style={styles.exerciseArrow}>›</Text>
                      </Pressable>
                    </Link>
                  ))}
                </View>
              ) : (
                <Text style={styles.noMoves}>Henüz hareket eklenmedi.</Text>
              )}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: { alignSelf: 'center', gap: 13, maxWidth: 720, padding: 20, paddingBottom: 40, width: '100%' },
  back: { color: colors.accentDark, fontSize: 13, fontWeight: '800', marginBottom: 8, marginTop: 8 },
  eyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 32, fontWeight: '900', letterSpacing: -1 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  addCard: { backgroundColor: colors.dark, borderRadius: radius.card, gap: 12, marginTop: 10, padding: 18 },
  cardTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  input: { backgroundColor: colors.surface, borderRadius: radius.control, color: colors.ink, height: 48, paddingHorizontal: 14 },
  primary: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: radius.control, padding: 13 },
  primaryText: { color: colors.background, fontSize: 13, fontWeight: '900' },
  section: { color: colors.ink, fontSize: 17, fontWeight: '900', marginTop: 18 },
  empty: { backgroundColor: colors.surface, borderRadius: radius.card, color: colors.muted, lineHeight: 20, padding: 18 },
  dayCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, gap: 10, padding: 15 },
  dayHeader: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  dayHeaderCopy: { flex: 1, gap: 2 },
  dayMeta: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  dayNumber: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: 12, height: 42, justifyContent: 'center', width: 42 },
  dayNumberText: { color: colors.accentDark, fontSize: 13, fontWeight: '900' },
  arrow: { color: colors.muted, fontSize: 28 },
  exerciseList: { borderTopColor: colors.line, borderTopWidth: 1, gap: 8, paddingTop: 10 },
  exerciseRow: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  exerciseCopy: { flex: 1, gap: 2 },
  exerciseName: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  exercisePrescription: { color: colors.accentDark, fontSize: 11, fontWeight: '700' },
  exerciseArrow: { color: colors.muted, fontSize: 20 },
  noMoves: { borderTopColor: colors.line, borderTopWidth: 1, color: colors.muted, fontSize: 11, paddingTop: 10 },
});
