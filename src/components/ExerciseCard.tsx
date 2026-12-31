import { memo } from 'react';
import { Link } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { exerciseImages } from '@/data/exerciseImages';
import { englishExerciseName, localizeExercise } from '@/data/localization';
import type { Exercise } from '@/data/types';
import { equipmentSummary, muscleLabel } from '@/data/labels';
import { colors, radius } from '@/theme';

type Props = {
  exercise: Exercise;
  onToggleFavorite: (exercise: Exercise) => void;
};

export const ExerciseCard = memo(function ExerciseCard({ exercise, onToggleFavorite }: Props) {
  const displayExercise = localizeExercise(exercise);
  const englishName = englishExerciseName(exercise);
  const image = exerciseImages[exercise.id];
  const equipment = equipmentSummary(exercise);
  const muscle = exercise.primaryMuscles.map(muscleLabel).join(' · ');

  return (
    <View style={styles.wrapper}>
      <Link href={{ pathname: '/exercise/[id]', params: { id: exercise.id } }} asChild>
        <Pressable style={styles.card} accessibilityRole="button">
          <Image source={image.start} style={styles.image} resizeMode="cover" />
          <View style={styles.content}>
            <View style={styles.categoryRow}>
              <Text style={[styles.muscle, { flexShrink: 1 }]}>{muscle.toLocaleUpperCase('tr-TR')}</Text>
            </View>
            <Text style={styles.name} numberOfLines={2}>{displayExercise.name}</Text>
            {englishName ? <Text style={styles.englishName} numberOfLines={1}>{englishName}</Text> : null}
            <Text style={styles.equipment}>{equipment}</Text>
            <View style={styles.poseTag}>
              <View style={styles.poseDot} />
              <Text style={styles.poseText}>{(image.video || image.hasVideo) ? 'Hareket videosu' : '2 poz animasyonu'}</Text>
            </View>
          </View>
        </Pressable>
      </Link>
      <Pressable
        style={styles.favorite}
        onPress={() => onToggleFavorite(exercise)}
        accessibilityRole="button"
        accessibilityState={{ selected: exercise.isFavorite }}
        accessibilityLabel={displayExercise.name + (exercise.isFavorite ? ' favorilerden çıkar' : ' favorilere ekle')}
      >
        <Text style={[styles.star, exercise.isFavorite && styles.starActive]}>
          {exercise.isFavorite ? '★' : '☆'}
        </Text>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: { marginBottom: 12 },
  favorite: {
    position: 'absolute', right: 4, top: 4, width: 46, height: 46,
    alignItems: 'center', justifyContent: 'center',
  },
  card: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.card,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 16,
    minHeight: 154,
    overflow: 'hidden',
    padding: 12,
  },
  image: {
    backgroundColor: colors.soft,
    borderRadius: 18,
    height: 126,
    width: 126,
  },
  content: {
    alignSelf: 'stretch',
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  categoryRow: {
    paddingRight: 36, minHeight: 26,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  muscle: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  star: {
    color: colors.muted,
    fontSize: 23,
    lineHeight: 25,
  },
  starActive: {
    color: '#E39E1B',
  },
  name: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '800',
    lineHeight: 22,
    marginTop: 4,
  },
  englishName: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    marginTop: 2,
  },
  equipment: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 3,
  },
  poseTag: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.soft,
    borderRadius: radius.pill,
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  poseDot: {
    backgroundColor: colors.accentDark,
    borderRadius: radius.pill,
    height: 6,
    width: 6,
  },
  poseText: {
    color: colors.ink,
    fontSize: 10,
    fontWeight: '700',
  },
});
