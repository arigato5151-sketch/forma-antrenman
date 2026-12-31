import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawRoot = path.join(projectRoot, 'data-raw');
const outputRoot = path.join(projectRoot, 'assets');
const catalogDir = path.join(outputRoot, 'catalog');
const imageDir = path.join(outputRoot, 'exercises');

function loadJson(...parts) {
  return JSON.parse(readFileSync(path.join(rawRoot, ...parts), 'utf8'));
}

function normalize(value) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function makeSafeName(value) {
  return value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
}

mkdirSync(catalogDir, { recursive: true });
mkdirSync(imageDir, { recursive: true });

const repdbRoot = loadJson('repdb', 'exercises.json');
const freeExercises = loadJson('free-exercise-db', 'exercises.json');
const overridesPath = path.join(projectRoot, 'scripts', 'catalog-overrides.json');
const catalogOverrides = existsSync(overridesPath)
  ? JSON.parse(readFileSync(overridesPath, 'utf8'))
  : {};

const repdbLicense = {
  source: 'RepDB',
  name: 'RepDB Free Tier License v1.0',
  url: 'https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md',
  attribution: 'Exercise data by RepDB (repdb.co)',
};
const freeLicense = {
  source: 'free-exercise-db',
  name: 'The Unlicense',
  url: 'https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE',
  attribution: 'free-exercise-db',
};
const referenceVideoAttribution = 'Male Muscular Anatomy – 3D Model / dakarmirajendra (Sketchfab), FORMA animasyonu';
const animations = JSON.parse(readFileSync(path.join(projectRoot, 'scripts/animated-exercises.json'), 'utf8'));
const customVisuals = new Map(Object.keys(animations).map(id => [id, {
    directory: 'exercise-originals',
    start: `${id}-start.webp`,
    peak: `${id}-peak.webp`,
    video: `${id}-kas.mp4`,
    sources: [
      {
        id: 'forma-sketchfab',
        name: 'FORMA · Male Muscular Anatomy',
        fields: ['demonstration video', 'poster images'],
        attribution: referenceVideoAttribution,
      },
    ],
    licenses: [
      {
        source: 'forma-sketchfab',
        name: 'Sketchfab Free Standard',
        attribution: referenceVideoAttribution,
      },
    ],
  }]));

const freeByName = new Map();
for (const exercise of freeExercises) {
  freeByName.set(normalize(exercise.name), exercise);
}

const exerciseRows = [];
const imageEntries = [];
const collisions = new Set();

for (const exercise of repdbRoot.exercises) {
  const flat = exercise.images?.flat;
  if (!flat?.start || !flat?.peak) continue;
  const visualOverride = customVisuals.get(exercise.id);

  const fileBase = makeSafeName(exercise.id);
  if (collisions.has(fileBase)) throw new Error(`Image filename collision for ${exercise.id}`);
  collisions.add(fileBase);

  const startFile = visualOverride?.start ?? `${fileBase}-start.webp`;
  const peakFile = visualOverride?.peak ?? `${fileBase}-peak.webp`;
  const imageDirectory = visualOverride?.directory ?? 'exercises';
  if (visualOverride) {
    for (const file of [startFile, peakFile]) {
      if (!existsSync(path.join(outputRoot, imageDirectory, file))) {
        throw new Error(`Missing custom visual for ${exercise.id}: assets/${imageDirectory}/${file}`);
      }
    }
    if (visualOverride.video && !existsSync(path.join(outputRoot, imageDirectory, visualOverride.video))) {
      throw new Error(`Missing local reference video for ${exercise.id}: assets/${imageDirectory}/${visualOverride.video}`);
    }
  } else {
    copyFileSync(path.join(rawRoot, 'repdb', flat.start), path.join(imageDir, startFile));
    copyFileSync(path.join(rawRoot, 'repdb', flat.peak), path.join(imageDir, peakFile));
  }

  const normalizedName = normalize(exercise.name_en);
  const override = catalogOverrides[exercise.id] ?? null;
  const freeMatch = override?.useRepdbInstructions || override?.instructions
    ? null
    : freeByName.get(normalizedName);
  const primaryMuscles = override?.primaryMuscles ?? (exercise.primary_muscles ?? []);
  const secondaryMuscles = override?.secondaryMuscles ?? (exercise.secondary_muscles ?? []);
  const equipment = override?.equipment ?? (exercise.equipment ? [exercise.equipment] : []);

  const sources = [
    {
      id: 'repdb',
      name: 'RepDB',
      fields: ['name', 'description', ...(visualOverride ? [] : ['images']), 'tips', 'muscles', 'equipment', 'category', 'difficulty', 'bodyPart'],
      attribution: 'Exercise data by RepDB (repdb.co)',
    },
  ];
  if (freeMatch?.instructions?.length) {
    sources.push({
      id: 'free-exercise-db',
      name: 'free-exercise-db',
      fields: ['instructions'],
      attribution: 'free-exercise-db',
    });
  } else {
    sources[0].fields.push('instructions');
  }
  if (visualOverride) sources.push(...visualOverride.sources);

  const licenses = [repdbLicense];
  if (freeMatch?.instructions?.length) licenses.push(freeLicense);
  if (visualOverride) licenses.push(...visualOverride.licenses);

  const resolvedInstructions = override?.instructions
    ? override.instructions
    : override?.useRepdbInstructions
      ? exercise.instructions_en
      : freeMatch?.instructions?.length
        ? freeMatch.instructions
        : exercise.instructions_en;

  exerciseRows.push({
    id: exercise.id,
    name: exercise.name_en,
    description: override?.description ?? exercise.description_en,
    instructions: resolvedInstructions,
    tips: override?.tips ?? exercise.tips_en ?? [],
    category: exercise.category,
    bodyPart: exercise.body_part,
    difficulty: exercise.difficulty,
    equipment,
    primaryMuscles,
    secondaryMuscles,
    isUnilateral: override?.isUnilateral ?? exercise.is_unilateral ?? false,
    imageStart: startFile,
    imagePeak: peakFile,
    source: sources,
    license: licenses,
  });
  const bundleVideos = process.argv.includes('--bundle-videos');
  const videoEntry = visualOverride
    ? bundleVideos
      ? `, hasVideo: true, video: require('../../assets/${imageDirectory}/${visualOverride.video}')`
      : ', hasVideo: true'
    : '';
  imageEntries.push(
    `  ${JSON.stringify(exercise.id)}: { start: require('../../assets/${imageDirectory}/${startFile}'), peak: require('../../assets/${imageDirectory}/${peakFile}')${videoEntry} },`,
  );
}

exerciseRows.sort((a, b) => a.name.localeCompare(b.name, 'en'));
writeFileSync(path.join(catalogDir, 'exercises.json'), `${JSON.stringify(exerciseRows)}\n`);
const catalogOptions = {
  muscles: [...new Set(exerciseRows.flatMap((exercise) => [...exercise.primaryMuscles, ...exercise.secondaryMuscles]))]
    .sort((a, b) => a.localeCompare(b, 'en')),
  equipment: ['bodyweight', ...new Set(exerciseRows.flatMap((exercise) => exercise.equipment))]
    .sort((a, b) => a.localeCompare(b, 'en')),
};
writeFileSync(path.join(catalogDir, 'catalog-options.json'), `${JSON.stringify(catalogOptions)}\n`);
writeFileSync(
  path.join(projectRoot, 'src', 'data', 'exerciseImages.ts'),
  `import type { ImageSourcePropType } from 'react-native';\n\nexport const exerciseImages: Record<string, { start: ImageSourcePropType; peak: ImageSourcePropType; hasVideo?: boolean; video?: number }> = {\n${imageEntries.join('\n')}\n};\n`,
);

const stats = {
  repdbIllustratedPairs: exerciseRows.length - customVisuals.size,
  customVisualPairs: customVisuals.size,
  repdbTotal: repdbRoot.exercises.length,
  freeInstructionMatches: exerciseRows.filter((row) => row.source.some((source) => source.id === 'free-exercise-db')).length,
  repdbImageFiles: (exerciseRows.length - customVisuals.size) * 2,
  customImageFiles: customVisuals.size * 2,
  imageFiles: imageEntries.length * 2,
};
writeFileSync(path.join(catalogDir, 'catalog-stats.json'), `${JSON.stringify(stats, null, 2)}\n`);
console.log(JSON.stringify(stats, null, 2));
