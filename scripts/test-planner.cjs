const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { createRequire } = require('node:module');
function loadFile(file, deps = {}) {
  const source = require.resolve('../src/data/' + file + '.ts');
  const compiled = ts.transpileModule(fs.readFileSync(source, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  });
  const exports = {};
  new Function('require', 'exports', compiled.outputText)(key => deps[key] ?? createRequire(source)(key), exports);
  return exports;
}
const shared = loadFile('requirements');
const rules = loadFile('planner', { './requirements': shared });
const { equipmentSummary } = loadFile('labels', { './requirements': shared });
const catalog = new Map(require('../assets/catalog/exercises.json').map(e => [e.id,e]));
const keys = Object.keys(rules.gear);
const extras = {
  'pause-squat': ['rack'], 'paused-bench-press': ['flat_bench','rack'],
  'wide-grip-bench-press': ['flat_bench','rack'], 'bulgarian-split-squat': ['flat_bench'],
  'dumbbell-hip-thrust': ['flat_bench'], 'single-arm-dumbbell-bench-press': ['flat_bench'],
  'smith-machine-hip-thrust': ['flat_bench'], 'smith-machine-bench-press': ['flat_bench'],
  'bent-arm-barbell-pullover': ['flat_bench'], 'hip-thrust': ['flat_bench'],
  'bench-press': ['flat_bench', 'rack'], squat: ['rack'],
  'db-bench-press': ['flat_bench'], 'single-arm-db-row': ['flat_bench'],
  'kneeling-cable-row': ['rope'], 'cable-crunch': ['rope'], 'cable-pull-through': ['rope'],
};
function candidates(equipment, level) {
  return ['Diz','Kalça','İtiş','Çekiş','Merkez','Yardımcı','Ek'].flatMap(g => rules.choices(g, { equipment, level }));
}
const full = candidates(keys, 2);
const ids = full.map(e => e.id);
assert.equal(new Set(ids).size, full.length);
for (const id of Object.keys(extras)) assert(ids.includes(id), id);
assert(!candidates(['barbell'], 2).some(e => e.id === 'bent-arm-barbell-pullover'));
assert(candidates(['barbell','flat_bench'], 1).some(e => e.id === 'bent-arm-barbell-pullover'));
const reconciled = require('./planner-reconciled.json');
assert.equal(Object.keys(reconciled).length, 62);
const extraGear = require('./planner-extras.json');
assert.equal(Object.keys(extraGear).length, 239);
assert.equal(full.length, 523);
assert.deepEqual(rules.choices('Ek', {equipment:keys,level:2}).map(e=>e.id), Object.keys(extraGear));
for (const level of [0,1,2]) {
  const allowed = rules.choices('Ek', {equipment: keys,level});
  assert.deepEqual(allowed.map(e=>e.id), Object.keys(extraGear).filter(id =>
    ['beginner','intermediate','advanced'].slice(0,level+1).includes(catalog.get(id).difficulty)));
}
const doses = { olympic:[3,2,150,false], plyometrics:[2,4,90,false],
  stretching:[1,6,30,false], cardio:[3,30,45,true], strength:[2,20,60,true] };
let reviewedCount = 0;
for (const e of full) {
  const rule = rules.prescription(e.id);
  if (e.category === 'strength' && e.id !== 'plate-pinch') {
    assert.equal(rule, undefined);
    continue;
  }
  assert.deepEqual([rule.sets,rule.amount,rule.rest,rule.timed], doses[e.category]);
  reviewedCount++;
}
assert.equal(reviewedCount,41);
const additions = { ...extraGear, ...require('./planner-reviewed.json'), ...reconciled };
for (const id of Object.keys(additions)) assert(ids.includes(id), id);
function expectedGear(e) {
  return additions[e.id] ?? [...e.equipment, ...(extras[e.id] ?? [])];
}
assert(!candidates(['cable','rope'], 2).some(e => e.id === 'lat-pulldown'));
assert(ids.includes('flutter-kicks'));
assert(ids.includes('trx-lunge'));
const barOnly = { equipment: ['pull_up_bar'], goal: 0, count: 3, level: 0 };
const accessory = rules.generate({ ...barOnly, accessory: true });
assert.deepEqual(accessory.missing, ['Çekiş']);
assert.equal(accessory.days.flatMap(d => d.items).filter(i => i.group === 'Yardımcı').length, 1);
assert(!rules.generate(barOnly).days[0].items.some(i => i.group === 'Yardımcı'));
assert(!rules.generate({ ...barOnly, equipment: [], accessory: true }).days[0].items.some(i => i.group === 'Yardımcı'));
assert(!candidates(['ez_bar'], 2).some(e => e.id === 'ez-bar-bench-press'));
assert(candidates(['ez_bar','flat_bench'], 2).some(e => e.id === 'ez-bar-bench-press'));
const reviewed = Object.values(shared.groups).flatMap(g => Object.values(g.moves).flat());
assert.deepEqual([...ids].sort(), [...reviewed, ...Object.keys(extraGear)].sort());
for (const e of catalog.values()) {
  if (!ids.includes(e.id)) {
    assert.match(equipmentSummary(e), /doğrulanmadı/);
    continue;
  }
  const expected = expectedGear(e);
  assert.deepEqual(shared.requirements(e), expected);
  assert.equal(equipmentSummary(e), expected.map(k => rules.gear[k]).join(' + ') || 'Vücut ağırlığı');
  assert.equal(shared.requirements({ ...e, equipment: ['unknown'] }), undefined);
}
// Exhaust the original 17 switches, then exercise every minimal setup, every
// missing component (even with all unrelated gear available), and all pairs.
const presets = new Map();
function verify(equipment, includePlans) {
  const expected = full.filter(e => expectedGear(e).every(k => equipment.includes(k)));
  assert.deepEqual(candidates(equipment, 2).map(e => e.id), expected.map(e => e.id));
  if (includePlans) presets.set([...equipment].sort().join(','), equipment);
}
const original = keys.slice(0, 17);
for (let mask = 0; mask < 2 ** original.length; mask++) {
  const equipment = original.filter((_, i) => mask & (1 << i));
  verify(equipment, mask < 32 || equipment.length <= 2 || equipment.length >= original.length - 1);
}
verify(keys, true);
for (const key of keys) {
  verify([key], true);
  verify(keys.filter(k => k !== key), true);
  for (const other of keys) if (other > key) verify([key,other], false);
}
for (const e of full) {
  const required = expectedGear(e);
  verify(required, true);
  for (const k of required) verify(required.filter(x => x !== k), true);
}
console.log(keys.length, 'options', full.length, 'exercises', 'original combinations and extended setups OK');
let checked = 0;
for (const equipment of presets.values())
for (let level = 0; level < 3; level++)
for (let goal = 0; goal < 3; goal++)
for (let count = 1; count <= 5; count++) {
  const plan = rules.generate({ equipment, level, goal, count });
  const pull = Object.values(shared.groups['Çekiş'].moves).flat().some(id => {
    const e = catalog.get(id);
    return ['beginner','intermediate','advanced'].slice(0, level+1).includes(e.difficulty)
      && expectedGear(e).every(k => equipment.includes(k));
  });
  assert.deepEqual(plan.missing, pull ? [] : ['Çekiş']);
  assert.equal(plan.days.length, count);
  const groups = new Set();
  for (const day of plan.days) {
    assert(day.items.length > 0);
    assert.equal(new Set(day.items.map(item => item.exerciseId)).size, day.items.length);
    for (const item of day.items) {
      groups.add(item.group);
      const e = catalog.get(item.exerciseId);
      assert(expectedGear(e).every(k => equipment.includes(k)));
      assert(['beginner','intermediate','advanced'].slice(0, level+1).includes(e.difficulty));
      assert.equal(item.reps, [12,6,10][goal]);
    }
  }
  assert.equal(groups.size, pull ? 5 : 4);
  checked++;
}
console.log(checked, 'plans OK');

// Exercise the same write guard as SQLite without touching an actual profile.
async function checkDraft() {
  const { insertDraft } = loadFile('../db/insertDraft', { '../data/planner': rules });
  const prefs = { ...barOnly, level: 2, count: 1, equipment: ['dumbbell'] };
  const { days } = rules.generate(prefs);
  const draft = { id: 'test', prefs, days, name: 'Test' };
  const items = days[0].items;
  const extra = { ...items[0], group: 'Ek', exerciseId: 'bicep-curl', sets: 4 };
  const writes = [];
  const db = { runAsync: async (...args) => writes.push(args) };
  items.push(extra);
  await insertDraft(db, draft);
  assert.deepEqual(writes.at(-1).slice(3,5), ['bicep-curl',4]);
  items.push(extra);
  await assert.rejects(insertDraft(db, draft));
  items.pop();
  for (const invalid of ['plate-pinch', 'barbell-curl', 'db-preacher-curl', 'rowing-machine']) {
    extra.exerciseId = invalid;
    await assert.rejects(insertDraft(db, draft));
  }
  extra.exerciseId = 'db-preacher-curl';
  prefs.equipment.push('preacher');
  await insertDraft(db, draft);
  const jump = { ...extra, exerciseId: 'jumping-jacks', reps: 45 };
  items.push(jump);
  items.unshift({ ...extra, exerciseId: 'jump-squat', reps: 4 });
  await insertDraft(db, draft);
  assert.equal(writes.at(-1)[5], 0);
  assert.equal(writes.at(-1).at(-1), 45);
  for (const invalid of [0, 4, 3601, 5.5]) {
    jump.reps = invalid;
    await assert.rejects(insertDraft(db, draft));
  }
  jump.reps = 30;
  items.shift();
  items.shift();
  await assert.rejects(insertDraft(db, draft));
  console.log('Optional exercise save guards OK');
}
checkDraft().catch(error => { console.error(error); process.exitCode = 1; });

// Use actual catalog readers against intentionally stale exercise metadata.
// Browser tests cover real SQL, navigation and persistence separately.
async function checkCatalogSurfaces() {
  const localization = loadFile('localization');
  const labels = loadFile('labels', { './requirements': shared });
  const nodeCrypto = require('node:crypto');
  const data = loadFile('../db/database', {
    '@/data/localization': localization,
    '../data/labels': labels,
    '../data/requirements': shared,
    '../auth/crypto': { sha256Hex: (v) => nodeCrypto.createHash('sha256').update(v).digest('hex') },
  });
  const entries = [...catalog.values()];
  const snapshots = entries.map((e,i) => ({
    id:e.id, name:'stale', primary_muscles:'[]', secondary_muscles:'[]', equipment:'[]',
    is_favorite:i===0 ? 1 : 0, plan_id:'plan'+i, sets:1, reps:17, duration_seconds:null, rest_seconds:75, position:i,
  }));
  const store = {
    async getFirstAsync(sql,id) {
      if (sql.includes('FROM exercises')) return snapshots.find(row => row.id === id);
      if (sql.includes('FROM workout_sessions')) return {day_id:'day',completed_at:null};
      if (sql.includes('FROM training_days')) return {id:'day'};
      assert.fail(sql);
    },
    async runAsync(sql) { assert(sql.includes('INSERT INTO workout_slots')); },
    async getAllAsync(sql) {
      if (sql.includes('FROM workout_slots')) return snapshots.map(r => ({planId:r.plan_id,setNumber:1}));
      if (sql.includes('FROM workout_sets')) return [];
      if (sql.includes('FROM program_exercises') || sql.includes('FROM exercises')) return snapshots;
      assert.fail(sql);
    },
  };
  const byId = rows => new Map(rows.map(e=>[e.id,e]));
  const day = byId(await data.getPlannedExercises(store,'day'));
  const session = await data.readWorkout(store,'session');
  const workout = byId(session.pending.map(item=>item.move));
  const library = byId(await data.getExercises(store));
  const planner = byId(full);
  const images = fs.readFileSync(require.resolve('../src/data/exerciseImages.ts'),'utf8');
  const animations = require('./animated-exercises.json');
  const trs = require('../src/data/tr/exercises.tr.json');
  assert.equal(library.get(entries[0].id).isFavorite,true);
  for (const e of entries) {
    const id = e.id;
    const asset = images.split('\n').find(line => line.includes('"'+id+'":'));
    for (const suffix of ['-start.webp','-peak.webp']) {
      assert(asset?.includes('/'+id+suffix+"'"),id+suffix);
    }
    assert(asset?.includes('hasVideo: true'), id + ' hasVideo');
    assert.deepEqual([...animations[id]].sort(),[...e.primaryMuscles].sort(),id);
    assert(e.primaryMuscles.length && !e.primaryMuscles.some(m=>e.secondaryMuscles.includes(m)),id);
    const actual = [library.get(id), await data.getExerciseById(store,id), planner.get(id)].map(localization.localizeExercise);
    for (const shown of [...actual,day.get(id),workout.get(id)]) {
      for (const key of ['name','description','instructions','tips']) assert.deepEqual(shown[key],trs[id][key],id);
      for (const key of ['primaryMuscles','secondaryMuscles','equipment']) assert.deepEqual(shown[key],e[key],id);
      assert.equal(labels.equipmentSummary(shown),labels.equipmentSummary(e));
      assert.equal(labels.muscleSummary(shown),labels.muscleSummary(e));
    }
    assert.equal(workout.get(id).reps,17);
    assert.equal(workout.get(id).durationSeconds,null);
    assert.equal(workout.get(id).restSeconds,75);
  }
  for (const equipment of labels.equipmentFilters) {
    const found = await data.getExercises(store,{equipment});
    const expected = full.filter(e => equipment==='bodyweight' ? !e.required.length :
      equipment==='leg_curl' ? e.equipment.includes('leg_curl') : e.required.includes(equipment));
    assert.deepEqual(found.map(e=>e.id).sort(),expected.map(e=>e.id).sort(),equipment);
  }
  for (const muscle of new Set(entries.flatMap(e=>[...e.primaryMuscles,...e.secondaryMuscles]))) {
    const found = await data.getExercises(store,{muscle});
    assert.deepEqual(found.map(e=>e.id).sort(),entries.filter(e=>e.primaryMuscles.includes(muscle) ||
      e.secondaryMuscles.includes(muscle)).map(e=>e.id).sort(),muscle);
  }
  console.log(entries.length,'catalog, detail, planner, saved day, workout, stale rows and filters OK');
}
checkCatalogSurfaces().catch(error => { console.error(error); process.exitCode = 1; });
