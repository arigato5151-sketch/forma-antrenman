import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(__dirname, '../..');
const catalogPath = path.join(mobileDir, 'assets/catalog/exercises.json');
const trPath = path.join(mobileDir, 'src/data/tr/exercises.tr.json');
const outputPath = path.join(__dirname, 'exercise_prompts.json');

const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const trMap = JSON.parse(fs.readFileSync(trPath, 'utf8'));

const formatToken = (value) => value.replaceAll('_', ' ').trim();

function firstSentence(text, maxLen = 180) {
  if (!text) return '';
  const cleaned = text.replace(/\s+/g, ' ').trim();
  const match = cleaned.match(/^.*?[.!?](?:\s|$)/);
  const sentence = (match ? match[0] : cleaned).trim();
  if (sentence.length <= maxLen) return sentence;
  return sentence.slice(0, maxLen).replace(/\s+\S*$/, '').trim() + '.';
}

function buildPrompt(exercise) {
  const equipment = exercise.equipment.length
    ? `using ${exercise.equipment.map(formatToken).join(' and ')}`
    : 'using bodyweight only, no extra equipment';
  const muscles = exercise.primaryMuscles.map(formatToken).join(' and ');
  const desc = firstSentence(exercise.description, 170);
  const startStep = exercise.instructions[0] ? firstSentence(exercise.instructions[0], 130) : '';
  const moveStep = exercise.instructions[1] ? firstSentence(exercise.instructions[1], 130) : '';
  const cue = [startStep, moveStep].filter(Boolean).join(' ');
  const sideNote = exercise.isUnilateral ? 'Demonstrating cleanly on one side with controlled tempo.' : 'Smooth, controlled full repetition.';

  return [
    'Clean modern fitness studio with dark charcoal background, soft even studio lighting, static full-body camera angle, no text or logos.',
    `An athletic trainer wearing plain dark fitted gym clothes demonstrates the "${exercise.name}" exercise ${equipment}.`,
    `Target muscles: ${muscles}.`,
    desc,
    cue,
    sideNote,
    'Realistic human anatomy, natural joint motion, firm grip and stable equipment contact, steady camera.',
  ]
    .filter(Boolean)
    .join(' ');
}

const negativePrompt = [
  'text',
  'watermark',
  'logo',
  'subtitles',
  'blurry',
  'low quality',
  'worst quality',
  'distorted anatomy',
  'extra limbs',
  'extra fingers',
  'warped equipment',
  'floating weights',
  'camera shake',
  'fast cuts',
  'scene transition',
  'flicker',
  'jittery motion',
].join(', ');

const items = catalog.map((exercise, index) => ({
  index,
  id: exercise.id,
  name: exercise.name,
  nameTr: trMap[exercise.id]?.name ?? exercise.name,
  category: exercise.category,
  bodyPart: exercise.bodyPart,
  difficulty: exercise.difficulty,
  equipment: exercise.equipment,
  primaryMuscles: exercise.primaryMuscles,
  secondaryMuscles: exercise.secondaryMuscles,
  isUnilateral: Boolean(exercise.isUnilateral),
  prompt: buildPrompt(exercise),
  negative_prompt: negativePrompt,
}));

fs.writeFileSync(outputPath, JSON.stringify(items, null, 2) + '\n', 'utf8');
console.log(`${items.length} hareket için prompt dosyası oluşturuldu: ${outputPath}`);
