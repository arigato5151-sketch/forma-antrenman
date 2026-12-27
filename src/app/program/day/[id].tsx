import { useCallback, useMemo, useState } from 'react';
import { Link, Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExerciseAnimationPreview, ExerciseThumb } from '@/components/ExerciseMedia';
import { equipmentSummary, muscleLabel, muscleSummary } from '@/data/labels';
import { englishExerciseName, exerciseName } from '@/data/localization';
import type { Exercise } from '@/data/types';
import {
  addPlannedExercise,
  getExercises,
  getPlannedExercises,
  getTrainingDay,
  removePlannedExercise,
  startWorkout,
  updatePlannedExercise,
  type PlannedExercise,
  type TrainingDay,
} from '@/db/database';
import { useSQLiteContext } from '@/db/provider';
import { colors, radius } from '@/theme';

export default function TrainingDayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const router = useRouter();
  const [day, setDay] = useState<TrainingDay | null>(null);
  const [planned, setPlanned] = useState<PlannedExercise[]>([]);
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [search, setSearch] = useState('');
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [dayRow, plannedRows, allExercises] = await Promise.all([
      getTrainingDay(db, id),
      getPlannedExercises(db, id),
      getExercises(db),
    ]);
    setDay(dayRow);
    setPlanned(plannedRows);
    setLibrary(allExercises);
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const candidates = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr');
    const inPlan = new Set(planned.map((item) => item.id));
    return library
      .filter(
        (item) =>
          !inPlan.has(item.id) &&
          (!q ||
            `${exerciseName(item)} ${item.name.toLowerCase()} ${item.primaryMuscles.map(muscleLabel).join(' ')} ${item.equipment.join(' ')}`
              .toLocaleLowerCase('tr')
              .includes(q)),
      )
      .slice(0, 12);
  }, [library, planned, search]);

  const add = async (exercise: Exercise) => {
    await addPlannedExercise(db, id, exercise.id);
    await refresh();
  };

  const change = async (
    exercise: PlannedExercise,
    field: 'sets' | 'reps' | 'duration_seconds' | 'rest_seconds',
    amount: number,
  ) => {
    const current =
      field === 'sets'
        ? exercise.sets
        : field === 'reps'
          ? exercise.reps
          : field === 'duration_seconds'
            ? exercise.durationSeconds ?? 0
            : exercise.restSeconds;
    const minimum = field === 'rest_seconds' ? 15 : field === 'duration_seconds' ? 5 : 1;
    await updatePlannedExercise(db, exercise.planId, field, Math.max(minimum, current + amount));
    await refresh();
  };

  const begin = async () => {
    const sessionId = await startWorkout(db, id);
    router.push({ pathname: '/workout/[id]', params: { id: sessionId } });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ title: day?.name ?? 'Antrenman günü', headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Link href={day ? { pathname: '/program/[id]', params: { id: day.programId } } : '/(tabs)/programs'} style={styles.back}>
          ‹  Programa dön
        </Link>
        <Text style={styles.eyebrow}>PROGRAM GÜNÜ</Text>
        <Text style={styles.title}>{day?.name ?? 'Antrenman günü'}</Text>
        <Text style={styles.subtitle}>Hareketleri izle, set, tekrar veya süre hedefini ayarla.</Text>

        {planned.map((exercise, index) => {
          const englishName = englishExerciseName(exercise);
          const isExpanded = expandedPlanId === exercise.planId;
          return (
            <View key={exercise.planId} style={styles.exerciseCard}>
              <View style={styles.exerciseHeader}>
                <Link href={{ pathname: '/exercise/[id]', params: { id: exercise.id } }} asChild>
                  <Pressable accessibilityRole="button" style={styles.exerciseMainLink}>
                    <ExerciseThumb exerciseId={exercise.id} size={74} />
                    <View style={styles.exerciseTitleWrap}>
                      <Text style={styles.exerciseIndex}>HAREKET {String(index + 1).padStart(2, '0')}</Text>
                      <Text style={styles.exerciseName}>{exercise.name}</Text>
                      {englishName ? <Text style={styles.englishName}>{englishName}</Text> : null}
                      <Text style={styles.meta} numberOfLines={2}>{muscleSummary(exercise)}</Text>
                      <Text style={styles.meta} numberOfLines={1}>{equipmentSummary(exercise)}</Text>
                    </View>
                  </Pressable>
                </Link>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void removePlannedExercise(db, exercise.planId).then(refresh)}
                  style={styles.removeBtn}
                >
                  <Text style={styles.remove}>Kaldır</Text>
                </Pressable>
              </View>

              <View style={styles.mediaActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setExpandedPlanId(isExpanded ? null : exercise.planId)}
                  style={[styles.previewToggle, isExpanded && styles.previewToggleActive]}
                >
                  <Text style={[styles.previewToggleText, isExpanded && styles.previewToggleTextActive]}>
                    {isExpanded ? '▴ Hareketi gizle' : '▶ Hareketi izle'}
                  </Text>
                </Pressable>
                <Link href={{ pathname: '/exercise/[id]', params: { id: exercise.id } }} asChild>
                  <Pressable accessibilityRole="button" style={styles.detailButton}>
                    <Text style={styles.detailButtonText}>Nasıl yapılır ↗</Text>
                  </Pressable>
                </Link>
              </View>

              {isExpanded ? <ExerciseAnimationPreview exerciseId={exercise.id} compact /> : null}

              <View style={styles.controls}>
                <NumberControl
                  label="Set"
                  value={exercise.sets}
                  onMinus={() => void change(exercise, 'sets', -1)}
                  onPlus={() => void change(exercise, 'sets', 1)}
                />
                {exercise.durationSeconds ? (
                  <NumberControl
                    label="Süre"
                    suffix="sn"
                    value={exercise.durationSeconds}
                    onMinus={() => void change(exercise, 'duration_seconds', -5)}
                    onPlus={() => void change(exercise, 'duration_seconds', 5)}
                  />
                ) : (
                  <NumberControl
                    label="Tekrar"
                    value={exercise.reps}
                    onMinus={() => void change(exercise, 'reps', -1)}
                    onPlus={() => void change(exercise, 'reps', 1)}
                  />
                )}
                <NumberControl
                  label="Dinlenme"
                  value={exercise.restSeconds}
                  suffix="sn"
                  onMinus={() => void change(exercise, 'rest_seconds', -15)}
                  onPlus={() => void change(exercise, 'rest_seconds', 15)}
                />
              </View>
            </View>
          );
        })}

        <View style={styles.pickerCard}>
          <Text style={styles.section}>Hareket ekle</Text>
          <TextInput
            value={search}
            onChangeText={setSearch}
            accessibilityLabel="Egzersiz veya kas ara"
            placeholder="Egzersiz veya kas ara"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          {candidates.map((exercise) => {
            const englishName = englishExerciseName(exercise);
            return (
              <Pressable
                key={exercise.id}
                accessibilityRole="button"
                accessibilityLabel={exerciseName(exercise) + ' ekle'}
                accessibilityHint={equipmentSummary(exercise)}
                onPress={() => void add(exercise)}
                style={styles.resultRow}
              >
                <ExerciseThumb exerciseId={exercise.id} size={48} />
                <View style={styles.resultCopy}>
                  <Text style={styles.resultName}>{exerciseName(exercise)}</Text>
                  {englishName ? <Text style={styles.englishName}>{englishName}</Text> : null}
                  <Text style={styles.meta}>{exercise.primaryMuscles.map(muscleLabel).join(' · ')}</Text>
                  <Text style={styles.meta}>{equipmentSummary(exercise)}</Text>
                </View>
                <Text style={styles.addMark}>＋</Text>
              </Pressable>
            );
          })}
          {candidates.length === 0 ? <Text style={styles.meta}>Uygun başka hareket bulunamadı.</Text> : null}
        </View>

        {planned.length > 0 ? (
          <Pressable accessibilityRole="button" onPress={() => void begin()} style={styles.start}>
            <Text style={styles.startText}>Antrenmanı başlat  →</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function NumberControl({
  label,
  value,
  suffix,
  onMinus,
  onPlus,
}: {
  label: string;
  value: number;
  suffix?: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <View style={styles.control}>
      <Text style={styles.controlLabel}>{label}</Text>
      <View style={styles.controlRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} azalt, mevcut değer ${value} ${suffix ?? ''}`}
          onPress={onMinus}
          style={styles.step}
        >
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Text style={styles.controlValue}>
          {value}
          {suffix ? ` ${suffix}` : ''}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} artır, mevcut değer ${value} ${suffix ?? ''}`}
          onPress={onPlus}
          style={styles.step}
        >
          <Text style={styles.stepText}>＋</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: { alignSelf: 'center', gap: 13, maxWidth: 720, padding: 20, paddingBottom: 40, width: '100%' },
  back: { color: colors.accentDark, fontSize: 13, fontWeight: '800', marginBottom: 8, marginTop: 8 },
  eyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 32, fontWeight: '900', letterSpacing: -1 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  exerciseCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, gap: 11, padding: 15 },
  exerciseHeader: { alignItems: 'flex-start', flexDirection: 'row', gap: 10 },
  exerciseMainLink: { alignItems: 'flex-start', flex: 1, flexDirection: 'row', gap: 12 },
  exerciseIndex: { color: colors.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  exerciseTitleWrap: { flex: 1, gap: 3 },
  exerciseName: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  englishName: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  removeBtn: { padding: 4 },
  remove: { color: '#D46D60', fontSize: 11, fontWeight: '800' },
  meta: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  mediaActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  previewToggle: { backgroundColor: colors.soft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 },
  previewToggleActive: { backgroundColor: colors.accent },
  previewToggleText: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  previewToggleTextActive: { color: colors.background, fontWeight: '900' },
  detailButton: { backgroundColor: colors.dark, borderColor: colors.line, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  detailButtonText: { color: colors.accentDark, fontSize: 11, fontWeight: '800' },
  controls: { flexDirection: 'row', gap: 6, justifyContent: 'space-between', marginTop: 2 },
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
  startText: { color: colors.background, fontSize: 14, fontWeight: '900' },
});
