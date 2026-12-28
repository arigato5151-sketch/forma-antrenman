import type { SQLiteDatabase } from 'expo-sqlite';

import catalog from '../../assets/catalog/exercises.json';
import { exerciseName, localizeExercise } from '@/data/localization';
import type { Exercise, ExerciseRow, ExerciseSeed } from '@/data/types';

import { matchesEquipment } from '../data/labels';
import { prescription } from '../data/requirements';

const databaseVersion = 6;
const exerciseSeeds = catalog as ExerciseSeed[];
const seedById = new Map(exerciseSeeds.map(seed => [seed.id, seed]));

export async function initializeDatabase(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');

  await db.withTransactionAsync(async () => {
    const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    let currentVersion = versionRow?.user_version ?? 0;
    if (currentVersion >= databaseVersion) return;

    if (currentVersion === 0) {
      await db.execAsync(`
      CREATE TABLE IF NOT EXISTS exercises (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        instructions TEXT NOT NULL,
        tips TEXT NOT NULL,
        category TEXT NOT NULL,
        body_part TEXT NOT NULL,
        difficulty TEXT NOT NULL,
        equipment TEXT NOT NULL,
        primary_muscles TEXT NOT NULL,
        secondary_muscles TEXT NOT NULL,
        is_unilateral INTEGER NOT NULL,
        image_start TEXT NOT NULL,
        image_peak TEXT NOT NULL,
        source TEXT NOT NULL,
        license TEXT NOT NULL,
        is_favorite INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS exercises_name_idx ON exercises(name COLLATE NOCASE);
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `);

      const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
      const rows = exerciseSeeds.map((exercise) => `(${[
        exercise.id,
        exercise.name,
        exercise.description,
        JSON.stringify(exercise.instructions),
        JSON.stringify(exercise.tips),
        exercise.category,
        exercise.bodyPart,
        exercise.difficulty,
        JSON.stringify(exercise.equipment),
        JSON.stringify(exercise.primaryMuscles),
        JSON.stringify(exercise.secondaryMuscles),
        exercise.isUnilateral ? 1 : 0,
        exercise.imageStart,
        exercise.imagePeak,
        JSON.stringify(exercise.source),
        JSON.stringify(exercise.license),
      ].map((value) => typeof value === 'number' ? String(value) : quote(value)).join(', ')})`);
      await db.execAsync(`
      INSERT OR IGNORE INTO exercises (
        id, name, description, instructions, tips, category, body_part, difficulty,
        equipment, primary_muscles, secondary_muscles, is_unilateral, image_start,
        image_peak, source, license
      ) VALUES ${rows.join(',\n')};
    `);

      currentVersion = 1;
    }

    if (currentVersion < 2) {
      await db.execAsync(`
      CREATE TABLE IF NOT EXISTS training_programs (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS training_days (
        id TEXT PRIMARY KEY NOT NULL,
        program_id TEXT NOT NULL REFERENCES training_programs(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        position INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS program_exercises (
        id TEXT PRIMARY KEY NOT NULL,
        day_id TEXT NOT NULL REFERENCES training_days(id) ON DELETE CASCADE,
        exercise_id TEXT NOT NULL REFERENCES exercises(id),
        sets INTEGER NOT NULL DEFAULT 3,
        reps INTEGER NOT NULL DEFAULT 10,
        rest_seconds INTEGER NOT NULL DEFAULT 90,
        position INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS workout_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        day_id TEXT NOT NULL REFERENCES training_days(id),
        started_at TEXT NOT NULL,
        completed_at TEXT
      );
      CREATE TABLE IF NOT EXISTS workout_sets (
        id TEXT PRIMARY KEY NOT NULL,
        session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
        program_exercise_id TEXT NOT NULL REFERENCES program_exercises(id),
        set_number INTEGER NOT NULL,
        weight REAL NOT NULL DEFAULT 0,
        reps INTEGER NOT NULL,
        completed_at TEXT NOT NULL,
        UNIQUE(session_id, program_exercise_id, set_number)
      );
    `);

      currentVersion = 2;
    }

    if (currentVersion < 3) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS exercise_notes (
          exercise_id TEXT PRIMARY KEY NOT NULL REFERENCES exercises(id),
          body TEXT NOT NULL,
          revision INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS workout_sessions_start ON workout_sessions(started_at);
        CREATE INDEX IF NOT EXISTS sets_by_plan ON workout_sets(program_exercise_id, session_id);
      `);
    }

    if (currentVersion < 4) {
      // Never rewrite old logs. Unannotated v2/v3 records are normal planned sets.
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS workout_slots (
          session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
          program_exercise_id TEXT NOT NULL REFERENCES program_exercises(id) ON DELETE CASCADE,
          set_number INTEGER NOT NULL CHECK(set_number > 0),
          kind TEXT NOT NULL DEFAULT 'normal' CHECK(kind IN ('normal','warmup','drop')),
          extra INTEGER NOT NULL DEFAULT 0 CHECK(extra IN (0,1)),
          revision INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY(session_id, program_exercise_id, set_number)
        );
        CREATE VIEW IF NOT EXISTS logged_sets AS
          SELECT s.*, COALESCE(p.kind, 'normal') AS kind, COALESCE(p.extra, 0) AS extra
          FROM workout_sets s LEFT JOIN workout_slots p
          USING(session_id, program_exercise_id, set_number);
        CREATE VIEW IF NOT EXISTS pending_sets AS
          SELECT p.* FROM workout_slots p
          JOIN workout_sessions ws ON ws.id = p.session_id
          LEFT JOIN workout_sets s USING(session_id, program_exercise_id, set_number)
          WHERE ws.completed_at IS NULL AND s.id IS NULL;
      `);
    }

    // NULL means repetitions, even for legacy rows whose new template is timed.
    if (currentVersion < 5) {
      await db.execAsync(`
        ALTER TABLE program_exercises ADD COLUMN duration_seconds INTEGER CHECK(duration_seconds > 0);
        ALTER TABLE workout_sets ADD COLUMN duration_seconds INTEGER CHECK(duration_seconds > 0);
        ALTER TABLE workout_slots ADD COLUMN timer_started INTEGER;
        ALTER TABLE workout_slots ADD COLUMN measured_seconds INTEGER;
      `);
    }

    if (currentVersion < 6) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS local_accounts (
          id TEXT PRIMARY KEY NOT NULL,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE COLLATE NOCASE,
          password_hash TEXT NOT NULL,
          password_salt TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          last_login_at TEXT NOT NULL,
          snapshot_json TEXT
        );
        CREATE INDEX IF NOT EXISTS local_accounts_email_idx ON local_accounts(email COLLATE NOCASE);
      `);
    }
    await db.execAsync(`PRAGMA user_version = ${databaseVersion};`);
  });
}

function hydrateExercise(row: ExerciseRow): Exercise {
  // A previous install may still contain an earlier catalog snapshot.
  // User state stays in SQLite. Unknown legacy IDs keep their stored metadata.
  const seed = seedById.get(row.id);
  if (seed) return { ...seed, isFavorite: Boolean(row.is_favorite) };
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category,
    bodyPart: row.body_part,
    difficulty: row.difficulty,
    imageStart: row.image_start,
    imagePeak: row.image_peak,
    instructions: JSON.parse(row.instructions) as string[],
    tips: JSON.parse(row.tips) as string[],
    equipment: JSON.parse(row.equipment) as string[],
    primaryMuscles: JSON.parse(row.primary_muscles) as string[],
    secondaryMuscles: JSON.parse(row.secondary_muscles) as string[],
    source: JSON.parse(row.source) as Exercise['source'],
    license: JSON.parse(row.license) as Exercise['license'],
    isUnilateral: Boolean(row.is_unilateral),
    isFavorite: Boolean(row.is_favorite),
  };
}

export type ExerciseFilters = {
  search?: string;
  muscle?: string | null;
  equipment?: string | null;
  favoritesOnly?: boolean;
};

export async function getExercises(db: SQLiteDatabase, filters: ExerciseFilters = {}) {
  const search = filters.search?.trim();
  const flags = await db.getAllAsync<Pick<ExerciseRow, 'id' | 'is_favorite'>>(
    'SELECT id, is_favorite FROM exercises' + (filters.favoritesOnly ? ' WHERE is_favorite = 1' : ''));
  const rows: Exercise[] = [];
  for (const row of flags) {
    const seed = seedById.get(row.id);
    if (seed) rows.push({ ...seed, isFavorite: Boolean(row.is_favorite) });
    else {
      const legacy = await getExerciseById(db, row.id);
      if (legacy) rows.push(legacy);
    }
  }
  const english = search?.toLowerCase();
  const turkish = search?.toLocaleLowerCase('tr-TR');
  return rows.filter(e => {
    if (filters.equipment && !matchesEquipment(e, filters.equipment)) return false;
    if (filters.muscle) {
      const muscles = [...e.primaryMuscles, ...e.secondaryMuscles];
      const match = filters.muscle === 'calves'
        ? muscles.some(m => ['calves','gastrocnemius','soleus'].includes(m))
        : muscles.includes(filters.muscle);
      if (!match) return false;
    }
    return !english || !turkish || e.name.toLowerCase().includes(english) ||
      e.description.toLowerCase().includes(english) ||
      exerciseName(e).toLocaleLowerCase('tr-TR').includes(turkish);
  }).sort((a,b) => exerciseName(a).localeCompare(exerciseName(b), 'tr'));
}

export async function getExerciseById(db: SQLiteDatabase, id: string) {
  const row = await db.getFirstAsync<ExerciseRow>('SELECT * FROM exercises WHERE id = ?', id);
  return row ? hydrateExercise(row) : null;
}

export async function setExerciseFavorite(db: SQLiteDatabase, id: string, isFavorite: boolean) {
  await db.runAsync('UPDATE exercises SET is_favorite = ? WHERE id = ?', isFavorite ? 1 : 0, id);
}

export async function getExerciseCount(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM exercises');
  return row?.count ?? 0;
}

export async function getAppSetting(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setAppSetting(db: SQLiteDatabase, key: string, value: string) {
  await db.runAsync(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

export async function deleteAppSetting(db: SQLiteDatabase, key: string) {
  await db.runAsync('DELETE FROM app_settings WHERE key = ?', key);
}

const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export type TrainingProgram = { id: string; name: string; dayCount: number; exerciseCount: number };
export type TrainingDay = { id: string; programId: string; name: string; position: number };
export type PlannedExercise = Exercise & {
  planId: string;
  sets: number;
  reps: number;
  durationSeconds: number | null;
  restSeconds: number;
  position: number;
};

export async function getPrograms(db: SQLiteDatabase): Promise<TrainingProgram[]> {
  return db.getAllAsync<TrainingProgram>(`
    SELECT p.id, p.name, COUNT(DISTINCT d.id) AS dayCount,
      COUNT(pe.id) AS exerciseCount
    FROM training_programs p
    LEFT JOIN training_days d ON d.program_id = p.id
    LEFT JOIN program_exercises pe ON pe.day_id = d.id
    GROUP BY p.id ORDER BY p.created_at DESC
  `);
}

export async function createProgram(db: SQLiteDatabase, name: string) {
  const id = makeId();
  await db.runAsync('INSERT INTO training_programs (id, name, created_at) VALUES (?, ?, ?)', id, name.trim(), new Date().toISOString());
  return id;
}

export async function deleteProgram(db: SQLiteDatabase, id: string) {
  await db.runAsync('DELETE FROM training_programs WHERE id = ?', id);
}

export async function getProgram(db: SQLiteDatabase, id: string) {
  return db.getFirstAsync<{ id: string; name: string }>('SELECT id, name FROM training_programs WHERE id = ?', id);
}

export async function getProgramDays(db: SQLiteDatabase, programId: string) {
  return db.getAllAsync<TrainingDay>('SELECT id, program_id AS programId, name, position FROM training_days WHERE program_id = ? ORDER BY position', programId);
}

export async function getTrainingDay(db: SQLiteDatabase, dayId: string) {
  return db.getFirstAsync<TrainingDay>('SELECT id, program_id AS programId, name, position FROM training_days WHERE id = ?', dayId);
}

export async function createTrainingDay(db: SQLiteDatabase, programId: string, name: string) {
  const current = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM training_days WHERE program_id = ?', programId);
  const id = makeId();
  await db.runAsync('INSERT INTO training_days (id, program_id, name, position) VALUES (?, ?, ?, ?)', id, programId, name.trim(), current?.count ?? 0);
  return id;
}

export async function getPlannedExercises(db: SQLiteDatabase, dayId: string): Promise<PlannedExercise[]> {
  const rows = await db.getAllAsync<ExerciseRow & { plan_id: string; sets: number; reps: number; duration_seconds: number | null; rest_seconds: number; position: number }>(`
    SELECT e.*, pe.id AS plan_id, pe.sets, pe.reps, pe.duration_seconds, pe.rest_seconds, pe.position
    FROM program_exercises pe JOIN exercises e ON e.id = pe.exercise_id
    WHERE pe.day_id = ? ORDER BY pe.position
  `, dayId);
  return rows.map((row) => ({ ...localizeExercise(hydrateExercise(row)), planId: row.plan_id, sets: row.sets, reps: row.reps, durationSeconds: row.duration_seconds, restSeconds: row.rest_seconds, position: row.position }));
}

export async function addPlannedExercise(db: SQLiteDatabase, dayId: string, exerciseId: string) {
  const current = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM program_exercises WHERE day_id = ?', dayId);
  const rule = prescription(exerciseId);
  await db.runAsync(`INSERT INTO program_exercises
    (id, day_id, exercise_id, position, sets, reps, duration_seconds, rest_seconds)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, makeId(), dayId, exerciseId, current?.count ?? 0,
    rule?.sets ?? 3, rule?.timed ? 0 : rule?.amount ?? 10, rule?.timed ? rule.amount : null, rule?.rest ?? 90);
}

export async function updatePlannedExercise(db: SQLiteDatabase, planId: string, field: 'sets' | 'reps' | 'duration_seconds' | 'rest_seconds', value: number) {
  await db.runAsync(`UPDATE program_exercises SET ${field} = ? WHERE id = ?`, value, planId);
}

export async function removePlannedExercise(db: SQLiteDatabase, planId: string) {
  await db.runAsync('DELETE FROM program_exercises WHERE id = ?', planId);
}

export type GeneratedProgramInput = {
  name: string;
  days: {
    name: string;
    exercises: {
      exerciseId: string;
      sets: number;
      reps: number;
      durationSeconds: number | null;
      restSeconds: number;
    }[];
  }[];
};

export async function saveGeneratedProgram(db: SQLiteDatabase, input: GeneratedProgramInput): Promise<string> {
  const programName = input.name.trim();
  if (!programName || input.days.length === 0) {
    throw new Error('Geçerli bir program adı ve en az bir gün gerekli.');
  }

  const programId = makeId();
  await db.runAsync(
    'INSERT INTO training_programs (id, name, created_at) VALUES (?, ?, ?)',
    programId,
    programName,
    new Date().toISOString(),
  );

  try {
    for (const [dayIndex, day] of input.days.entries()) {
      const dayId = makeId();
      await db.runAsync(
        'INSERT INTO training_days (id, program_id, name, position) VALUES (?, ?, ?, ?)',
        dayId,
        programId,
        day.name.trim() || `${dayIndex + 1}. Gün`,
        dayIndex,
      );

      for (const [exerciseIndex, item] of day.exercises.entries()) {
        const timed = item.durationSeconds !== null;
        await db.runAsync(
          `INSERT INTO program_exercises
            (id, day_id, exercise_id, position, sets, reps, duration_seconds, rest_seconds)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          makeId(),
          dayId,
          item.exerciseId,
          exerciseIndex,
          item.sets,
          timed ? 0 : item.reps,
          timed ? item.durationSeconds : null,
          item.restSeconds,
        );
      }
    }
    return programId;
  } catch (error) {
    // Kısmi kayıt kalmaması için hata durumunda oluşturulan programı geri al.
    await db.runAsync('DELETE FROM training_programs WHERE id = ?', programId).catch(() => {});
    throw error;
  }
}

export async function startWorkout(db: SQLiteDatabase, dayId: string) {
  const id = makeId();
  await db.runAsync('INSERT INTO workout_sessions (id, day_id, started_at) VALUES (?, ?, ?)', id, dayId, new Date().toISOString());
  return id;
}

export const setLabels = { normal: 'Normal', warmup: 'Isınma', drop: 'Drop' } as const;
export type SetKind = keyof typeof setLabels;
type Slot = { planId: string; setNumber: number; kind: SetKind; extra: number; timerStarted: number | null; measured: number | null; revision: number };
export type PendingSet = Slot & { move: PlannedExercise };

// All writes compare the displayed slot and set count in the same SQL statement.
// This also protects web clients whose SQLite connection is owned by another tab.
const expectedSlot = `SELECT p.* FROM pending_sets p
  WHERE p.session_id = ? AND p.program_exercise_id = ? AND p.set_number = ? AND p.revision = ?
    AND (SELECT COUNT(*) FROM workout_slots m WHERE m.session_id = p.session_id
      AND m.program_exercise_id = p.program_exercise_id) = ?`;

function expectation(sessionId: string, item: PendingSet) {
  return [sessionId, item.planId, item.setNumber, item.revision, item.move.sets];
}

export async function changeSetKind(db: SQLiteDatabase, id: string, item: PendingSet, kind: SetKind) {
  const result = await db.runAsync(`UPDATE workout_slots SET kind = ?, revision = revision + 1
    WHERE session_id = ? AND program_exercise_id = ? AND set_number = ?
    AND EXISTS (${expectedSlot})`, kind, id, item.planId, item.setNumber, ...expectation(id, item));
  if (!result.changes) throw new Error('Set değişti.');
}

export async function appendSet(db: SQLiteDatabase, id: string, item: PendingSet) {
  const result = await db.runAsync(`INSERT INTO workout_slots
    (session_id, program_exercise_id, set_number, extra)
    SELECT session_id, program_exercise_id, ?, 1 FROM (${expectedSlot})`,
    item.move.sets + 1, ...expectation(id, item));
  if (!result.changes) throw new Error('Set sayısı değişti.');
}

export async function toggleTimer(db: SQLiteDatabase, id: string, item: PendingSet) {
  if (!item.move.durationSeconds) throw Error('Süreli set gerekli.');
  const now = Date.now();
  const elapsed = item.timerStarted ? Math.max(0, Math.floor((now - item.timerStarted) / 1000)) : null;
  const result = await db.runAsync(`UPDATE workout_slots
    SET timer_started = ?, measured_seconds = ?, revision = revision + 1
    WHERE session_id = ? AND program_exercise_id = ? AND set_number = ?
      AND EXISTS (${expectedSlot})`, item.timerStarted ? null : now, elapsed,
    id, item.planId, item.setNumber, ...expectation(id, item));
  if (!result.changes) throw Error('Sayaç değişti.');
  return elapsed;
}

export async function saveWorkoutSet(db: SQLiteDatabase, id: string, item: PendingSet, weight: number, reps: number) {
  if (item.timerStarted || !Number.isSafeInteger(reps) || reps < 1) throw Error('Geçersiz set.');
  const timed = item.move.durationSeconds !== null;
  const result = await db.runAsync(`INSERT INTO workout_sets
    (id, session_id, program_exercise_id, set_number, weight, reps, duration_seconds, completed_at)
    SELECT ?, session_id, program_exercise_id, set_number, ?, ?, ?, ?
    FROM (${expectedSlot})`, makeId(), weight, timed ? 0 : reps, timed ? reps : null, new Date().toISOString(), ...expectation(id, item));
  if (!result.changes) throw new Error('Set veya antrenman değişti.');
}

export async function completeWorkout(db: SQLiteDatabase, sessionId: string) {
  const result = await db.runAsync(`UPDATE workout_sessions SET completed_at = ?
    WHERE id = ? AND completed_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM pending_sets WHERE session_id = ?)
    AND EXISTS (SELECT 1 FROM workout_sets WHERE session_id = ?)`,
    new Date().toISOString(), sessionId, sessionId, sessionId);
  if (!result.changes) throw new Error('Antrenman değişti.');
}

export async function readWorkout(db: SQLiteDatabase, sessionId: string) {
  const session = await db.getFirstAsync<{ day_id: string; completed_at: string | null }>(
    'SELECT day_id, completed_at FROM workout_sessions WHERE id = ?', sessionId);
  if (!session) return null;

  // Freeze set counts once, including for open sessions created before v4.
  if (!session.completed_at) {
    await db.runAsync(`WITH RECURSIVE slots(plan, n, total) AS (
      SELECT pe.id, 1, pe.sets FROM program_exercises pe
      JOIN workout_sessions ws ON pe.day_id = ws.day_id
      WHERE ws.id = ? AND ws.completed_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM workout_slots WHERE session_id = ws.id)
      UNION ALL SELECT plan, n+1, total FROM slots WHERE n < total
    ) INSERT INTO workout_slots(session_id, program_exercise_id, set_number)
      SELECT ?, plan, n FROM slots`, sessionId, sessionId);
  }
  const [day, planned, slots, logged] = await Promise.all([
    getTrainingDay(db, session.day_id),
    getPlannedExercises(db, session.day_id),
    db.getAllAsync<Slot>(`SELECT program_exercise_id AS planId, set_number AS setNumber, kind, extra, revision,
        timer_started AS timerStarted, measured_seconds AS measured
      FROM workout_slots WHERE session_id = ? ORDER BY set_number`, sessionId),
    db.getAllAsync<{ planId: string; setNumber: number; weight: number; saved: string }>(
      `SELECT program_exercise_id AS planId, set_number AS setNumber, weight, completed_at AS saved
       FROM workout_sets WHERE session_id = ? ORDER BY completed_at DESC, rowid DESC`, sessionId),
  ]);
  if (!day) return null;
  const recorded = new Set(logged.map(row => row.planId + '/' + row.setNumber));
  const moves: PlannedExercise[] = [];
  const pending: PendingSet[] = [];
  for (const plan of planned) {
    const items = slots.filter(item => item.planId === plan.planId);
    if (!items.length) continue;
    const move = { ...plan, sets: items.length };
    moves.push(move);
    for (const item of items) {
      if (!recorded.has(item.planId + '/' + item.setNumber)) pending.push({ ...item, move });
    }
  }
  return { day, moves, pending, last: logged[0], finished: Boolean(session.completed_at) };
}

export type WorkoutHistoryItem = {
  id: string;
  startedAt: string;
  completedAt: string | null;
  dayName: string;
  programName: string;
  setCount: number;
  warmups: number;
  drops: number;
  extras: number;
  movementCount: number;
  volume: number;
  seconds: number;
};

export async function getWorkoutHistory(db: SQLiteDatabase): Promise<WorkoutHistoryItem[]> {
  return db.getAllAsync<WorkoutHistoryItem>(`
    SELECT ws.id, ws.started_at AS startedAt, ws.completed_at AS completedAt,
      td.name AS dayName, tp.name AS programName,
      COUNT(DISTINCT wset.id) AS setCount,
      COUNT(CASE WHEN wset.kind = 'warmup' THEN 1 END) AS warmups,
      COUNT(CASE WHEN wset.kind = 'drop' THEN 1 END) AS drops,
      COALESCE(SUM(wset.extra), 0) AS extras,
      COUNT(DISTINCT pe.exercise_id) AS movementCount,
      COALESCE(SUM(wset.duration_seconds), 0) AS seconds,
      COALESCE(SUM(wset.weight * wset.reps), 0) AS volume
    FROM workout_sessions ws
    JOIN training_days td ON td.id = ws.day_id
    JOIN training_programs tp ON tp.id = td.program_id
    LEFT JOIN logged_sets wset ON wset.session_id = ws.id
    LEFT JOIN program_exercises pe ON pe.id = wset.program_exercise_id
    WHERE wset.id IS NOT NULL OR (ws.completed_at IS NULL AND EXISTS (
      SELECT 1 FROM workout_slots p WHERE p.session_id = ws.id AND (p.extra = 1 OR p.kind <> 'normal' OR p.timer_started IS NOT NULL OR p.measured_seconds IS NOT NULL)
    ))
    GROUP BY ws.id
    ORDER BY ws.started_at DESC
  `);
}

export type ProgressExerciseOption = { id: string; name: string; sessionCount: number };

export async function getProgressExercises(db: SQLiteDatabase): Promise<ProgressExerciseOption[]> {
  const rows = await db.getAllAsync<ProgressExerciseOption>(`
    SELECT e.id, e.name, COUNT(DISTINCT ws.id) AS sessionCount
    FROM exercises e
    JOIN program_exercises pe ON pe.exercise_id = e.id
    JOIN logged_sets wset ON wset.program_exercise_id = pe.id
    JOIN workout_sessions ws ON ws.id = wset.session_id
    WHERE ws.completed_at IS NOT NULL AND wset.kind <> 'warmup'
    GROUP BY e.id
  `);
  return rows.map((row) => ({ ...row, name: exerciseName(row) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export type ExerciseProgressPoint = {
  sessionId: string;
  startedAt: string;
  maxWeight: number;
  totalReps: number;
  seconds: number;
  setCount: number;
};

export async function getExerciseProgress(db: SQLiteDatabase, exerciseId: string): Promise<ExerciseProgressPoint[]> {
  const rows = await db.getAllAsync<ExerciseProgressPoint>(`
    SELECT ws.id AS sessionId, ws.started_at AS startedAt,
      MAX(wset.weight) AS maxWeight, SUM(wset.reps) AS totalReps, COALESCE(SUM(wset.duration_seconds), 0) AS seconds,
      COUNT(wset.id) AS setCount
    FROM workout_sessions ws
    JOIN logged_sets wset ON wset.session_id = ws.id
    JOIN program_exercises pe ON pe.id = wset.program_exercise_id
    WHERE pe.exercise_id = ? AND ws.completed_at IS NOT NULL AND wset.kind <> 'warmup'
    GROUP BY ws.id
    ORDER BY ws.started_at DESC
    LIMIT 8
  `, exerciseId);
  return rows.reverse();
}

export type WorkspaceCounts = {
  programs: number;
  sessions: number;
  favorites: number;
  notes: number;
};

export async function getWorkspaceCounts(db: SQLiteDatabase): Promise<WorkspaceCounts> {
  const [programs, sessions, favorites, notes] = await Promise.all([
    db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM training_programs'),
    db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM workout_sessions'),
    db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM exercises WHERE is_favorite = 1'),
    db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM exercise_notes'),
  ]);
  return {
    programs: programs?.count ?? 0,
    sessions: sessions?.count ?? 0,
    favorites: favorites?.count ?? 0,
    notes: notes?.count ?? 0,
  };
}

export type ActiveSessionResume = {
  sessionId: string;
  dayId: string;
  dayName: string;
  programId: string;
  programName: string;
  startedAt: string;
  totalSets: number;
  completedSets: number;
};

export type ResumeSummary = {
  activeSession: ActiveSessionResume | null;
  latestProgram: { id: string; name: string; createdAt: string } | null;
  lastRoute: string | null;
  lastUpdatedAt: string | null;
};

export async function getResumeSummary(db: SQLiteDatabase): Promise<ResumeSummary> {
  const [activeRow, latestProgram, lastRoute, lastUpdatedAt] = await Promise.all([
    db.getFirstAsync<{
      sessionId: string;
      dayId: string;
      dayName: string;
      programId: string;
      programName: string;
      startedAt: string;
      slotCount: number;
      plannedSets: number;
      completedSets: number;
    }>(`
      SELECT
        ws.id AS sessionId,
        td.id AS dayId,
        td.name AS dayName,
        tp.id AS programId,
        tp.name AS programName,
        ws.started_at AS startedAt,
        (SELECT COUNT(*) FROM workout_slots s WHERE s.session_id = ws.id) AS slotCount,
        (SELECT COALESCE(SUM(pe.sets), 0) FROM program_exercises pe WHERE pe.day_id = td.id) AS plannedSets,
        (SELECT COUNT(*) FROM workout_sets wset WHERE wset.session_id = ws.id) AS completedSets
      FROM workout_sessions ws
      JOIN training_days td ON td.id = ws.day_id
      JOIN training_programs tp ON tp.id = td.program_id
      WHERE ws.completed_at IS NULL
      ORDER BY ws.started_at DESC
      LIMIT 1
    `),
    db.getFirstAsync<{ id: string; name: string; createdAt: string }>(
      'SELECT id, name, created_at AS createdAt FROM training_programs ORDER BY created_at DESC LIMIT 1',
    ),
    getAppSetting(db, 'resume.last_route'),
    getAppSetting(db, 'resume.last_updated_at'),
  ]);

  const activeSession: ActiveSessionResume | null = activeRow
    ? {
        sessionId: activeRow.sessionId,
        dayId: activeRow.dayId,
        dayName: activeRow.dayName,
        programId: activeRow.programId,
        programName: activeRow.programName,
        startedAt: activeRow.startedAt,
        totalSets: activeRow.slotCount > 0 ? activeRow.slotCount : activeRow.plannedSets,
        completedSets: activeRow.completedSets,
      }
    : null;

  return {
    activeSession,
    latestProgram: latestProgram ?? null,
    lastRoute,
    lastUpdatedAt,
  };
}
