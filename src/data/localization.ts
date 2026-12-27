import catalog from '../../assets/catalog/exercises.json';
import translations from './tr/exercises.tr.json';
import type { Exercise } from './types';

export type ExerciseTranslation = Partial<Pick<Exercise, 'name' | 'description' | 'instructions' | 'tips'>>;

export const turkishExerciseTranslations = translations as Record<string, ExerciseTranslation>;

const englishNames = new Map((catalog as Pick<Exercise, 'id' | 'name'>[]).map(({ id, name }) => [id, name]));

export function exerciseName({ id, name }: Pick<Exercise, 'id' | 'name'>): string {
  return turkishExerciseTranslations[id]?.name || name;
}

export function englishExerciseName({ id, name }: Pick<Exercise, 'id' | 'name'>): string | null {
  const original = englishNames.get(id) ?? name;
  const localized = exerciseName({ id, name });
  if (!original || original.toLocaleLowerCase('tr-TR') === localized.toLocaleLowerCase('tr-TR')) {
    return null;
  }
  return original;
}

export function bilingualExerciseName(exercise: Pick<Exercise, 'id' | 'name'>): string {
  const localized = exerciseName(exercise);
  const original = englishExerciseName(exercise);
  return original ? `${localized} (${original})` : localized;
}

export function localizeExercise(exercise: Exercise): Exercise {
  const translation = turkishExerciseTranslations[exercise.id];
  if (!translation) return exercise;

  return {
    ...exercise,
    name: translation.name || exercise.name,
    description: translation.description || exercise.description,
    instructions: translation.instructions?.length ? translation.instructions : exercise.instructions,
    tips: translation.tips?.length ? translation.tips : exercise.tips,
  };
}
