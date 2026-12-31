import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = process.cwd();

function mockRequire(id) {
  if (id === 'expo-crypto') {
    return {
      getRandomValues: (arr) => globalThis.crypto.getRandomValues(arr),
    };
  }
  return require(id);
}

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
    require: mockRequire,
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
assert.ok(first.hash.startsWith('pbkdf2-sha256:50000:'), 'Hash formatı 50.000 iterasyonlu olmalı');
assert.equal(first.salt.length, 32, '16 byte hex salt 32 karakter olmalı');
assert.equal(cryptoMod.verifyPassword('GucluSifre123!', first.salt, first.hash), true, 'Doğru şifre onaylanmalı');
assert.equal(cryptoMod.verifyPassword('YanlisSifre', first.salt, first.hash), false, 'Yanlış şifre reddedilmeli');
assert.equal(cryptoMod.verifyPassword('GucluSifre123!', first.salt, 'pbkdf2-sha256:50000:nothex'), false, 'Bozuk hash reddedilmeli');

// Eski 5.000 iterasyonlu hash geriye dönük uyumlu olarak doğrulanabilmeli
const legacyHashHex = cryptoMod.sha256Hex('dummy');
assert.equal(legacyHashHex.length, 64, 'sha256Hex 64 hex karakter döndürmeli');
const legacyKnownHash = (() => {
  const mod = { exports: {} };
  const src = fs.readFileSync(path.join(root, 'src/auth/crypto.ts'), 'utf8').replace('DEFAULT_ITERATIONS = 50000', 'DEFAULT_ITERATIONS = 5000');
  const tr = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  vm.runInContext(tr.outputText, vm.createContext({
    module: mod,
    exports: mod.exports,
    require: mockRequire,
    Uint8Array,
    Uint32Array,
    DataView,
    TextEncoder,
    Number,
    Error,
    crypto: globalThis.crypto,
  }));
  return mod.exports.hashPassword('EskiSifre123!');
})();
assert.ok(legacyKnownHash.hash.startsWith('pbkdf2-sha256:5000:'), 'Eski hash formatı 5000 iterasyon olmalı');
assert.equal(cryptoMod.verifyPassword('EskiSifre123!', legacyKnownHash.salt, legacyKnownHash.hash), true, 'Eski 5000 iterasyonlu hash doğrulanabilmeli');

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
assert.ok(!rawJson.includes('passwordHash'), 'Parola hash alanı asla yedek JSON içine girmemeli');
assert.ok(!rawJson.includes('passwordSalt'), 'Parola salt alanı asla yedek JSON içine girmemeli');
assert.equal(payload.schemaVersion, 2, 'Yeni yedekler schemaVersion 2 olmalı');

const parsed = backupMod.parseBackupJson(rawJson);
assert.equal(parsed.format, 'forma-backup');
assert.equal(parsed.schemaVersion, 2);
assert.equal(parsed.account?.email, 'ahmet@ornek.com', 'E-posta normalize edilmeli');
assert.equal('passwordHash' in (parsed.account ?? {}), false, 'Ayrıştırılmış hesapta passwordHash olmamalı');
assert.equal('passwordSalt' in (parsed.account ?? {}), false, 'Ayrıştırılmış hesapta passwordSalt olmamalı');
assert.equal(parsed.workspace.programs.length, 1);
assert.equal(parsed.workspace.sessions.length, 1);
assert.equal(parsed.workspace.settings.some((s) => s.key === 'ai.gemini.api_key'), false);
assert.equal(parsed.workspace.settings.some((s) => s.key === 'resume.last_route'), true);

// Eski v1 yedeği (parola hash'i içerse bile) kabul edilmeli ve hash alanları atılmalı
const legacyBackup = JSON.parse(rawJson);
legacyBackup.schemaVersion = 1;
legacyBackup.account.passwordHash = first.hash;
legacyBackup.account.passwordSalt = first.salt;
const parsedLegacy = backupMod.parseBackupJson(JSON.stringify(legacyBackup));
assert.equal(parsedLegacy.schemaVersion, 1);
assert.equal('passwordHash' in (parsedLegacy.account ?? {}), false, 'Eski v1 yedeğindeki passwordHash atılmalı');
assert.equal('passwordSalt' in (parsedLegacy.account ?? {}), false, 'Eski v1 yedeğindeki passwordSalt atılmalı');

// 3) Bozuk / güvensiz yedek reddi testleri
assert.throws(() => backupMod.parseBackupJson(''), /boş/);
assert.throws(() => backupMod.parseBackupJson('{bozuk'), /JSON/);
assert.throws(() => backupMod.parseBackupJson('{"format":"baska","schemaVersion":2}'), /geçerli/);
assert.throws(() => backupMod.parseBackupJson('a'.repeat(5 * 1024 * 1024 + 10)), /5 MB/);
assert.throws(() => {
  const broken = JSON.parse(rawJson);
  delete broken.workspace.programs;
  backupMod.parseBackupJson(JSON.stringify(broken));
}, /programs/);
assert.throws(() => {
  const broken = JSON.parse(rawJson);
  broken.workspace.sets[0].weight = -10;
  backupMod.parseBackupJson(JSON.stringify(broken));
}, /ağırlık/);
assert.throws(() => {
  const broken = JSON.parse(rawJson);
  broken.workspace.favorites = Array.from({ length: 2001 }, (_, i) => `ex-${i}`);
  backupMod.parseBackupJson(JSON.stringify(broken));
}, /sınırı/);

console.log('test-auth-backup: OK (PBKDF2 50k + eski 5k uyumluluğu, hash temizliği, v1/v2 yedek, boyut/değer sınırları geçti)');
