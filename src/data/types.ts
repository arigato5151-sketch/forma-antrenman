export type ExerciseSource = {
  id: string;
  name: string;
  fields: string[];
  attribution: string;
};

export type ExerciseLicense = {
  source: string;
  name: string;
  url?: string;
  attribution: string;
  author?: string;
  shareAlike?: boolean;
};

export type Exercise = {
  id: string;
  name: string;
  description: string;
  instructions: string[];
  tips: string[];
  category: string;
  bodyPart: string;
  difficulty: string;
  equipment: string[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
  isUnilateral: boolean;
  imageStart: string;
  imagePeak: string;
  source: ExerciseSource[];
  license: ExerciseLicense[];
  isFavorite: boolean;
};

export type ExerciseSeed = Omit<Exercise, 'isFavorite'>;

export type ExerciseRow = {
  id: string;
  name: string;
  description: string;
  instructions: string;
  tips: string;
  category: string;
  body_part: string;
  difficulty: string;
  equipment: string;
  primary_muscles: string;
  secondary_muscles: string;
  is_unilateral: number;
  image_start: string;
  image_peak: string;
  source: string;
  license: string;
  is_favorite: number;
};
