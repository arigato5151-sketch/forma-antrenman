import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = path.join(projectRoot, 'assets', 'catalog', 'exercises.json');
const videoDir = path.join(projectRoot, 'assets', 'exercise-originals');
const manifestPath = path.join(projectRoot, 'assets', 'catalog', 'video-manifest.json');

const args = process.argv.slice(2);
const tagArg = args.find((a) => a.startsWith('--tag='))?.slice(6) || 'media-v1';
const targetArg = args.find((a) => a.startsWith('--target='))?.slice(9) || 'github';
const manifestOnly = args.includes('--manifest-only');
const batchSize = 15;

if (!existsSync(catalogPath)) {
  throw new Error('assets/catalog/exercises.json bulunamadı.');
}

const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
const entries = [];
let totalBytes = 0;

for (const ex of catalog) {
  const filename = `${ex.id}-kas.mp4`;
  const fullPath = path.join(videoDir, filename);
  if (!existsSync(fullPath)) {
    throw new Error(`Eksik video dosyası: ${fullPath}`);
  }
  const buffer = readFileSync(fullPath);
  const size = statSync(fullPath).size;
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  totalBytes += size;
  entries.push({ id: ex.id, file: filename, size, sha256 });
}

const manifest = {
  version: 1,
  tag: tagArg,
  count: entries.length,
  totalBytes,
  generatedAt: new Date().toISOString(),
  videos: entries,
};

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(
  `video-manifest.json oluşturuldu: ${entries.length} video, ${(totalBytes / (1024 * 1024)).toFixed(2)} MB`,
);

if (manifestOnly || targetArg !== 'github') {
  process.exit(0);
}

function runGh(ghArgs) {
  return execFileSync('gh', ghArgs, {
    cwd: projectRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

let existingAssets = new Set();
try {
  const viewOut = runGh(['release', 'view', tagArg, '--json', 'assets']);
  const parsed = JSON.parse(viewOut);
  existingAssets = new Set((parsed.assets ?? []).map((a) => a.name));
  console.log(`Mevcut release bulundu (${tagArg}): ${existingAssets.size} asset yüklü.`);
} catch {
  console.log(`Release (${tagArg}) oluşturuluyor...`);
  runGh([
    'release',
    'create',
    tagArg,
    '--title',
    'FORMA Egzersiz Videoları v1',
    '--notes',
    '523 hareket 3B kas vurgulu MP4 video paketi (CDN).',
  ]);
  console.log(`Release (${tagArg}) oluşturuldu.`);
}

const pending = entries
  .filter((entry) => !existingAssets.has(entry.file))
  .map((entry) => path.join(videoDir, entry.file));

console.log(`Yüklenecek video sayısı: ${pending.length}`);

for (let i = 0; i < pending.length; i += batchSize) {
  const chunk = pending.slice(i, i + batchSize);
  const batchNumber = Math.floor(i / batchSize) + 1;
  const totalBatches = Math.ceil(pending.length / batchSize);
  console.log(`Grup ${batchNumber}/${totalBatches} yükleniyor (${chunk.length} dosya)...`);
  runGh(['release', 'upload', tagArg, ...chunk, '--clobber']);
}

console.log('video-manifest.json yükleniyor...');
runGh(['release', 'upload', tagArg, manifestPath, '--clobber']);
console.log(`Tamamlandı! ${entries.length} video ve manifest (${tagArg}) hazır.`);
