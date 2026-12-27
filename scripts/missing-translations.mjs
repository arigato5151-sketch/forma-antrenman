import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = path.join(projectRoot, 'assets/catalog/exercises.json');
const translationsPath = path.join(projectRoot, 'src/data/tr/exercises.tr.json');

if (!existsSync(catalogPath)) {
  throw new Error('Egzersiz kataloğu bulunamadı. Önce `node scripts/build-catalog.mjs` komutunu çalıştırın.');
}

const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
const translations = JSON.parse(readFileSync(translationsPath, 'utf8'));
const fields = ['name', 'description', 'instructions', 'tips'];
const missing = catalog.flatMap((exercise) => {
  const translation = translations[exercise.id];
  const missingFields = fields.filter((field) => {
    const value = translation?.[field];
    return Array.isArray(value) ? value.length === 0 : typeof value !== 'string' || !value.trim();
  });
  return missingFields.length ? [{ ...exercise, missingFields }] : [];
});

if (!missing.length) {
  console.log(`Tüm ${catalog.length} hareketin Türkçe çevirisi tamam.`);
} else {
  console.log(`${missing.length}/${catalog.length} hareketin Türkçe çevirisi eksik:`);
  for (const exercise of missing) {
    console.log(`- ${exercise.id} | ${exercise.name} | eksik: ${exercise.missingFields.join(', ')}`);
  }
}
