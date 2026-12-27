import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = path.join(projectRoot, 'assets/catalog/exercises.json');

if (!existsSync(catalogPath)) {
  throw new Error(
    'Egzersiz kataloğu bulunamadı (assets/catalog/exercises.json). data-raw/ kaynaklarını yerleştirip '
    + '`node scripts/build-catalog.mjs` komutunu çalıştırın.',
  );
}

const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
const turkishTranslations = JSON.parse(readFileSync(path.join(projectRoot, 'src/data/tr/exercises.tr.json'), 'utf8'));

if (catalog.length !== 523) throw new Error(`Expected 523 paired exercises, received ${catalog.length}`);

let repdbImageFiles = 0;
const animations = JSON.parse(readFileSync(path.join(projectRoot, 'scripts/animated-exercises.json'), 'utf8'));
let customImagePairs = 0;

for (const exercise of catalog) {
  if (!exercise.source?.length || !exercise.license?.length
    || !exercise.source.some((source) => source.id === 'repdb')
    || !exercise.license.some((license) => license.source === 'RepDB')) {
    throw new Error(`${exercise.id} is missing its source or license`);
  }
  if (exercise.source.some((source) => source.id === 'wger')
    || exercise.license.some((license) => /wger/i.test(license.source ?? ''))) {
    throw new Error(`${exercise.id} includes removed wger data`);
  }
  const customVisual = exercise.source.some((source) => source.id === 'forma-sketchfab');
  const imageDirectory = customVisual ? 'assets/exercise-originals' : 'assets/exercises';
  if (customVisual) {
    if (!animations[exercise.id]
      || animations[exercise.id].length !== exercise.primaryMuscles.length
      || new Set(animations[exercise.id]).size !== exercise.primaryMuscles.length
      || animations[exercise.id].some(m => !exercise.primaryMuscles.includes(m))
      || !existsSync(path.join(projectRoot, 'assets/exercise-originals', `${exercise.id}-kas.mp4`))
      || exercise.imageStart !== `${exercise.id}-start.webp`
      || exercise.imagePeak !== `${exercise.id}-peak.webp`
      || !exercise.license.some((license) => license.source === 'forma-sketchfab')) {
      throw new Error(`${exercise.id} has incomplete custom visual source or license metadata`);
    }
    const repdbSource = exercise.source.find((source) => source.id === 'repdb');
    if (repdbSource.fields.includes('images')) {
      throw new Error(`${exercise.id} incorrectly attributes its custom images to RepDB`);
    }
    customImagePairs++;
  } else {
    if (!exercise.imageStart.endsWith('-start.webp') || !exercise.imagePeak.endsWith('-peak.webp')) {
      throw new Error(`${exercise.id} does not have a RepDB start/peak image pair`);
    }
    repdbImageFiles += 2;
  }
  for (const image of [exercise.imageStart, exercise.imagePeak]) {
    if (!existsSync(path.join(projectRoot, imageDirectory, image))) {
      throw new Error(`${exercise.id} is missing bundled image ${image}`);
    }
  }
  if (exercise.source.some((source) => source.id === 'free-exercise-db' && source.fields.some((field) => field.includes('image')))) {
    throw new Error(`${exercise.id} includes a forbidden free-exercise-db image`);
  }
  const freeSource = exercise.source.find((source) => source.id === 'free-exercise-db');
  if (freeSource && freeSource.fields.some((field) => field !== 'instructions')) {
    throw new Error(`${exercise.id} uses free-exercise-db for something other than instructions`);
  }
}

if (customImagePairs !== Object.keys(animations).length) throw new Error('Animasyon listesi katalogla uyuşmuyor.');

const options = JSON.parse(readFileSync(path.join(projectRoot, 'assets/catalog/catalog-options.json'), 'utf8'));
if (!options.muscles.length || !options.equipment.includes('bodyweight')) {
  throw new Error('Catalog filter options are incomplete');
}

const exerciseIds = new Set(catalog.map((exercise) => exercise.id));
for (const [id, translation] of Object.entries(turkishTranslations)) {
  if (!exerciseIds.has(id)) throw new Error(`Turkish translation references unknown exercise ${id}`);
  if (['name', 'description'].some((field) => typeof translation[field] !== 'string' || !translation[field].trim())
    || ['instructions', 'tips'].some((field) => !Array.isArray(translation[field]) || !translation[field].length || translation[field].some((item) => typeof item !== 'string' || !item.trim()))) {
    throw new Error(`Turkish translation for ${id} is incomplete or malformed`);
  }
}
if (Object.keys(turkishTranslations).length !== catalog.length) {
  throw new Error(`Expected ${catalog.length} Turkish exercise translations, received ${Object.keys(turkishTranslations).length}`);
}

console.log(`Verified ${catalog.length} offline exercises, ${repdbImageFiles} RepDB images, ${customImagePairs} custom visual pairs, source/license metadata, and ${Object.keys(turkishTranslations).length} Turkish translations.`);
