import test from 'node:test';
import assert from 'node:assert/strict';

import { loadTsModule } from './helpers/loadTs.mjs';

const pb = loadTsModule('src/ai/programBuilder.ts');

test('buildFilteredCatalogList ekipman moduna göre filtreler', () => {
  const bodyweightList = pb.buildFilteredCatalogList('Evde sadece vücut ağırlığı', 20);
  const lines = bodyweightList.trim().split('\n');
  assert.ok(lines.length > 0 && lines.length <= 20);
  // Vücut ağırlığı kompakt formatı "id|ad" (2 sütun) olmalıdır.
  assert.ok(lines.every((line) => line.split('|').length === 2));

  const gymList = pb.buildFilteredCatalogList('Tam spor salonu', 30);
  assert.ok(gymList.trim().split('\n').length === 30);
});

test('parseProgramInterviewTurn geçerli JSON ve markdown kod bloğunu ayrıştırır', () => {
  const raw = '```json\n' + JSON.stringify({
    status: 'program',
    message: 'Program hazır.',
    program: {
      name: 'Başlangıç Planı',
      summary: 'Haftada 3 gün',
      days: [
        {
          name: 'Gün 1',
          exercises: [
            { exercise_id: 'push-up', sets: 99, reps: 500, rest_seconds: 1, note: 'Kontrollü in' },
            { exercise_id: 'olmayan-hareket-id', sets: 3, reps: 10, rest_seconds: 60 },
          ],
        },
      ],
    },
  }) + '\n```';

  const result = pb.parseProgramInterviewTurn(raw);
  assert.equal(result.status, 'program');
  assert.equal(result.program.skippedCount, 1);
  assert.equal(result.program.days[0].exercises.length, 1);
  const ex = result.program.days[0].exercises[0];
  assert.equal(ex.exerciseId, 'push-up');
  assert.equal(ex.sets, 10, 'set üst sınırı 10 olmalı');
  assert.equal(ex.reps, 30, 'tekrar üst sınırı 30 olmalı');
  assert.equal(ex.restSeconds, 15, 'dinlenme alt sınırı 15 sn olmalı');
});

test('parseProgramInterviewTurn bozuk yanıtta güvenli soru moduna düşer', () => {
  const fallback = pb.parseProgramInterviewTurn('Bu geçerli bir JSON değil.');
  assert.equal(fallback.status, 'question');
  assert.equal(fallback.message, 'Bu geçerli bir JSON değil.');
  assert.deepEqual([...fallback.quickReplies], []);
});
