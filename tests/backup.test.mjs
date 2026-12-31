import test from 'node:test';
import assert from 'node:assert/strict';

import { loadTsModule } from './helpers/loadTs.mjs';

const backupMod = loadTsModule('src/auth/backup.ts');

function sampleWorkspace() {
  return {
    version: 1,
    favorites: ['push-up'],
    notes: [{ exerciseId: 'push-up', body: 'Dirsekler 45 derece', revision: 1 }],
    programs: [{ id: 'p1', name: 'Tüm Vücut', createdAt: '2026-12-31T10:00:00.000Z' }],
    days: [{ id: 'd1', programId: 'p1', name: 'Gün 1', position: 0 }],
    programExercises: [{
      id: 'pe1',
      dayId: 'd1',
      exerciseId: 'push-up',
      sets: 3,
      reps: 12,
      restSeconds: 90,
      position: 0,
      durationSeconds: null,
    }],
    sessions: [{ id: 's1', dayId: 'd1', startedAt: '2026-12-31T10:10:00.000Z', completedAt: null }],
    slots: [{
      sessionId: 's1',
      programExerciseId: 'pe1',
      setNumber: 1,
      kind: 'normal',
      extra: 0,
      revision: 0,
      timerStarted: null,
      measuredSeconds: null,
    }],
    sets: [{
      id: 'set1',
      sessionId: 's1',
      programExerciseId: 'pe1',
      setNumber: 1,
      weight: 20,
      reps: 12,
      durationSeconds: null,
      completedAt: '2026-12-31T10:12:00.000Z',
    }],
    settings: [
      { key: 'ai.gemini.model', value: 'auto' },
      { key: 'ai.gemini.api_key', value: 'SUPER_SECRET_KEY' },
      { key: 'resume.last_route', value: '/workout/s1' },
    ],
  };
}

const sampleAccount = {
  id: 'acc-1',
  fullName: 'Deneme Kullanıcı',
  email: 'DENEME@FORMA.APP',
  passwordHash: 'SHOULD_NOT_APPEAR',
  passwordSalt: 'SHOULD_NOT_APPEAR_SALT',
  createdAt: '2026-12-31T10:00:00.000Z',
  updatedAt: '2026-12-31T10:05:00.000Z',
  lastLoginAt: '2026-12-31T10:05:00.000Z',
};

test('buildBackupPayload schemaVersion 2 üretir, hash ve API anahtarını dışlar', () => {
  const payload = backupMod.buildBackupPayload(sampleWorkspace(), sampleAccount);
  const raw = JSON.stringify(payload);
  assert.equal(payload.schemaVersion, 2);
  assert.ok(!raw.includes('SUPER_SECRET_KEY'));
  assert.ok(!raw.includes('passwordHash'));
  assert.ok(!raw.includes('passwordSalt'));
  assert.ok(!raw.includes('SHOULD_NOT_APPEAR'));
});

test('parseBackupJson eski v1 yedekleri kabul eder ve parola alanlarını atar', () => {
  const payload = backupMod.buildBackupPayload(sampleWorkspace(), sampleAccount);
  const legacy = {
    ...payload,
    schemaVersion: 1,
    account: {
      ...payload.account,
      passwordHash: 'legacy-hash',
      passwordSalt: 'legacy-salt',
    },
  };
  const parsed = backupMod.parseBackupJson(JSON.stringify(legacy));
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.account?.email, 'deneme@forma.app');
  assert.equal('passwordHash' in (parsed.account ?? {}), false);
  assert.equal('passwordSalt' in (parsed.account ?? {}), false);
});

test('parseBackupJson 5 MB üstü, dizi aşımı ve negatif/aşırı ağırlıkları reddeder', () => {
  assert.throws(() => backupMod.parseBackupJson('x'.repeat(5 * 1024 * 1024 + 1)), /5 MB/);

  const base = backupMod.buildBackupPayload(sampleWorkspace(), null);
  const tooMany = structuredClone(base);
  tooMany.workspace.favorites = Array.from({ length: 2001 }, (_, i) => `ex-${i}`);
  assert.throws(() => backupMod.parseBackupJson(JSON.stringify(tooMany)), /sınırı/);

  const negativeWeight = structuredClone(base);
  negativeWeight.workspace.sets[0].weight = -5;
  assert.throws(() => backupMod.parseBackupJson(JSON.stringify(negativeWeight)), /ağırlık/);

  const hugeWeight = structuredClone(base);
  hugeWeight.workspace.sets[0].weight = 5000;
  assert.throws(() => backupMod.parseBackupJson(JSON.stringify(hugeWeight)), /ağırlık/);
});
