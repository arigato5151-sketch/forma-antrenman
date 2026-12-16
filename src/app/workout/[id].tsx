import { useEffect, useState } from 'react';
import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { AppState, Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

import { completeWorkout, getPlannedExercises, getTrainingDay, getWorkoutDayId, saveWorkoutSet, type PlannedExercise, type TrainingDay } from '@/db/database';
import { colors, radius } from '@/theme';

export default function WorkoutScreen() {
  const { id: sessionId } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [day, setDay] = useState<TrainingDay | null>(null);
  const [moves, setMoves] = useState<PlannedExercise[]>([]);
  const [moveIndex, setMoveIndex] = useState(0);
  const [setIndex, setSetIndex] = useState(0);
  const [weight, setWeight] = useState('0');
  const [reps, setReps] = useState('10');
  const [remaining, setRemaining] = useState(0);
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const dayId = await getWorkoutDayId(db, sessionId);
      if (!dayId) return;
      const [dayRow, plannedRows] = await Promise.all([getTrainingDay(db, dayId), getPlannedExercises(db, dayId)]);
      if (active) { setDay(dayRow); setMoves(plannedRows); if (plannedRows[0]) setReps(String(plannedRows[0].reps)); }
    })();
    return () => { active = false; };
  }, [db, sessionId]);

  useEffect(() => {
    if (restUntil === null) return undefined;
    const updateRemaining = () => {
      const seconds = Math.max(0, Math.ceil((restUntil - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) setRestUntil(null);
    };
    const timer = setInterval(updateRemaining, 1000);
    const subscription = AppState.addEventListener('change', updateRemaining);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [restUntil]);

  const exercise = moves[moveIndex];
  const totalSets = moves.reduce((sum, item) => sum + item.sets, 0);
  const completedSets = moves.slice(0, moveIndex).reduce((sum, item) => sum + item.sets, 0) + setIndex;

  const finishSet = async () => {
    if (!exercise || saving) return;
    setSaving(true);
    try {
      const loggedReps = Math.max(1, Number.parseInt(reps, 10) || exercise.reps);
      const loggedWeight = Math.max(0, Number.parseFloat(weight.replace(',', '.')) || 0);
      await saveWorkoutSet(db, sessionId, exercise.planId, setIndex + 1, loggedWeight, loggedReps);
      const isLastSet = setIndex + 1 >= exercise.sets;
      const isLastExercise = moveIndex + 1 >= moves.length;
      if (isLastSet && isLastExercise) {
        await completeWorkout(db, sessionId);
        setFinished(true);
      } else if (isLastSet) {
        setMoveIndex((value) => value + 1);
        setSetIndex(0);
        setReps(String(moves[moveIndex + 1].reps));
        beginRest(exercise.restSeconds);
      } else {
        setSetIndex((value) => value + 1);
        beginRest(exercise.restSeconds);
      }
    } finally { setSaving(false); }
  };

  const beginRest = (seconds: number) => {
    setRemaining(seconds);
    setRestUntil(Date.now() + seconds * 1000);
  };

  const skipRest = () => {
    setRestUntil(null);
    setRemaining(0);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <Stack.Screen options={{ title: 'Antrenman', headerShown: false }} />
      <View style={styles.content}>
        <Link href="/(tabs)/programs" style={styles.exit}>‹  Antrenmandan çık</Link>
        {finished ? (
          <View style={styles.doneCard}><Text style={styles.doneIcon}>✓</Text><Text style={styles.doneTitle}>Antrenman tamamlandı</Text><Text style={styles.doneText}>{day?.name ?? 'Bugünkü antrenman'} kaydedildi. Eline sağlık!</Text><Link href="/(tabs)/programs" style={styles.doneButton}>Programlarıma dön</Link></View>
        ) : exercise ? (
          <>
            <Text style={styles.eyebrow}>{day?.name ?? 'ANTRENMAN'} · {Math.min(totalSets, completedSets + 1)}/{totalSets} SET</Text>
            <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.round((completedSets / totalSets) * 100)}%` }]} /></View>
            <Text style={styles.moveCount}>HAREKET {moveIndex + 1} / {moves.length}</Text>
            <Text style={styles.title}>{exercise.name}</Text>
            <Text style={styles.target}>Hedef · {exercise.sets} set × {exercise.reps} tekrar · set arası {exercise.restSeconds} sn</Text>
            <View style={styles.setCard}>
              <Text style={styles.setLabel}>SET {setIndex + 1} / {exercise.sets}</Text>
              <View style={styles.inputs}>
                <View style={styles.inputGroup}><Text style={styles.inputLabel}>AĞIRLIK · KG</Text><TextInput value={weight} onChangeText={setWeight} keyboardType="decimal-pad" selectTextOnFocus style={styles.input} accessibilityLabel="Kaldırılan ağırlık, kilogram" /></View>
                <View style={styles.inputGroup}><Text style={styles.inputLabel}>TEKRAR</Text><TextInput value={reps} onChangeText={setReps} keyboardType="number-pad" selectTextOnFocus style={styles.input} accessibilityLabel="Tamamlanan tekrar" /></View>
              </View>
              {remaining > 0 ? <View style={styles.rest}><Text style={styles.restLabel}>DİNLENME</Text><Text style={styles.restTime}>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</Text><Pressable onPress={skipRest}><Text style={styles.skip}>Dinlenmeyi geç</Text></Pressable></View> : null}
              <Pressable onPress={() => void finishSet()} disabled={saving} style={[styles.completeSet, saving && styles.disabled]}><Text style={styles.completeText}>{saving ? 'Kaydediliyor…' : setIndex + 1 === exercise.sets && moveIndex + 1 === moves.length ? 'Antrenmanı tamamla' : 'Seti tamamla  ✓'}</Text></Pressable>
            </View>
            <Text style={styles.nextLabel}>SONRAKİ HAREKET</Text>
            <Text style={styles.nextMove}>{exercise.name} · {Math.max(0, exercise.sets - setIndex - 1)} set daha{moves[moveIndex + 1] ? `, sonra ${moves[moveIndex + 1].name}` : ''}</Text>
          </>
        ) : <Text style={styles.title}>Antrenman hazırlanıyor…</Text>}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: { alignSelf: 'center', flex: 1, gap: 15, maxWidth: 600, padding: 20, paddingTop: 12, width: '100%' },
  exit: { color: colors.muted, fontSize: 12, fontWeight: '800', marginBottom: 16 },
  eyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 1.1 },
  progressTrack: { backgroundColor: colors.line, borderRadius: radius.pill, height: 7, overflow: 'hidden' },
  progressFill: { backgroundColor: colors.accent, height: 7 },
  moveCount: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1.2, marginTop: 12 },
  title: { color: colors.ink, fontSize: 29, fontWeight: '900', letterSpacing: -0.8, lineHeight: 34 },
  target: { color: colors.muted, fontSize: 12 },
  setCard: { backgroundColor: colors.dark, borderRadius: radius.card, gap: 17, marginTop: 12, padding: 20 },
  setLabel: { color: colors.accent, fontSize: 11, fontWeight: '900', letterSpacing: 1.4 },
  inputs: { flexDirection: 'row', gap: 12 },
  inputGroup: { flex: 1, gap: 7 },
  inputLabel: { color: '#B7C2BA', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  input: { backgroundColor: colors.surface, borderRadius: radius.control, color: colors.ink, fontSize: 22, fontWeight: '900', height: 60, paddingHorizontal: 14, textAlign: 'center' },
  rest: { alignItems: 'center', backgroundColor: '#FFFFFF12', borderRadius: radius.control, gap: 5, padding: 13 },
  restLabel: { color: '#D4DAD5', fontSize: 9, fontWeight: '900', letterSpacing: 1.4 },
  restTime: { color: colors.accent, fontSize: 32, fontWeight: '900' },
  skip: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', padding: 5 },
  completeSet: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: radius.control, padding: 15 },
  disabled: { opacity: 0.6 },
  completeText: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  nextLabel: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1.2, marginTop: 10 },
  nextMove: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  doneCard: { alignItems: 'center', backgroundColor: colors.dark, borderRadius: radius.card, gap: 13, marginTop: 80, padding: 26 },
  doneIcon: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: 30, color: colors.ink, fontSize: 28, fontWeight: '900', height: 58, overflow: 'hidden', paddingTop: 11, textAlign: 'center', width: 58 },
  doneTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  doneText: { color: '#D4DAD5', fontSize: 13, lineHeight: 20, textAlign: 'center' },
  doneButton: { backgroundColor: colors.accent, borderRadius: radius.control, color: colors.ink, fontSize: 13, fontWeight: '900', overflow: 'hidden', paddingHorizontal: 18, paddingVertical: 13 },
});
