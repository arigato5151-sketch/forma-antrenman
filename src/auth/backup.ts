import type { SQLiteDatabase } from 'expo-sqlite';

export const SAFE_BACKUP_SETTING_KEYS = [
  'ai.gemini.model',
  'resume.last_route',
  'resume.last_updated_at',
] as const;

const SAFE_BACKUP_SETTING_SET = new Set<string>(SAFE_BACKUP_SETTING_KEYS);

export type ApplySnapshotMode = 'replace' | 'merge';

export type WorkspaceSnapshot = {
  version: 1;
  favorites: string[];
  notes: { exerciseId: string; body: string; revision: number }[];
  programs: { id: string; name: string; createdAt: string }[];
  days: { id: string; programId: string; name: string; position: number }[];
  programExercises: {
    id: string;
    dayId: string;
    exerciseId: string;
    sets: number;
    reps: number;
    restSeconds: number;
    position: number;
    durationSeconds: number | null;
  }[];
  sessions: {
    id: string;
    dayId: string;
    startedAt: string;
    completedAt: string | null;
  }[];
  slots: {
    sessionId: string;
    programExerciseId: string;
    setNumber: number;
    kind: 'normal' | 'warmup' | 'drop';
    extra: number;
    revision: number;
    timerStarted: number | null;
    measuredSeconds: number | null;
  }[];
  sets: {
    id: string;
    sessionId: string;
    programExerciseId: string;
    setNumber: number;
    weight: number;
    reps: number;
    durationSeconds: number | null;
    completedAt: string;
  }[];
  settings: { key: string; value: string }[];
};

const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
const MAX_ARRAY_LIMITS = {
  favorites: 2000,
  notes: 2000,
  programs: 500,
  days: 2500,
  programExercises: 15000,
  sessions: 10000,
  slots: 100000,
  sets: 100000,
  settings: 50,
} as const;
const MAX_NAME_LENGTH = 200;
const MAX_NOTE_LENGTH = 5000;

export type BackupAccountData = {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
};

export type FormaBackup = {
  format: 'forma-backup';
  schemaVersion: 1 | 2;
  exportedAt: string;
  account: BackupAccountData | null;
  workspace: WorkspaceSnapshot;
};

export function createEmptySnapshot(): WorkspaceSnapshot {
  return {
    version: 1,
    favorites: [],
    notes: [],
    programs: [],
    days: [],
    programExercises: [],
    sessions: [],
    slots: [],
    sets: [],
    settings: [],
  };
}

export async function captureWorkspaceSnapshot(db: SQLiteDatabase): Promise<WorkspaceSnapshot> {
  const placeholders = SAFE_BACKUP_SETTING_KEYS.map(() => '?').join(', ');
  const [favorites, notes, programs, days, programExercises, sessions, slots, sets, settings] =
    await Promise.all([
      db.getAllAsync<{ id: string }>('SELECT id FROM exercises WHERE is_favorite = 1'),
      db.getAllAsync<{ exerciseId: string; body: string; revision: number }>(
        'SELECT exercise_id AS exerciseId, body, revision FROM exercise_notes',
      ),
      db.getAllAsync<{ id: string; name: string; createdAt: string }>(
        'SELECT id, name, created_at AS createdAt FROM training_programs',
      ),
      db.getAllAsync<{ id: string; programId: string; name: string; position: number }>(
        'SELECT id, program_id AS programId, name, position FROM training_days',
      ),
      db.getAllAsync<{
        id: string;
        dayId: string;
        exerciseId: string;
        sets: number;
        reps: number;
        restSeconds: number;
        position: number;
        durationSeconds: number | null;
      }>(
        'SELECT id, day_id AS dayId, exercise_id AS exerciseId, sets, reps, rest_seconds AS restSeconds, position, duration_seconds AS durationSeconds FROM program_exercises',
      ),
      db.getAllAsync<{ id: string; dayId: string; startedAt: string; completedAt: string | null }>(
        'SELECT id, day_id AS dayId, started_at AS startedAt, completed_at AS completedAt FROM workout_sessions',
      ),
      db.getAllAsync<{
        sessionId: string;
        programExerciseId: string;
        setNumber: number;
        kind: 'normal' | 'warmup' | 'drop';
        extra: number;
        revision: number;
        timerStarted: number | null;
        measuredSeconds: number | null;
      }>(
        'SELECT session_id AS sessionId, program_exercise_id AS programExerciseId, set_number AS setNumber, kind, extra, revision, timer_started AS timerStarted, measured_seconds AS measuredSeconds FROM workout_slots',
      ),
      db.getAllAsync<{
        id: string;
        sessionId: string;
        programExerciseId: string;
        setNumber: number;
        weight: number;
        reps: number;
        durationSeconds: number | null;
        completedAt: string;
      }>(
        'SELECT id, session_id AS sessionId, program_exercise_id AS programExerciseId, set_number AS setNumber, weight, reps, duration_seconds AS durationSeconds, completed_at AS completedAt FROM workout_sets',
      ),
      db.getAllAsync<{ key: string; value: string }>(
        `SELECT key, value FROM app_settings WHERE key IN (${placeholders})`,
        ...SAFE_BACKUP_SETTING_KEYS,
      ),
    ]);

  return {
    version: 1,
    favorites: favorites.map((item) => item.id),
    notes,
    programs,
    days,
    programExercises,
    sessions,
    slots,
    sets,
    settings: settings.filter((item) => SAFE_BACKUP_SETTING_SET.has(item.key)),
  };
}

// Çağıran taraf transaction yönetiminden sorumludur (native exclusive / web queued transaction).
export async function applyWorkspaceSnapshotToTx(
  tx: SQLiteDatabase,
  snapshot: WorkspaceSnapshot,
  mode: ApplySnapshotMode = 'replace',
): Promise<void> {
  if (mode === 'replace') {
    const placeholders = SAFE_BACKUP_SETTING_KEYS.map(() => '?').join(', ');
    await tx.runAsync('DELETE FROM workout_sets');
    await tx.runAsync('DELETE FROM workout_slots');
    await tx.runAsync('DELETE FROM workout_sessions');
    await tx.runAsync('DELETE FROM program_exercises');
    await tx.runAsync('DELETE FROM training_days');
    await tx.runAsync('DELETE FROM training_programs');
    await tx.runAsync('DELETE FROM exercise_notes');
    await tx.runAsync('UPDATE exercises SET is_favorite = 0 WHERE is_favorite <> 0');
    await tx.runAsync(
      `DELETE FROM app_settings WHERE key IN (${placeholders})`,
      ...SAFE_BACKUP_SETTING_KEYS,
    );
  }

  const exerciseRows = await tx.getAllAsync<{ id: string }>('SELECT id FROM exercises');
  const validExerciseIds = new Set(exerciseRows.map((row) => row.id));

  const validProgramIds = new Set<string>();
  const validDayIds = new Set<string>();
  const validPlanIds = new Set<string>();
  const validSessionIds = new Set<string>();

  if (mode === 'merge') {
    const [existingPrograms, existingDays, existingPlans, existingSessions] = await Promise.all([
      tx.getAllAsync<{ id: string }>('SELECT id FROM training_programs'),
      tx.getAllAsync<{ id: string }>('SELECT id FROM training_days'),
      tx.getAllAsync<{ id: string }>('SELECT id FROM program_exercises'),
      tx.getAllAsync<{ id: string }>('SELECT id FROM workout_sessions'),
    ]);
    existingPrograms.forEach((row) => validProgramIds.add(row.id));
    existingDays.forEach((row) => validDayIds.add(row.id));
    existingPlans.forEach((row) => validPlanIds.add(row.id));
    existingSessions.forEach((row) => validSessionIds.add(row.id));
  }

  for (const program of snapshot.programs) {
    await tx.runAsync(
      'INSERT OR IGNORE INTO training_programs (id, name, created_at) VALUES (?, ?, ?)',
      program.id,
      program.name,
      program.createdAt,
    );
    validProgramIds.add(program.id);
  }

  for (const day of snapshot.days) {
    if (!validProgramIds.has(day.programId)) continue;
    await tx.runAsync(
      'INSERT OR IGNORE INTO training_days (id, program_id, name, position) VALUES (?, ?, ?, ?)',
      day.id,
      day.programId,
      day.name,
      day.position,
    );
    validDayIds.add(day.id);
  }

  for (const item of snapshot.programExercises) {
    if (!validDayIds.has(item.dayId) || !validExerciseIds.has(item.exerciseId)) continue;
    await tx.runAsync(
      'INSERT OR IGNORE INTO program_exercises (id, day_id, exercise_id, sets, reps, rest_seconds, position, duration_seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      item.id,
      item.dayId,
      item.exerciseId,
      item.sets,
      item.reps,
      item.restSeconds,
      item.position,
      item.durationSeconds && item.durationSeconds > 0 ? item.durationSeconds : null,
    );
    validPlanIds.add(item.id);
  }

  for (const session of snapshot.sessions) {
    if (!validDayIds.has(session.dayId)) continue;
    await tx.runAsync(
      'INSERT OR IGNORE INTO workout_sessions (id, day_id, started_at, completed_at) VALUES (?, ?, ?, ?)',
      session.id,
      session.dayId,
      session.startedAt,
      session.completedAt,
    );
    validSessionIds.add(session.id);
  }

  for (const slot of snapshot.slots) {
    if (!validSessionIds.has(slot.sessionId) || !validPlanIds.has(slot.programExerciseId)) continue;
    if (slot.setNumber <= 0) continue;
    await tx.runAsync(
      'INSERT OR IGNORE INTO workout_slots (session_id, program_exercise_id, set_number, kind, extra, revision, timer_started, measured_seconds) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      slot.sessionId,
      slot.programExerciseId,
      slot.setNumber,
      slot.kind,
      slot.extra ? 1 : 0,
      slot.revision,
      slot.timerStarted,
      slot.measuredSeconds,
    );
  }

  for (const setRow of snapshot.sets) {
    if (!validSessionIds.has(setRow.sessionId) || !validPlanIds.has(setRow.programExerciseId)) continue;
    await tx.runAsync(
      'INSERT OR IGNORE INTO workout_sets (id, session_id, program_exercise_id, set_number, weight, reps, duration_seconds, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      setRow.id,
      setRow.sessionId,
      setRow.programExerciseId,
      setRow.setNumber,
      setRow.weight,
      setRow.reps,
      setRow.durationSeconds && setRow.durationSeconds > 0 ? setRow.durationSeconds : null,
      setRow.completedAt,
    );
  }

  for (const note of snapshot.notes) {
    if (!validExerciseIds.has(note.exerciseId)) continue;
    await tx.runAsync(
      mode === 'replace'
        ? 'INSERT OR REPLACE INTO exercise_notes (exercise_id, body, revision) VALUES (?, ?, ?)'
        : 'INSERT OR IGNORE INTO exercise_notes (exercise_id, body, revision) VALUES (?, ?, ?)',
      note.exerciseId,
      note.body,
      note.revision,
    );
  }

  for (const exerciseId of snapshot.favorites) {
    if (!validExerciseIds.has(exerciseId)) continue;
    await tx.runAsync('UPDATE exercises SET is_favorite = 1 WHERE id = ?', exerciseId);
  }

  for (const setting of snapshot.settings) {
    if (!SAFE_BACKUP_SETTING_SET.has(setting.key)) continue;
    await tx.runAsync(
      mode === 'replace'
        ? 'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
        : 'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING',
      setting.key,
      setting.value,
    );
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNullableNumber(value: unknown): value is number | null {
  return value === null || isFiniteNumber(value);
}

export function validateWorkspaceSnapshot(raw: unknown): WorkspaceSnapshot {
  if (!isObject(raw) || raw.version !== 1) {
    throw new Error('Yedek verisinin sürümü desteklenmiyor veya biçimi geçersiz.');
  }

  const arrays = [
    'favorites',
    'notes',
    'programs',
    'days',
    'programExercises',
    'sessions',
    'slots',
    'sets',
    'settings',
  ] as const;
  for (const key of arrays) {
    if (!Array.isArray(raw[key])) {
      throw new Error(`Yedek dosyasında eksik veya bozuk alan bulundu: ${key}.`);
    }
    if ((raw[key] as unknown[]).length > MAX_ARRAY_LIMITS[key]) {
      throw new Error(`Yedek dosyasındaki ${key} kaydı izin verilen sınırı aşıyor.`);
    }
  }

  const favorites = (raw.favorites as unknown[]).filter(isNonEmptyString);

  const notes = (raw.notes as unknown[]).map((item) => {
    if (!isObject(item) || !isNonEmptyString(item.exerciseId) || typeof item.body !== 'string' || !isFiniteNumber(item.revision)) {
      throw new Error('Yedek dosyasında geçersiz egzersiz notu bulundu.');
    }
    if (item.body.length > MAX_NOTE_LENGTH) {
      throw new Error('Yedek dosyasındaki egzersiz notu çok uzun.');
    }
    return { exerciseId: item.exerciseId, body: item.body, revision: Math.max(0, Math.floor(item.revision)) };
  });

  const programs = (raw.programs as unknown[]).map((item) => {
    if (!isObject(item) || !isNonEmptyString(item.id) || !isNonEmptyString(item.name) || !isNonEmptyString(item.createdAt)) {
      throw new Error('Yedek dosyasında geçersiz program kaydı bulundu.');
    }
    if (item.name.length > MAX_NAME_LENGTH) {
      throw new Error('Yedek dosyasındaki program adı çok uzun.');
    }
    return { id: item.id, name: item.name, createdAt: item.createdAt };
  });

  const days = (raw.days as unknown[]).map((item) => {
    if (!isObject(item) || !isNonEmptyString(item.id) || !isNonEmptyString(item.programId) || typeof item.name !== 'string' || !isFiniteNumber(item.position)) {
      throw new Error('Yedek dosyasında geçersiz antrenman günü bulundu.');
    }
    if (item.name.length > MAX_NAME_LENGTH) {
      throw new Error('Yedek dosyasındaki gün adı çok uzun.');
    }
    return { id: item.id, programId: item.programId, name: item.name, position: Math.floor(item.position) };
  });

  const programExercises = (raw.programExercises as unknown[]).map((item) => {
    if (
      !isObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.dayId) ||
      !isNonEmptyString(item.exerciseId) ||
      !isFiniteNumber(item.sets) ||
      !isFiniteNumber(item.reps) ||
      !isFiniteNumber(item.restSeconds) ||
      !isFiniteNumber(item.position)
    ) {
      throw new Error('Yedek dosyasında geçersiz program hareketi bulundu.');
    }
    const durationRaw = item.durationSeconds ?? null;
    if (!isNullableNumber(durationRaw)) {
      throw new Error('Yedek dosyasında geçersiz süre bilgisi bulundu.');
    }
    const setsCount = Math.floor(item.sets);
    const repsCount = Math.floor(item.reps);
    const restCount = Math.floor(item.restSeconds);
    if (setsCount < 1 || setsCount > 50) {
      throw new Error('Yedek dosyasındaki set sayısı geçerli aralıkta değil (1–50).');
    }
    if (repsCount < 0 || repsCount > 1000) {
      throw new Error('Yedek dosyasındaki tekrar sayısı geçerli aralıkta değil (0–1000).');
    }
    if (restCount < 0 || restCount > 3600) {
      throw new Error('Yedek dosyasındaki dinlenme süresi geçerli aralıkta değil (0–3600 sn).');
    }
    let durationSeconds: number | null = null;
    if (durationRaw !== null && durationRaw > 0) {
      const dur = Math.floor(durationRaw);
      if (dur > 86400) {
        throw new Error('Yedek dosyasındaki süre bilgisi geçerli aralıkta değil.');
      }
      durationSeconds = dur;
    }
    return {
      id: item.id,
      dayId: item.dayId,
      exerciseId: item.exerciseId,
      sets: setsCount,
      reps: repsCount,
      restSeconds: restCount,
      position: Math.floor(item.position),
      durationSeconds,
    };
  });

  const sessions = (raw.sessions as unknown[]).map((item) => {
    if (
      !isObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.dayId) ||
      !isNonEmptyString(item.startedAt)
    ) {
      throw new Error('Yedek dosyasında geçersiz antrenman oturumu bulundu.');
    }
    const completedAtRaw = item.completedAt ?? null;
    if (!isNullableString(completedAtRaw)) {
      throw new Error('Yedek dosyasında geçersiz tamamlanma tarihi bulundu.');
    }
    return {
      id: item.id,
      dayId: item.dayId,
      startedAt: item.startedAt,
      completedAt: completedAtRaw,
    };
  });

  const slots = (raw.slots as unknown[]).map((item): WorkspaceSnapshot['slots'][number] => {
    if (
      !isObject(item) ||
      !isNonEmptyString(item.sessionId) ||
      !isNonEmptyString(item.programExerciseId) ||
      !isFiniteNumber(item.setNumber) ||
      (item.kind !== 'normal' && item.kind !== 'warmup' && item.kind !== 'drop') ||
      !isFiniteNumber(item.extra) ||
      !isFiniteNumber(item.revision)
    ) {
      throw new Error('Yedek dosyasında geçersiz set slotu bulundu.');
    }
    const timerStartedRaw = item.timerStarted ?? null;
    const measuredSecondsRaw = item.measuredSeconds ?? null;
    if (!isNullableNumber(timerStartedRaw) || !isNullableNumber(measuredSecondsRaw)) {
      throw new Error('Yedek dosyasında geçersiz sayaç bilgisi bulundu.');
    }
    const setNumber = Math.floor(item.setNumber);
    if (setNumber < 1) {
      throw new Error('Yedek dosyasındaki set numarası geçersiz.');
    }
    return {
      sessionId: item.sessionId,
      programExerciseId: item.programExerciseId,
      setNumber,
      kind: item.kind,
      extra: item.extra ? 1 : 0,
      revision: Math.floor(item.revision),
      timerStarted: timerStartedRaw,
      measuredSeconds: measuredSecondsRaw,
    };
  });

  const sets = (raw.sets as unknown[]).map((item) => {
    if (
      !isObject(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.sessionId) ||
      !isNonEmptyString(item.programExerciseId) ||
      !isFiniteNumber(item.setNumber) ||
      !isFiniteNumber(item.weight) ||
      !isFiniteNumber(item.reps) ||
      !isNonEmptyString(item.completedAt)
    ) {
      throw new Error('Yedek dosyasında geçersiz set kaydı bulundu.');
    }
    const durationRaw = item.durationSeconds ?? null;
    if (!isNullableNumber(durationRaw)) {
      throw new Error('Yedek dosyasında geçersiz set süresi bulundu.');
    }
    const setNumber = Math.floor(item.setNumber);
    const repsCount = Math.floor(item.reps);
    if (setNumber < 1) {
      throw new Error('Yedek dosyasındaki set numarası geçersiz.');
    }
    if (item.weight < 0 || item.weight > 2000) {
      throw new Error('Yedek dosyasındaki ağırlık değeri geçerli aralıkta değil (0–2000 kg).');
    }
    if (repsCount < 0 || repsCount > 1000) {
      throw new Error('Yedek dosyasındaki tekrar sayısı geçerli aralıkta değil (0–1000).');
    }
    let durationSeconds: number | null = null;
    if (durationRaw !== null && durationRaw > 0) {
      const dur = Math.floor(durationRaw);
      if (dur > 86400) {
        throw new Error('Yedek dosyasındaki set süresi geçerli aralıkta değil.');
      }
      durationSeconds = dur;
    }
    return {
      id: item.id,
      sessionId: item.sessionId,
      programExerciseId: item.programExerciseId,
      setNumber,
      weight: item.weight,
      reps: repsCount,
      durationSeconds,
      completedAt: item.completedAt,
    };
  });

  const settings = (raw.settings as unknown[])
    .map((item) => {
      if (!isObject(item) || typeof item.key !== 'string' || typeof item.value !== 'string') {
        throw new Error('Yedek dosyasında geçersiz ayar kaydı bulundu.');
      }
      return { key: item.key, value: item.value };
    })
    .filter((item) => SAFE_BACKUP_SETTING_SET.has(item.key));

  return {
    version: 1,
    favorites,
    notes,
    programs,
    days,
    programExercises,
    sessions,
    slots,
    sets,
    settings,
  };
}

function validateBackupAccount(raw: unknown): BackupAccountData | null {
  if (raw === null || raw === undefined) return null;
  if (
    !isObject(raw) ||
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.fullName) ||
    !isNonEmptyString(raw.email) ||
    !isNonEmptyString(raw.createdAt) ||
    !isNonEmptyString(raw.updatedAt) ||
    !isNonEmptyString(raw.lastLoginAt)
  ) {
    throw new Error('Yedek dosyasındaki hesap bilgileri geçersiz.');
  }
  if (raw.fullName.length > MAX_NAME_LENGTH || raw.email.length > MAX_NAME_LENGTH) {
    throw new Error('Yedek dosyasındaki hesap bilgileri çok uzun.');
  }
  // Güvenlik: Eski v1 yedeklerde parola hash/salt alanları olsa bile tamamen yoksayılır.
  return {
    id: raw.id,
    fullName: raw.fullName,
    email: raw.email.trim().toLowerCase(),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    lastLoginAt: raw.lastLoginAt,
  };
}

export function buildBackupPayload(
  workspace: WorkspaceSnapshot,
  account: BackupAccountData | null,
): FormaBackup {
  return {
    format: 'forma-backup',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    account: account
      ? {
          id: account.id,
          fullName: account.fullName,
          email: account.email,
          createdAt: account.createdAt,
          updatedAt: account.updatedAt,
          lastLoginAt: account.lastLoginAt,
        }
      : null,
    workspace: {
      ...workspace,
      settings: workspace.settings.filter((item) => SAFE_BACKUP_SETTING_SET.has(item.key)),
    },
  };
}

export async function buildBackupJson(
  db: SQLiteDatabase,
  account: BackupAccountData | null,
): Promise<string> {
  const workspace = await captureWorkspaceSnapshot(db);
  return JSON.stringify(buildBackupPayload(workspace, account), null, 2);
}

export function parseBackupJson(rawText: string): FormaBackup {
  if (rawText.length > MAX_BACKUP_BYTES) {
    throw new Error('Yedek dosyası çok büyük (en fazla 5 MB desteklenir).');
  }
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Yedek dosyası veya metni boş.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Seçilen içerik geçerli bir JSON dosyası değil.');
  }
  if (
    !isObject(parsed) ||
    parsed.format !== 'forma-backup' ||
    (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2)
  ) {
    throw new Error('Bu dosya geçerli bir FORMA yedek dosyası değil.');
  }
  if (!isNonEmptyString(parsed.exportedAt)) {
    throw new Error('Yedek dosyasında tarih bilgisi eksik.');
  }
  return {
    format: 'forma-backup',
    schemaVersion: parsed.schemaVersion,
    exportedAt: parsed.exportedAt,
    account: validateBackupAccount(parsed.account),
    workspace: validateWorkspaceSnapshot(parsed.workspace),
  };
}
