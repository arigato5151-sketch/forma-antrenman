import test from 'node:test';
import assert from 'node:assert/strict';

import { loadTsModule } from './helpers/loadTs.mjs';

test('createChunkedSecureStorage 5.000 karakterlik oturumu 3 parçaya bölüp geri birleştirir', async () => {
  const store = new Map();
  const adapter = {
    async getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    async setItem(k, v) {
      store.set(k, v);
    },
    async removeItem(k) {
      store.delete(k);
    },
  };

  const { createChunkedSecureStorage } = loadTsModule('src/cloud/storage.ts');
  const storage = createChunkedSecureStorage(adapter, 1800);
  const longValue = 'A'.repeat(1800) + 'B'.repeat(1800) + 'C'.repeat(1400);

  await storage.setItem('sb-session', longValue);
  assert.equal(store.get('sb-session.chunks'), '3');
  assert.equal(await storage.getItem('sb-session'), longValue);

  await storage.removeItem('sb-session');
  assert.equal(store.size, 0);
  assert.equal(await storage.getItem('sb-session'), null);
});

test('buildRemoteSnapshotFromRows uzak satırları geçerli WorkspaceSnapshot yapısına dönüştürür', () => {
  const { buildRemoteSnapshotFromRows } = loadTsModule('src/cloud/sync.ts', {
    mocks: {
      '@/cloud/supabase': { supabase: {} },
      '@/db/provider': { applyWorkspaceSnapshot: async () => {} },
      '@/db/database': { setAppSetting: async () => {} },
      '@/auth/backup': { captureWorkspaceSnapshot: async () => ({}) },
    },
  });

  const snap = buildRemoteSnapshotFromRows({
    programs: [{ id: 'p1', name: 'Bulut Program', created_at: '2026-12-31T10:00:00Z' }],
    days: [{ id: 'd1', program_id: 'p1', name: 'Gün 1', position: 0 }],
    programExercises: [{
      id: 'pe1', day_id: 'd1', exercise_id: 'push-up',
      sets: 3, reps: 12, rest_seconds: 90, position: 0, duration_seconds: null,
    }],
    sessions: [{ id: 's1', day_id: 'd1', started_at: '2026-12-31T10:05:00Z', completed_at: null }],
    slots: [{
      session_id: 's1', program_exercise_id: 'pe1', set_number: 1,
      kind: 'normal', extra: 0, revision: 0, timer_started: null, measured_seconds: null,
    }],
    sets: [{
      id: 'set1', session_id: 's1', program_exercise_id: 'pe1', set_number: 1,
      weight: 25, reps: 12, duration_seconds: null, completed_at: '2026-12-31T10:07:00Z',
    }],
    notes: [{ exercise_id: 'push-up', body: 'Harika form', revision: 1 }],
    favorites: [{ exercise_id: 'push-up' }],
  });

  assert.equal(snap.version, 1);
  assert.equal(snap.programs[0].createdAt, '2026-12-31T10:00:00Z');
  assert.equal(snap.programExercises[0].restSeconds, 90);
  assert.equal(snap.sets[0].weight, 25);
  assert.equal(snap.favorites[0], 'push-up');
});
