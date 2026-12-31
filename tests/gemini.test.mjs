import test from 'node:test';
import assert from 'node:assert/strict';

import { loadTsModule } from './helpers/loadTs.mjs';

test('scoreModelPriority ve buildThinkingConfig hızlı modelleri önceliklendirir', () => {
  const gemini = loadTsModule('src/ai/gemini.ts');
  assert.ok(gemini.scoreModelPriority('gemini-2.5-flash-lite') > gemini.scoreModelPriority('gemini-2.5-flash'));
  assert.ok(gemini.scoreModelPriority('gemini-2.5-flash') > gemini.scoreModelPriority('gemini-2.5-pro'));
  assert.deepEqual({ ...gemini.buildThinkingConfig('gemini-2.5-flash', 'off') }, { thinkingBudget: 0 });
  assert.deepEqual({ ...gemini.buildThinkingConfig('gemini-2.5-flash', 'low') }, { thinkingBudget: 256 });
});

test('listAvailableGeminiModels hata mesajında API anahtarı sızdırmaz ve cache temizlenir', async () => {
  let fetchCalls = 0;
  const fakeKey = 'AIzaSECRETKEY1234567890';
  const gemini = loadTsModule('src/ai/gemini.ts', {
    globals: {
      fetch: async () => {
        fetchCalls += 1;
        return {
          ok: false,
          status: 400,
          async json() {
            return { error: { message: 'API_KEY_INVALID' } };
          },
        };
      },
    },
  });

  await assert.rejects(
    () => gemini.listAvailableGeminiModels(fakeKey, undefined, true),
    (err) => {
      assert.ok(!err.message.includes('AIza'), 'Anahtar öneki hata mesajında olmamalı');
      assert.ok(!err.message.includes('karakter'), 'Anahtar uzunluğu hata mesajında olmamalı');
      return true;
    },
  );
  assert.equal(fetchCalls, 1);
  gemini.clearGeminiMemoryCache();
});

test('listAvailableGeminiModels dış AbortSignal iptalini fetch signaline iletir', async () => {
  let observedSignalAborted = false;
  const controller = new AbortController();
  const gemini = loadTsModule('src/ai/gemini.ts', {
    globals: {
      fetch: async (_url, init) => {
        return new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            observedSignalAborted = true;
            const err = new Error('Aborted');
            err.name = 'AbortError';
            reject(err);
          });
        });
      },
    },
  });

  const pending = gemini.listAvailableGeminiModels('AIzaTEST12345678', controller.signal, true);
  setTimeout(() => controller.abort(), 10);
  await assert.rejects(() => pending, /iptal/i);
  assert.equal(observedSignalAborted, true);
});
