import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = process.cwd();

const catalog = JSON.parse(fs.readFileSync(path.join(root, 'assets/catalog/exercises.json'), 'utf8'));
const validIds = new Set(catalog.map((item) => item.id));
const trMap = JSON.parse(fs.readFileSync(path.join(root, 'src/data/tr/exercises.tr.json'), 'utf8'));

function loadTsModule(relPath, mocks = {}) {
  const fullPath = path.join(root, relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  const customRequire = (id) => {
    if (id in mocks) return mocks[id];
    return require(id);
  };
  const context = vm.createContext({
    module: mod,
    exports: mod.exports,
    require: customRequire,
    console,
    Date,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    Error,
    RegExp,
    parseFloat,
    setTimeout,
    clearTimeout,
    Promise,
  });
  new vm.Script(transpiled.outputText, { filename: fullPath }).runInContext(context);
  return mod.exports;
}

const geminiMod = loadTsModule('src/ai/gemini.ts', {
  '@/ai/settings': { sanitizeApiKey: (s) => s.trim() },
});

const builderMod = loadTsModule('src/ai/programBuilder.ts', {
  '../../assets/catalog/exercises.json': catalog,
  '@/data/labels': {
    difficultyLabel: (v) => v,
    equipmentSummary: (e) => (e.equipment || []).join(', '),
    muscleSummary: (e) => (e.primaryMuscles || []).join(', '),
  },
  '@/data/localization': {
    exerciseName: (e) => trMap[e.id]?.name || e.name,
  },
  '@/data/requirements': {
    prescription: () => undefined,
  },
  '@/ai/gemini': {},
});

// 1) buildThinkingConfig testleri (vm realm farkını önlemek için yapısal JSON karşılaştırması)
assert.equal(JSON.stringify(geminiMod.buildThinkingConfig('gemini-2.5-flash-lite', 'off')), JSON.stringify({ thinkingBudget: 0 }));
assert.equal(JSON.stringify(geminiMod.buildThinkingConfig('gemini-2.5-flash', 'off')), JSON.stringify({ thinkingBudget: 0 }));
assert.equal(JSON.stringify(geminiMod.buildThinkingConfig('gemini-2.5-flash', 'low')), JSON.stringify({ thinkingBudget: 256 }));
assert.equal(JSON.stringify(geminiMod.buildThinkingConfig('gemini-2.5-pro', 'off')), JSON.stringify({ thinkingBudget: 128 }));
assert.equal(JSON.stringify(geminiMod.buildThinkingConfig('gemini-3-flash-preview', 'off')), JSON.stringify({ thinkingLevel: 'MINIMAL' }));
assert.equal(JSON.stringify(geminiMod.buildThinkingConfig('gemini-3-flash-preview', 'low')), JSON.stringify({ thinkingLevel: 'LOW' }));
assert.equal(geminiMod.buildThinkingConfig('gemini-2.0-flash', 'off'), undefined);

// 2) scoreModelPriority testleri (flash-lite > flash > pro > thinking)
const sLite = geminiMod.scoreModelPriority('gemini-2.5-flash-lite');
const sFlash = geminiMod.scoreModelPriority('gemini-2.5-flash');
const sFlash20 = geminiMod.scoreModelPriority('gemini-2.0-flash');
const sPro = geminiMod.scoreModelPriority('gemini-2.5-pro');
const sThink = geminiMod.scoreModelPriority('gemini-2.5-flash-thinking');
assert.ok(sLite > sFlash, `flash-lite (${sLite}) > flash (${sFlash}) olmalı`);
assert.ok(sFlash > sFlash20, `gemini-2.5-flash (${sFlash}) > gemini-2.0-flash (${sFlash20}) olmalı`);
assert.ok(sFlash20 > sPro, `gemini-2.0-flash (${sFlash20}) > pro (${sPro}) olmalı`);
assert.ok(sPro > sThink, `pro (${sPro}) > thinking (${sThink}) olmalı`);

// 3) PROGRAM_INTERVIEW_STEPS testleri
assert.equal(builderMod.PROGRAM_INTERVIEW_STEPS.length, 5);
for (const step of builderMod.PROGRAM_INTERVIEW_STEPS) {
  assert.ok(step.question.length > 10);
  assert.ok(step.quickReplies.length >= 3);
}

// 4) buildFilteredCatalogList testleri
const fullUnfilteredSize = catalog
  .map((e) => `${e.id}|${trMap[e.id]?.name || e.name}|${e.equipment.length ? e.equipment.join(',') : 'vucut'}`)
  .join('\n').length;

for (const [label, eqText] of [
  ['ekipmansız', 'Evde sadece vücut ağırlığı'],
  ['dambıl', 'Evde dambıl + sehpa'],
  ['bant', 'Direnç bandı + barfiks barı'],
  ['spor salonu', 'Tam spor salonu'],
]) {
  const compact = builderMod.buildFilteredCatalogList(eqText, 150);
  const lines = compact.split('\n').filter(Boolean);
  assert.ok(lines.length > 20 && lines.length <= 150, `${label}: satır sayısı ${lines.length} beklendiği aralıkta olmalı`);
  assert.ok(
    compact.length < fullUnfilteredSize * 0.45,
    `${label}: katalog boyutu küçülmeli (${compact.length} < ${Math.round(fullUnfilteredSize * 0.45)})`,
  );
  for (const line of lines) {
    const id = line.split('|')[0];
    assert.ok(validIds.has(id), `${label}: geçersiz ID: ${id}`);
  }
  console.log(`catalog[${label}]: ${lines.length} hareket, ${compact.length} karakter (önceki: ${fullUnfilteredSize})`);
}

// 5) buildProgramPromptFromAnswers ve summarizeProgramForRevision
const prompt = builderMod.buildProgramPromptFromAnswers({
  goal: 'Kas geliştirme',
  level: 'Orta seviye (6 ay–2 yıl)',
  schedule: 'Haftada 4 gün · 60 dk',
  equipment: 'Tam spor salonu',
  focus: 'Sakatlığım yok, dengeli olsun',
});
assert.ok(prompt.includes('Kas geliştirme') && prompt.includes('Tam spor salonu'));

const summary = builderMod.summarizeProgramForRevision({
  name: 'Üst/Alt 4 Gün',
  summary: 'Test',
  skippedCount: 0,
  days: [
    {
      name: 'Üst Vücut A',
      exercises: [
        { exerciseId: 'push-up', sets: 3, reps: 12, durationSeconds: null, restSeconds: 90 },
        { exerciseId: 'plank', sets: 3, reps: 0, durationSeconds: 45, restSeconds: 60 },
      ],
    },
  ],
});
assert.ok(summary.includes('push-up (3x12, din:90sn)') && summary.includes('plank (3x45sn, din:60sn)'));

console.log('test-ai-speed: OK (thinkingConfig, model önceliği, yerel mülakat, katalog filtresi ve revizyon özeti geçti)');
