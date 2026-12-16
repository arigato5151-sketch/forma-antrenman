import type { SQLiteDatabase } from 'expo-sqlite';

import catalog from '../../assets/catalog/exercises.json';
import type { Exercise, ExerciseRow, ExerciseSeed } from '@/data/types';

const databaseVersion = 2;
const exerciseSeeds = catalog as ExerciseSeed[];

export async function initializeDatabase(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');
  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let currentVersion = versionRow?.user_version ?? 0;

  if (currentVersion === 0) {
    await db.execAsync(`
      CREATE TABLE exercises (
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
      CREATE INDEX exercises_name_idx ON exercises(name COLLATE NOCASE);
      CREATE TABLE app_settings (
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
      INSERT INTO exercises (
        id, name, description, instructions, tips, category, body_part, difficulty,
        equipment, primary_muscles, secondary_muscles, is_unilateral, image_start,
        image_peak, source, license
      ) VALUES ${rows.join(',\n')};
    `);

    currentVersion = 1;
  }

  if (currentVersion < 2) {
    await db.execAsync(`
      CREATE TABLE training_programs (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE training_days (
        id TEXT PRIMARY KEY NOT NULL,
        program_id TEXT NOT NULL REFERENCES training_programs(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        position INTEGER NOT NULL
      );
      CREATE TABLE program_exercises (
        id TEXT PRIMARY KEY NOT NULL,
        day_id TEXT NOT NULL REFERENCES training_days(id) ON DELETE CASCADE,
        exercise_id TEXT NOT NULL REFERENCES exercises(id),
        sets INTEGER NOT NULL DEFAULT 3,
        reps INTEGER NOT NULL DEFAULT 10,
        rest_seconds INTEGER NOT NULL DEFAULT 90,
        position INTEGER NOT NULL
      );
      CREATE TABLE workout_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        day_id TEXT NOT NULL REFERENCES training_days(id),
        started_at TEXT NOT NULL,
        completed_at TEXT
      );
      CREATE TABLE workout_sets (
        id TEXT PRIMARY KEY NOT NULL,
        session_id TEXT NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
        program_exercise_id TEXT NOT NULL REFERENCES program_exercises(id),
        set_number INTEGER NOT NULL,
        weight REAL NOT NULL DEFAULT 0,
        reps INTEGER NOT NULL,
        completed_at TEXT NOT NULL,
        UNIQUE(session_id, program_exercise_id, set_number)
      );
      PRAGMA user_version = 2;
    `);
    currentVersion = 2;
  }

  if (currentVersion < databaseVersion) {
    await db.execAsync(`PRAGMA user_version = ${databaseVersion};`);
  }
}

function hydrateExercise(row: ExerciseRow): Exercise {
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
  const where: string[] = [];
  const values: (string | number)[] = [];
  const search = filters.search?.trim();

  if (search) {
    where.push('(name LIKE ? OR description LIKE ?)');
    values.push(`%${search}%`, `%${search}%`);
  }
  if (filters.muscle) {
    where.push('(primary_muscles LIKE ? OR secondary_muscles LIKE ?)');
    const muscle = `%${JSON.stringify(filters.muscle).slice(1, -1)}%`;
    values.push(muscle, muscle);
  }
  if (filters.equipment) {
    if (filters.equipment === 'bodyweight') {
      where.push("equipment = '[]'");
    } else {
      where.push('equipment LIKE ?');
      values.push(`%${JSON.stringify(filters.equipment).slice(1, -1)}%`);
    }
  }
  if (filters.favoritesOnly) where.push('is_favorite = 1');

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.getAllAsync<ExerciseRow>(
    `SELECT * FROM exercises ${whereSql} ORDER BY name COLLATE NOCASE`,
    ...values,
  );
  return rows.map(hydrateExercise);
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

const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export type TrainingProgram = { id: string; name: string; dayCount: number; exerciseCount: number };
export type TrainingDay = { id: string; programId: string; name: string; position: number };
export type PlannedExercise = Exercise & {
  planId: string;
  sets: number;
  reps: number;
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
  const rows = await db.getAllAsync<ExerciseRow & { plan_id: string; sets: number; reps: number; rest_seconds: number; position: number }>(`
    SELECT e.*, pe.id AS plan_id, pe.sets, pe.reps, pe.rest_seconds, pe.position
    FROM program_exercises pe JOIN exercises e ON e.id = pe.exercise_id
    WHERE pe.day_id = ? ORDER BY pe.position
  `, dayId);
  return rows.map((row) => ({ ...hydrateExercise(row), planId: row.plan_id, sets: row.sets, reps: row.reps, restSeconds: row.rest_seconds, position: row.position }));
}

export async function addPlannedExercise(db: SQLiteDatabase, dayId: string, exerciseId: string) {
  const current = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM program_exercises WHERE day_id = ?', dayId);
  await db.runAsync('INSERT INTO program_exercises (id, day_id, exercise_id, position) VALUES (?, ?, ?, ?)', makeId(), dayId, exerciseId, current?.count ?? 0);
}

export async function updatePlannedExercise(db: SQLiteDatabase, planId: string, field: 'sets' | 'reps' | 'rest_seconds', value: number) {
  await db.runAsync(`UPDATE program_exercises SET ${field} = ? WHERE id = ?`, value, planId);
}

export async function removePlannedExercise(db: SQLiteDatabase, planId: string) {
  await db.runAsync('DELETE FROM program_exercises WHERE id = ?', planId);
}

export async function startWorkout(db: SQLiteDatabase, dayId: string) {
  const id = makeId();
  await db.runAsync('INSERT INTO workout_sessions (id, day_id, started_at) VALUES (?, ?, ?)', id, dayId, new Date().toISOString());
  return id;
}

export async function saveWorkoutSet(db: SQLiteDatabase, sessionId: string, planId: string, setNumber: number, weight: number, reps: number) {
  await db.runAsync(`INSERT OR REPLACE INTO workout_sets
    (id, session_id, program_exercise_id, set_number, weight, reps, completed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`, makeId(), sessionId, planId, setNumber, weight, reps, new Date().toISOString());
}

export async function completeWorkout(db: SQLiteDatabase, sessionId: string) {
  await db.runAsync('UPDATE workout_sessions SET completed_at = ? WHERE id = ?', new Date().toISOString(), sessionId);
}

export async function getWorkoutDayId(db: SQLiteDatabase, sessionId: string) {
  const row = await db.getFirstAsync<{ day_id: string }>('SELECT day_id FROM workout_sessions WHERE id = ?', sessionId);
  return row?.day_id ?? null;
}

export type WorkoutHistoryItem = {
  id: string;
  startedAt: string;
  completedAt: string | null;
  dayName: string;
  programName: string;
  setCount: number;
  movementCount: number;
  volume: number;
};

export async function getWorkoutHistory(db: SQLiteDatabase): Promise<WorkoutHistoryItem[]> {
  return db.getAllAsync<WorkoutHistoryItem>(`
    SELECT ws.id, ws.started_at AS startedAt, ws.completed_at AS completedAt,
      td.name AS dayName, tp.name AS programName,
      COUNT(DISTINCT wset.id) AS setCount,
      COUNT(DISTINCT pe.exercise_id) AS movementCount,
      COALESCE(SUM(wset.weight * wset.reps), 0) AS volume
    FROM workout_sessions ws
    JOIN training_days td ON td.id = ws.day_id
    JOIN training_programs tp ON tp.id = td.program_id
    LEFT JOIN workout_sets wset ON wset.session_id = ws.id
    LEFT JOIN program_exercises pe ON pe.id = wset.program_exercise_id
    WHERE wset.id IS NOT NULL
    GROUP BY ws.id
    ORDER BY ws.started_at DESC
  `);
}

export type ProgressExerciseOption = { id: string; name: string; sessionCount: number };

export async function getProgressExercises(db: SQLiteDatabase): Promise<ProgressExerciseOption[]> {
  return db.getAllAsync<ProgressExerciseOption>(`
    SELECT e.id, e.name, COUNT(DISTINCT ws.id) AS sessionCount
    FROM exercises e
    JOIN program_exercises pe ON pe.exercise_id = e.id
    JOIN workout_sets wset ON wset.program_exercise_id = pe.id
    JOIN workout_sessions ws ON ws.id = wset.session_id
    WHERE ws.completed_at IS NOT NULL
    GROUP BY e.id
    ORDER BY e.name COLLATE NOCASE
  `);
}

export type ExerciseProgressPoint = {
  sessionId: string;
  startedAt: string;
  maxWeight: number;
  totalReps: number;
  setCount: number;
};

export async function getExerciseProgress(db: SQLiteDatabase, exerciseId: string): Promise<ExerciseProgressPoint[]> {
  const rows = await db.getAllAsync<ExerciseProgressPoint>(`
    SELECT ws.id AS sessionId, ws.started_at AS startedAt,
      MAX(wset.weight) AS maxWeight, SUM(wset.reps) AS totalReps,
      COUNT(wset.id) AS setCount
    FROM workout_sessions ws
    JOIN workout_sets wset ON wset.session_id = ws.id
    JOIN program_exercises pe ON pe.id = wset.program_exercise_id
    WHERE pe.exercise_id = ? AND ws.completed_at IS NOT NULL
    GROUP BY ws.id
    ORDER BY ws.started_at DESC
    LIMIT 8
  `, exerciseId);
  return rows.reverse();
}
