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

if (catalog.length !== 523) throw new Error(`Expected 523 paired exercises, received ${catalog.length}`);

for (const exercise of catalog) {
  if (!exercise.source?.length || !exercise.license?.length
    || !exercise.source.some((source) => source.id === 'repdb')
    || !exercise.license.some((license) => license.source === 'RepDB')) {
    throw new Error(`${exercise.id} is missing its source or license`);
  }
  if (!exercise.imageStart.endsWith('-start.webp') || !exercise.imagePeak.endsWith('-peak.webp')) {
    throw new Error(`${exercise.id} does not have a RepDB start/peak image pair`);
  }
  for (const image of [exercise.imageStart, exercise.imagePeak]) {
    if (!existsSync(path.join(projectRoot, 'assets/exercises', image))) {
      throw new Error(`${exercise.id} is missing bundled image ${image}`);
    }
  }
  if (exercise.source.some((source) => source.id === 'wger' && source.fields.some((field) => field.includes('image')))) {
    throw new Error(`${exercise.id} includes a forbidden wger image`);
  }
  if (exercise.source.some((source) => source.id === 'free-exercise-db' && source.fields.some((field) => field.includes('image')))) {
    throw new Error(`${exercise.id} includes a forbidden free-exercise-db image`);
  }
  const freeSource = exercise.source.find((source) => source.id === 'free-exercise-db');
  if (freeSource && freeSource.fields.some((field) => field !== 'instructions')) {
    throw new Error(`${exercise.id} uses free-exercise-db for something other than instructions`);
  }
}

const options = JSON.parse(readFileSync(path.join(projectRoot, 'assets/catalog/catalog-options.json'), 'utf8'));
if (!options.muscles.length || !options.equipment.includes('bodyweight')) {
  throw new Error('Catalog filter options are incomplete');
}

console.log(`Verified ${catalog.length} offline exercises, ${catalog.length * 2} RepDB images, and source/license metadata.`);
