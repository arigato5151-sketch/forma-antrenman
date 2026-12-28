import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = process.cwd();

function loadTsModule(relPath) {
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
  const context = vm.createContext({
    module: mod,
    exports: mod.exports,
    require,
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
    Uint8Array,
    Uint32Array,
    DataView,
    TextEncoder,
    Error,
    crypto: globalThis.crypto,
  });
  new vm.Script(transpiled.outputText, { filename: fullPath }).runInContext(context);
  return mod.exports;
}

const cryptoMod = loadTsModule('src/auth/crypto.ts');
const backupMod = loadTsModule('src/auth/backup.ts');

// 1) PBKDF2 hash/verify testleri
const first = cryptoMod.hashPassword('GucluSifre123!');
assert.ok(first.hash.startsWith('pbkdf2-sha256:5000:'), 'Hash formatı beklenildiği gibi olmalı');
assert.equal(first.salt.length, 32, '16 byte hex salt 32 karakter olmalı');
assert.equal(cryptoMod.verifyPassword('GucluSifre123!', first.salt, first.hash), true, 'Doğru şifre onaylanmalı');
assert.equal(cryptoMod.verifyPassword('YanlisSifre', first.salt, first.hash), false, 'Yanlış şifre reddedilmeli');
assert.equal(cryptoMod.verifyPassword('GucluSifre123!', first.salt, 'pbkdf2-sha256:5000:nothex'), false, 'Bozuk hash reddedilmeli');

// Aynı salt deterministik sonuç üretmeli
const sameSalt = cryptoMod.hashPassword('GucluSifre123!', first.salt);
assert.equal(sameSalt.hash, first.hash, 'Aynı şifre + salt aynı hash üretmeli');

// Farklı salt farklı hash üretmeli
const second = cryptoMod.hashPassword('GucluSifre123!');
assert.notEqual(second.salt, first.salt, 'Her çağrıda yeni salt üretilmeli');
assert.notEqual(second.hash, first.hash, 'Farklı salt farklı hash üretmeli');

// 2) JSON yedek oluşturma / doğrulama / API anahtarı filtreleme testleri
const sampleWorkspace = {
  version: 1,
  favorites: ['push-up'],
  notes: [{ exerciseId: 'push-up', body: 'Dirsekler 45 derece', revision: 1 }],
  programs: [{ id: 'p1', name: 'Tüm Vücut', createdAt: '2026-12-28T07:00:00.000Z' }],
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
  sessions: [{ id: 's1', dayId: 'd1', startedAt: '2026-12-28T07:10:00.000Z', completedAt: null }],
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
    weight: 0,
    reps: 12,
    durationSeconds: null,
    completedAt: '2026-12-28T07:12:00.000Z',
  }],
  settings: [
    { key: 'ai.gemini.model', value: 'auto' },
    { key: 'ai.gemini.api_key', value: 'SECRET_SHOULD_BE_DROPPED' },
    { key: 'resume.last_route', value: '/workout/s1' },
  ],
};

const sampleAccount = {
  id: 'acc-1',
  fullName: 'Ahmet Yılmaz',
  email: 'AHMET@ORNEK.COM',
  passwordHash: first.hash,
  passwordSalt: first.salt,
  createdAt: '2026-12-28T07:00:00.000Z',
  updatedAt: '2026-12-28T07:05:00.000Z',
  lastLoginAt: '2026-12-28T07:05:00.000Z',
};

const payload = backupMod.buildBackupPayload(sampleWorkspace, sampleAccount);
const rawJson = JSON.stringify(payload, null, 2);
assert.ok(!rawJson.includes('SECRET_SHOULD_BE_DROPPED'), 'Gemini API anahtarı asla yedek JSON içine girmemeli');

const parsed = backupMod.parseBackupJson(rawJson);
assert.equal(parsed.format, 'forma-backup');
assert.equal(parsed.schemaVersion, 1);
assert.equal(parsed.account?.email, 'ahmet@ornek.com', 'E-posta normalize edilmeli');
assert.equal(parsed.workspace.programs.length, 1);
assert.equal(parsed.workspace.sessions.length, 1);
assert.equal(parsed.workspace.settings.some((s) => s.key === 'ai.gemini.api_key'), false);
assert.equal(parsed.workspace.settings.some((s) => s.key === 'resume.last_route'), true);

// 3) Bozuk yedek reddi testleri
assert.throws(() => backupMod.parseBackupJson(''), /boş/);
assert.throws(() => backupMod.parseBackupJson('{bozuk'), /JSON/);
assert.throws(() => backupMod.parseBackupJson('{"format":"baska","schemaVersion":1}'), /geçerli/);
assert.throws(() => {
  const broken = JSON.parse(rawJson);
  delete broken.workspace.programs;
  backupMod.parseBackupJson(JSON.stringify(broken));
}, /programs/);

console.log('test-auth-backup: OK (PBKDF2, doğrulama, API anahtarı filtresi ve bozuk yedek reddi geçti)');
