import test from 'node:test';
import assert from 'node:assert/strict';

import { loadTsModule } from './helpers/loadTs.mjs';

const dbMod = loadTsModule('src/db/database.ts');

test('updatePlannedExercise allowlist ve aralık dışı değerleri reddeder', async () => {
  const calls = [];
  const fakeDb = {
    async runAsync(sql, ...args) {
      calls.push({ sql, args });
      return { changes: 1 };
    },
  };

  await dbMod.updatePlannedExercise(fakeDb, 'plan-1', 'sets', 4);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /SET sets = \?/);

  await assert.rejects(
    () => dbMod.updatePlannedExercise(fakeDb, 'plan-1', 'id; DROP TABLE exercises', 1),
    /Geçersiz program alanı/,
  );
  await assert.rejects(() => dbMod.updatePlannedExercise(fakeDb, 'plan-1', 'sets', 0), /1 ile 50/);
  await assert.rejects(() => dbMod.updatePlannedExercise(fakeDb, 'plan-1', 'reps', 1001), /1 ile 1000/);
  await assert.rejects(() => dbMod.updatePlannedExercise(fakeDb, 'plan-1', 'rest_seconds', 10), /15 ile 3600/);
});

test('saveWorkoutSet ve updateLoggedWorkoutSet sınır kontrollerini uygular', async () => {
  const fakeDb = { async runAsync() { return { changes: 1 }; } };
  const item = {
    planId: 'pe1',
    setNumber: 1,
    kind: 'normal',
    extra: 0,
    timerStarted: null,
    measured: null,
    revision: 0,
    skipped: 0,
    sortOrder: 0,
    move: { sets: 3, durationSeconds: null },
  };

  await assert.rejects(() => dbMod.saveWorkoutSet(fakeDb, 's1', item, -1, 10), /0 ile 2000/);
  await assert.rejects(() => dbMod.saveWorkoutSet(fakeDb, 's1', item, 2500, 10), /0 ile 2000/);
  await assert.rejects(() => dbMod.saveWorkoutSet(fakeDb, 's1', item, 50, 0), /Geçersiz set/);
  await assert.rejects(() => dbMod.updateLoggedWorkoutSet(fakeDb, 'set1', 5000, 10, false), /0 ile 2000/);
  await assert.rejects(() => dbMod.updateLoggedWorkoutSet(fakeDb, 'set1', 20, 0, false), /tam sayı/);
});

test('createProgram, renameProgram ve saveGeneratedProgramToTx geçersiz adları reddeder', async () => {
  const fakeDb = { async runAsync() { return { changes: 1 }; } };
  await assert.rejects(() => dbMod.createProgram(fakeDb, '   '), /1 ile 120/);
  await assert.rejects(() => dbMod.renameProgram(fakeDb, 'p1', 'a'.repeat(121)), /1 ile 120/);
  await assert.rejects(() => dbMod.saveGeneratedProgramToTx(fakeDb, { name: 'Test', days: [] }), /en az bir gün/);
});

test('readWorkout atlanan slotları dışlar, sortOrder sırasını uygular ve last setini döner', async () => {
  const fakeDb = {
    async runAsync() { return { changes: 0 }; },
    async getFirstAsync(sql) {
      if (sql.includes('FROM workout_sessions')) return { day_id: 'd1', completed_at: null };
      if (sql.includes('FROM training_days')) return { id: 'd1', programId: 'p1', name: 'Gün 1', position: 0 };
      return null;
    },
    async getAllAsync(sql) {
      if (sql.includes('FROM program_exercises')) {
        return [
          {
            id: 'push-up', plan_id: 'pe1', sets: 1, reps: 10, duration_seconds: null, rest_seconds: 60, position: 0,
            name: 'Push-Up', description: '', instructions: '[]', tips: '[]', category: 'strength', body_part: 'chest',
            difficulty: 'beginner', equipment: '[]', primary_muscles: '["chest"]', secondary_muscles: '[]',
            is_unilateral: 0, image_start: '', image_peak: '', source: '[]', license: '[]', is_favorite: 0,
          },
          {
            id: 'bodyweight-squat', plan_id: 'pe2', sets: 1, reps: 12, duration_seconds: null, rest_seconds: 60, position: 1,
            name: 'Squat', description: '', instructions: '[]', tips: '[]', category: 'strength', body_part: 'upper_legs',
            difficulty: 'beginner', equipment: '[]', primary_muscles: '["quadriceps"]', secondary_muscles: '[]',
            is_unilateral: 0, image_start: '', image_peak: '', source: '[]', license: '[]', is_favorite: 0,
          },
          {
            id: 'plank', plan_id: 'pe3', sets: 1, reps: 0, duration_seconds: 30, rest_seconds: 60, position: 2,
            name: 'Plank', description: '', instructions: '[]', tips: '[]', category: 'strength', body_part: 'core',
            difficulty: 'beginner', equipment: '[]', primary_muscles: '["abs"]', secondary_muscles: '[]',
            is_unilateral: 0, image_start: '', image_peak: '', source: '[]', license: '[]', is_favorite: 0,
          },
        ];
      }
      if (sql.includes('FROM workout_slots')) {
        return [
          { planId: 'pe1', setNumber: 1, kind: 'normal', extra: 0, revision: 0, timerStarted: null, measured: null, skipped: 0, sortOrder: 2 },
          { planId: 'pe2', setNumber: 1, kind: 'normal', extra: 0, revision: 0, timerStarted: null, measured: null, skipped: 1, sortOrder: 0 },
          { planId: 'pe3', setNumber: 1, kind: 'normal', extra: 0, revision: 0, timerStarted: null, measured: null, skipped: 0, sortOrder: 0 },
        ];
      }
      if (sql.includes('FROM workout_sets')) {
        return [
          { id: 'set-9', planId: 'pe2', setNumber: 1, weight: 40, reps: 12, durationSeconds: null, saved: '2026-12-31T10:00:00.000Z' },
        ];
      }
      return [];
    },
  };

  const result = await dbMod.readWorkout(fakeDb, 's1');
  assert.ok(result);
  assert.deepEqual(JSON.parse(JSON.stringify(result.pending.map((item) => item.planId))), ['pe3', 'pe1']);
  assert.equal(result.loggedCount, 1);
  assert.equal(result.last?.id, 'set-9');
  assert.equal(result.last?.weight, 40);
});
