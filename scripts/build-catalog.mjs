import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
const wgerBase = loadJson('wger', 'exercise-base-data.json');
const wgerTranslations = loadJson('wger', 'translations.json');
const wgerCategories = loadJson('wger', 'categories.json');
const wgerEquipment = loadJson('wger', 'equipment.json');
const wgerMuscles = loadJson('wger', 'muscles.json');
const wgerLicenses = loadJson('wger', 'licenses.json');
const wgerLanguages = loadJson('wger', 'languages.json');
const freeExercises = loadJson('free-exercise-db', 'exercises.json');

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

const languageId = Object.fromEntries(wgerLanguages.map((row) => [row.pk, row.fields.short_name]));
const translationsByExercise = new Map();
for (const row of wgerTranslations) {
  const fields = row.fields;
  const language = languageId[fields.language];
  if (!language || !fields.exercise) continue;
  const byLanguage = translationsByExercise.get(fields.exercise) ?? {};
  byLanguage[language] = fields;
  translationsByExercise.set(fields.exercise, byLanguage);
}

const categoryById = new Map(wgerCategories.map((row) => [row.pk, row.fields.name]));
const equipmentById = new Map(wgerEquipment.map((row) => [row.pk, row.fields.name]));
const muscleById = new Map(wgerMuscles.map((row) => [row.pk, row.fields.name_en || row.fields.name]));
const licenseById = new Map(wgerLicenses.map((row) => [row.pk, row.fields]));

const wgerByName = new Map();
for (const row of wgerBase) {
  const translations = translationsByExercise.get(row.pk);
  const englishName = translations?.en?.name;
  if (englishName) wgerByName.set(normalize(englishName), { row, translations });
}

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

  const fileBase = makeSafeName(exercise.id);
  if (collisions.has(fileBase)) throw new Error(`Image filename collision for ${exercise.id}`);
  collisions.add(fileBase);

  const startFile = `${fileBase}-start.webp`;
  const peakFile = `${fileBase}-peak.webp`;
  copyFileSync(path.join(rawRoot, 'repdb', flat.start), path.join(imageDir, startFile));
  copyFileSync(path.join(rawRoot, 'repdb', flat.peak), path.join(imageDir, peakFile));

  const normalizedName = normalize(exercise.name_en);
  const freeMatch = freeByName.get(normalizedName);
  const wgerMatch = wgerByName.get(normalizedName);
  const wgerFields = wgerMatch?.row.fields;
  const wgerLicenseFields = wgerFields ? licenseById.get(wgerFields.license) : undefined;
  const canUseWgerMetadata = Boolean(wgerFields && wgerLicenseFields && wgerLicenseFields.short_name !== 'ODbL');
  const wgerLicense = canUseWgerMetadata
    ? {
        source: 'wger',
        name: wgerLicenseFields.short_name,
        url: wgerLicenseFields.url,
        attribution: `wger exercise metadata by ${wgerFields.license_author || 'wger community'}`,
        author: wgerFields.license_author || 'wger community',
        shareAlike: wgerLicenseFields.short_name.startsWith('CC-BY-SA'),
      }
    : undefined;

  const primaryMuscles = canUseWgerMetadata
    ? (wgerFields.muscles ?? []).map((id) => muscleById.get(id)).filter(Boolean)
    : exercise.primary_muscles ?? [];
  const secondaryMuscles = canUseWgerMetadata
    ? (wgerFields.muscles_secondary ?? []).map((id) => muscleById.get(id)).filter(Boolean)
    : exercise.secondary_muscles ?? [];
  const equipment = canUseWgerMetadata
    ? (wgerFields.equipment ?? [])
        .map((id) => equipmentById.get(id))
        .filter((name) => Boolean(name) && !/none\s*\(bodyweight exercise\)/i.test(name))
    : (exercise.equipment ? [exercise.equipment] : []);
  const category = canUseWgerMetadata
    ? categoryById.get(wgerFields.category) ?? exercise.category
    : exercise.category;

  const sources = [
    {
      id: 'repdb',
      name: 'RepDB',
      fields: ['name', 'description', 'images', 'tips'],
      attribution: 'Exercise data by RepDB (repdb.co)',
    },
  ];
  if (canUseWgerMetadata) {
    sources.push({
      id: 'wger',
      name: 'wger',
      fields: ['muscles', 'equipment', 'category'],
      attribution: wgerLicense.attribution,
    });
  }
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
  if (!canUseWgerMetadata) {
    sources[0].fields.push('muscles', 'equipment', 'category', 'difficulty', 'bodyPart');
  }

  const licenses = [repdbLicense];
  if (wgerLicense) licenses.push(wgerLicense);
  if (freeMatch?.instructions?.length) licenses.push(freeLicense);

  exerciseRows.push({
    id: exercise.id,
    name: exercise.name_en,
    description: exercise.description_en,
    instructions: freeMatch?.instructions?.length ? freeMatch.instructions : exercise.instructions_en,
    tips: exercise.tips_en ?? [],
    category,
    bodyPart: exercise.body_part,
    difficulty: exercise.difficulty,
    equipment,
    primaryMuscles,
    secondaryMuscles,
    isUnilateral: exercise.is_unilateral ?? false,
    imageStart: startFile,
    imagePeak: peakFile,
    source: sources,
    license: licenses,
  });
  imageEntries.push(
    `  ${JSON.stringify(exercise.id)}: { start: require('../../assets/exercises/${startFile}'), peak: require('../../assets/exercises/${peakFile}') },`,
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
  `import type { ImageSourcePropType } from 'react-native';\n\nexport const exerciseImages: Record<string, { start: ImageSourcePropType; peak: ImageSourcePropType }> = {\n${imageEntries.join('\n')}\n};\n`,
);

const stats = {
  repdbIllustratedPairs: exerciseRows.length,
  repdbTotal: repdbRoot.exercises.length,
  freeInstructionMatches: exerciseRows.filter((row) => row.source.some((source) => source.id === 'free-exercise-db')).length,
  wgerMetadataMatches: exerciseRows.filter((row) => row.source.some((source) => source.id === 'wger')).length,
  imageFiles: imageEntries.length * 2,
};
writeFileSync(path.join(catalogDir, 'catalog-stats.json'), `${JSON.stringify(stats, null, 2)}\n`);
console.log(JSON.stringify(stats, null, 2));
