import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import vm from 'node:vm';

import { loadTsModule, mobileRoot } from './helpers/loadTs.mjs';

const cryptoMod = loadTsModule('src/auth/crypto.ts');

test('hashPassword 50.000 iterasyonlu pbkdf2-sha256 üretir ve doğrular', () => {
  const { hash, salt } = cryptoMod.hashPassword('GucluSifre123!');
  assert.ok(hash.startsWith('pbkdf2-sha256:50000:'));
  assert.equal(salt.length, 32);
  assert.equal(cryptoMod.verifyPassword('GucluSifre123!', salt, hash), true);
  assert.equal(cryptoMod.verifyPassword('YanlisSifre!', salt, hash), false);
});

test('verifyPassword bozuk veya farklı biçimli hash değerlerini reddeder', () => {
  assert.equal(cryptoMod.verifyPassword('abc', 'salt', 'md5:100:deadbeef'), false);
  assert.equal(cryptoMod.verifyPassword('abc', 'salt', 'pbkdf2-sha256:50000:nothex'), false);
  assert.equal(cryptoMod.verifyPassword('abc', 'salt', 'pbkdf2-sha256:10:deadbeef'), false);
});

test('verifyPassword eski 5.000 iterasyonlu hash ile geriye dönük uyumludur', () => {
  const src = fs
    .readFileSync(path.join(mobileRoot, 'src/auth/crypto.ts'), 'utf8')
    .replace('DEFAULT_ITERATIONS = 50000', 'DEFAULT_ITERATIONS = 5000');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} };
  vm.runInContext(
    transpiled.outputText,
    vm.createContext({
      module: mod,
      exports: mod.exports,
      require: () => ({ getRandomValues: (arr) => globalThis.crypto.getRandomValues(arr) }),
      Uint8Array,
      Uint32Array,
      DataView,
      TextEncoder,
      Number,
      Error,
      crypto: globalThis.crypto,
    }),
  );
  const old = mod.exports.hashPassword('EskiParola!');
  assert.ok(old.hash.startsWith('pbkdf2-sha256:5000:'));
  assert.equal(cryptoMod.verifyPassword('EskiParola!', old.salt, old.hash), true);
});

test('generateSalt benzersiz 16-byte hex üretir ve sha256Hex 64 karakter döner', () => {
  const a = cryptoMod.generateSalt(16);
  const b = cryptoMod.generateSalt(16);
  assert.equal(a.length, 32);
  assert.notEqual(a, b);
  assert.equal(cryptoMod.sha256Hex('forma').length, 64);
});
