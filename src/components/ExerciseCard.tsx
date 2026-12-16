import { Link } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { exerciseImages } from '@/data/exerciseImages';
import type { Exercise } from '@/data/types';
import { equipmentLabel, muscleLabel } from '@/data/labels';
import { colors, radius } from '@/theme';

type Props = {
  exercise: Exercise;
  onToggleFavorite: (exercise: Exercise) => void;
};

export function ExerciseCard({ exercise, onToggleFavorite }: Props) {
  const image = exerciseImages[exercise.id];
  const equipment = exercise.equipment.length
    ? exercise.equipment.map(equipmentLabel).join(' · ')
    : 'Vücut ağırlığı';
  const muscle = exercise.primaryMuscles[0]
    ? muscleLabel(exercise.primaryMuscles[0])
    : 'Tüm vücut';

  return (
    <Link href={{ pathname: '/exercise/[id]', params: { id: exercise.id } }} asChild>
      <Pressable style={styles.card} accessibilityRole="button">
        <Image source={image.start} style={styles.image} resizeMode="cover" />
        <View style={styles.content}>
          <View style={styles.categoryRow}>
            <Text style={styles.muscle}>{muscle.toLocaleUpperCase('tr-TR')}</Text>
            <Pressable
              onPress={(event) => {
                event.stopPropagation();
                onToggleFavorite(exercise);
              }}
              accessibilityRole="button"
              accessibilityLabel={exercise.isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
              hitSlop={10}
            >
              <Text style={[styles.star, exercise.isFavorite && styles.starActive]}>
                {exercise.isFavorite ? '★' : '☆'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.name} numberOfLines={2}>{exercise.name}</Text>
          <Text style={styles.equipment} numberOfLines={1}>{equipment}</Text>
          <View style={styles.poseTag}>
            <View style={styles.poseDot} />
            <Text style={styles.poseText}>2 poz animasyonu</Text>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.card,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 16,
    marginBottom: 12,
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
