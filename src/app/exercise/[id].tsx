import { useCallback, useEffect, useState } from 'react';
import { Animated, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSQLiteContext } from 'expo-sqlite';

import { exerciseImages } from '@/data/exerciseImages';
import { bodyPartLabel, categoryLabel, difficultyLabel, equipmentLabel, muscleLabel } from '@/data/labels';
import type { Exercise } from '@/data/types';
import { getExerciseById, setExerciseFavorite } from '@/db/database';
import { colors, radius } from '@/theme';

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [fade] = useState(() => new Animated.Value(0));

  const loadExercise = useCallback(async () => {
    if (typeof id !== 'string') return;
    const result = await getExerciseById(db, id);
    setExercise(result);
    setNotFound(!result);
  }, [db, id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- SQLite resolves this request asynchronously.
    void loadExercise();
  }, [loadExercise]);

  useEffect(() => {
    if (!exercise) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.delay(800),
      Animated.timing(fade, { toValue: 1, duration: 1100, useNativeDriver: true }),
      Animated.delay(800),
      Animated.timing(fade, { toValue: 0, duration: 1100, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [exercise, fade]);

  const toggleFavorite = useCallback(async () => {
    if (!exercise) return;
    await setExerciseFavorite(db, exercise.id, !exercise.isFavorite);
    await loadExercise();
  }, [db, exercise, loadExercise]);

  if (!exercise) {
    return (
      <SafeAreaView style={styles.safe}>
        <Stack.Screen options={{ title: 'Egzersiz detayı' }} />
        <View style={styles.center}>
          <Text style={styles.loading}>{notFound ? 'Egzersiz bulunamadı.' : 'Egzersiz açılıyor…'}</Text>
          <Link href="/" style={styles.backLink}>Kütüphaneye dön</Link>
        </View>
      </SafeAreaView>
    );
  }

  const images = exerciseImages[exercise.id];
  const equipment = exercise.equipment.length
    ? exercise.equipment.map(equipmentLabel).join(' · ')
    : 'Vücut ağırlığı';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ title: exercise.name }} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.topBar}>
          <Link href="/" asChild>
            <Pressable style={styles.backButton}><Text style={styles.backArrow}>‹</Text><Text style={styles.backText}>Kütüphane</Text></Pressable>
          </Link>
          <Pressable onPress={toggleFavorite} style={styles.favoriteButton} accessibilityLabel={exercise.isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}>
            <Text style={[styles.favoriteStar, exercise.isFavorite && styles.favoriteActive]}>{exercise.isFavorite ? '★' : '☆'}</Text>
          </Pressable>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroMeta}>
            <Text style={styles.heroCategory}>{categoryLabel(exercise.category).toLocaleUpperCase('tr-TR')}</Text>
            <Text style={styles.heroDot}>·</Text>
            <Text style={styles.heroCategory}>{bodyPartLabel(exercise.bodyPart).toLocaleUpperCase('tr-TR')}</Text>
          </View>
          <Text style={styles.title}>{exercise.name}</Text>
          <Text style={styles.description}>{exercise.description}</Text>
          <View style={styles.imageFrame}>
            <Image source={images.start} style={styles.pose} resizeMode="contain" />
            <Animated.Image source={images.peak} style={[styles.pose, styles.peakPose, { opacity: fade }]} resizeMode="contain" />
            <View style={styles.poseLabels}>
              <View style={styles.poseLabel}><Text style={styles.poseLabelText}>BAŞLANGIÇ</Text></View>
              <View style={styles.poseLabel}><Text style={styles.poseLabelText}>TEPE</Text></View>
            </View>
            <View style={styles.animationHint}><View style={styles.animationDot} /><Text style={styles.animationText}>YUMUŞAK GEÇİŞ</Text></View>
          </View>
        </View>

        <View style={styles.facts}>
          <Fact label="EKİPMAN" value={equipment} />
          <Fact label="SEVİYE" value={difficultyLabel(exercise.difficulty)} />
          <Fact label="BÖLGE" value={bodyPartLabel(exercise.bodyPart)} />
        </View>

        <Section title="Hedef kaslar">
          <Text style={styles.muscleLabel}>BİRİNCİL</Text>
          <View style={styles.muscleRow}>
            {exercise.primaryMuscles.map((muscle) => <View style={styles.muscleChip} key={muscle}><Text style={styles.muscleText}>{muscleLabel(muscle)}</Text></View>)}
          </View>
          {exercise.secondaryMuscles.length ? (
            <>
              <Text style={[styles.muscleLabel, styles.secondaryLabel]}>İKİNCİL</Text>
              <View style={styles.muscleRow}>
                {exercise.secondaryMuscles.map((muscle) => <View style={[styles.muscleChip, styles.secondaryChip]} key={muscle}><Text style={styles.secondaryText}>{muscleLabel(muscle)}</Text></View>)}
              </View>
            </>
          ) : null}
        </Section>

        <Section title="Nasıl yapılır?">
          <View style={styles.steps}>
            {exercise.instructions.map((instruction, index) => (
              <View key={`${index}-${instruction.slice(0, 15)}`} style={styles.step}>
                <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{String(index + 1).padStart(2, '0')}</Text></View>
                <Text style={styles.stepText}>{instruction}</Text>
              </View>
            ))}
          </View>
        </Section>

        {exercise.tips.length ? (
          <Section title="Form ipuçları">
            {exercise.tips.map((tip, index) => <Text key={`${index}-${tip.slice(0, 12)}`} style={styles.tip}>•  {tip}</Text>)}
          </Section>
        ) : null}

        <Section title="Kaynak ve lisans">
          {exercise.license.map((license) => (
            <Pressable key={`${license.source}-${license.name}`} onPress={() => void Linking.openURL(license.url)} style={styles.licenseRow}>
              <View style={styles.licenseMark}><Text style={styles.licenseMarkText}>↗</Text></View>
              <View style={styles.licenseCopy}>
                <Text style={styles.licenseName}>{license.name}</Text>
                <Text style={styles.licenseAttribution}>{license.attribution}{license.shareAlike ? ' · Aynı lisansla paylaşım' : ''}</Text>
              </View>
            </Pressable>
          ))}
        </Section>

        <View style={styles.bottomAttribution}><Text style={styles.bottomAttributionText}>Exercise data by RepDB (repdb.co)</Text></View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <View style={styles.fact}><Text style={styles.factLabel}>{label}</Text><Text style={styles.factValue} numberOfLines={2}>{value}</Text></View>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <View style={styles.section}><Text style={styles.sectionTitle}>{title}</Text><View style={styles.sectionCard}>{children}</View></View>;
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: { alignSelf: 'center', maxWidth: 780, paddingBottom: 34, paddingHorizontal: 18, width: '100%' },
  topBar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 12, paddingTop: 5 },
  backButton: { alignItems: 'center', flexDirection: 'row', gap: 7, paddingVertical: 7, paddingRight: 12 },
  backArrow: { color: colors.ink, fontSize: 31, lineHeight: 31 },
  backText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  favoriteButton: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.pill, borderWidth: 1, height: 42, justifyContent: 'center', width: 42 },
  favoriteStar: { color: colors.muted, fontSize: 24, lineHeight: 27 },
  favoriteActive: { color: '#E39E1B' },
  hero: { backgroundColor: colors.dark, borderRadius: 27, overflow: 'hidden', padding: 18 },
  heroMeta: { alignItems: 'center', flexDirection: 'row', gap: 7 },
  heroCategory: { color: colors.accent, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  heroDot: { color: '#A9B3AC', fontSize: 12 },
  title: { color: '#FFFFFF', fontSize: 28, fontWeight: '900', letterSpacing: -0.8, lineHeight: 34, marginTop: 11 },
  description: { color: '#D4DAD5', fontSize: 13, lineHeight: 20, marginTop: 8 },
  imageFrame: { aspectRatio: 1, backgroundColor: '#E9EFE3', borderRadius: 22, marginTop: 16, overflow: 'hidden', position: 'relative', width: '100%' },
  pose: { height: '100%', left: 0, position: 'absolute', top: 0, width: '100%' },
  peakPose: { zIndex: 1 },
  poseLabels: { bottom: 13, flexDirection: 'row', justifyContent: 'space-between', left: 13, position: 'absolute', right: 13, zIndex: 2 },
  poseLabel: { backgroundColor: '#FFFFFFD9', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 7 },
  poseLabelText: { color: colors.ink, fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  animationHint: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: radius.pill, flexDirection: 'row', gap: 6, paddingHorizontal: 9, paddingVertical: 6, position: 'absolute', right: 12, top: 12, zIndex: 2 },
  animationDot: { backgroundColor: colors.ink, borderRadius: radius.pill, height: 5, width: 5 },
  animationText: { color: colors.ink, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  facts: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, flexDirection: 'row', gap: 8, justifyContent: 'space-between', marginTop: 12, padding: 14 },
  fact: { flex: 1 },
  factLabel: { color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  factValue: { color: colors.ink, fontSize: 11, fontWeight: '800', lineHeight: 16, marginTop: 5 },
  section: { marginTop: 22 },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '900', letterSpacing: -0.3, marginBottom: 10 },
  sectionCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, padding: 16 },
  muscleLabel: { color: colors.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  muscleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  muscleChip: { backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 },
  muscleText: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  secondaryLabel: { marginTop: 15 },
  secondaryChip: { backgroundColor: colors.soft },
  secondaryText: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  steps: { gap: 16 },
  step: { alignItems: 'flex-start', flexDirection: 'row', gap: 11 },
  stepNumber: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: 11, height: 34, justifyContent: 'center', width: 38 },
  stepNumberText: { color: colors.accentDark, fontSize: 10, fontWeight: '900' },
  stepText: { color: colors.ink, flex: 1, fontSize: 13, lineHeight: 20, paddingTop: 5 },
  tip: { color: colors.ink, fontSize: 12, lineHeight: 19, marginBottom: 8 },
  licenseRow: { alignItems: 'center', flexDirection: 'row', gap: 10, paddingVertical: 8 },
  licenseMark: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: radius.pill, height: 34, justifyContent: 'center', width: 34 },
  licenseMarkText: { color: colors.accentDark, fontSize: 16, fontWeight: '900' },
  licenseCopy: { flex: 1 },
  licenseName: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  licenseAttribution: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  bottomAttribution: { alignItems: 'center', marginTop: 19 },
  bottomAttributionText: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  center: { alignItems: 'center', flex: 1, gap: 12, justifyContent: 'center' },
  loading: { color: colors.muted, fontSize: 14 },
  backLink: { color: colors.ink, fontSize: 13, fontWeight: '800' },
});
