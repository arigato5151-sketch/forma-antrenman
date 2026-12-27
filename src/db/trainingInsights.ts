import type { SetKind } from './database';
import type { SQLiteDatabase } from 'expo-sqlite';
import catalog from '../../assets/catalog/exercises.json';
import { muscleLabel } from '@/data/labels';

const primaryById = new Map(catalog.map(e => [e.id, e.primaryMuscles]));
const secondaryById = new Map(catalog.map(e => [e.id, e.secondaryMuscles]));

export type Note = { body: string; revision: number };

export async function readNote(db: SQLiteDatabase, id: string): Promise<Note> {
  return (await db.getFirstAsync<Note>(
    'SELECT body, revision FROM exercise_notes WHERE exercise_id = ?', id,
  )) ?? { body: '', revision: 0 };
}

// Keep the revision on clear so a stale editor cannot resurrect a deleted note.
export async function writeNote(db: SQLiteDatabase, id: string, note: Note) {
  const result = note.revision === 0
    ? await db.runAsync('INSERT INTO exercise_notes VALUES (?, ?, 1) ON CONFLICT(exercise_id) DO NOTHING', id, note.body)
    : await db.runAsync(
        'UPDATE exercise_notes SET body = ?, revision = revision + 1 WHERE exercise_id = ? AND revision = ?',
        note.body, id, note.revision);
  return result.changes === 1;
}

export type PreviousSet = { kind: SetKind; extra: number; date: string; number: number; weight: number; seconds: number | null; reps: number };

export function previousSets(db: SQLiteDatabase, sessionId: string, exerciseId: string) {
  return db.getAllAsync<PreviousSet>(`
    WITH previous AS (
      SELECT ws.id, ws.completed_at
      FROM workout_sessions ws
      WHERE ws.id <> ? AND ws.completed_at <= (SELECT started_at FROM workout_sessions WHERE id = ?)
        AND EXISTS (
          SELECT 1 FROM workout_sets s JOIN program_exercises pe ON pe.id = s.program_exercise_id
          WHERE s.session_id = ws.id AND pe.exercise_id = ?
        )
      ORDER BY ws.completed_at DESC, ws.id DESC LIMIT 1
    )
    SELECT previous.completed_at AS date, s.set_number AS number, s.kind, s.extra, s.weight, s.reps, s.duration_seconds AS seconds
    FROM previous JOIN logged_sets s ON s.session_id = previous.id
    JOIN program_exercises pe ON pe.id = s.program_exercise_id
    WHERE pe.exercise_id = ? ORDER BY pe.position, s.set_number
  `, sessionId, sessionId, exerciseId, exerciseId);
}

// Calendar dates are local, while SQLite stores ISO UTC timestamps.
// Construct each midnight separately to accommodate daylight saving changes.
export function weekRanges(selected: string) {
  const date = new Date(selected + 'T00:00:00');
  const offset = (date.getDay() + 6) % 7;
  const shift = (days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return [-7, 0].map(delta => ({
    from: shift(delta - offset), through: shift(delta), until: shift(delta + 1),
  }));
}

export async function weeklySets(db: SQLiteDatabase, selected: string) {
  const ranges = weekRanges(selected);
  const [prior, current] = ranges;
  const rows = await db.getAllAsync<{
    period: number; warmup: number; exerciseId: string; muscles: string; secondaryMuscles: string; sets: number; reps: number; seconds: number;
  }>(`
    SELECT CASE WHEN ws.started_at >= ? THEN 1 ELSE 0 END AS period,
      s.kind = 'warmup' AS warmup, e.id AS exerciseId, e.primary_muscles AS muscles, e.secondary_muscles AS secondaryMuscles, COUNT(*) AS sets, SUM(s.reps) AS reps, COALESCE(SUM(s.duration_seconds),0) AS seconds
    FROM workout_sessions ws
    JOIN logged_sets s ON s.session_id = ws.id
    JOIN program_exercises pe ON pe.id = s.program_exercise_id
    JOIN exercises e ON e.id = pe.exercise_id
    WHERE ws.completed_at IS NOT NULL AND
      ((ws.started_at >= ? AND ws.started_at < ?) OR (ws.started_at >= ? AND ws.started_at < ?))
    GROUP BY period, warmup, e.id
  `, current.from.toISOString(), prior.from.toISOString(), prior.until.toISOString(),
    current.from.toISOString(), current.until.toISOString());

  // WHO haftalık sıklık (bu haftadaki benzersiz antrenman günü) ve deload / ardışık hafta kontrolü.
  const sixWeeksAgo = new Date(current.from.getFullYear(), current.from.getMonth(), current.from.getDate() - 35);
  const recentSessions = await db.getAllAsync<{ startedAt: string }>(`
    SELECT ws.started_at AS startedAt
    FROM workout_sessions ws
    WHERE ws.completed_at IS NOT NULL
      AND ws.started_at >= ? AND ws.started_at < ?
      AND EXISTS (SELECT 1 FROM logged_sets s WHERE s.session_id = ws.id AND s.kind <> 'warmup')
  `, sixWeeksAgo.toISOString(), current.until.toISOString());

  const activeDaysThisWeek = new Set<string>();
  const activeWeekKeys = new Set<string>();
  for (const row of recentSessions) {
    const dt = new Date(row.startedAt);
    const localDay = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    if (dt >= current.from && dt < current.until) {
      activeDaysThisWeek.add(localDay);
    }
    const dayOffset = (dt.getDay() + 6) % 7;
    const monday = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - dayOffset);
    activeWeekKeys.add(`${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`);
  }

  let consecutiveWeeks = 0;
  for (let weekIndex = 0; weekIndex < 6; weekIndex += 1) {
    const monday = new Date(current.from.getFullYear(), current.from.getMonth(), current.from.getDate() - weekIndex * 7);
    const key = `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
    if (activeWeekKeys.has(key)) {
      consecutiveWeeks += 1;
    } else if (weekIndex > 0) {
      break;
    }
  }

  const totals = ranges.map(() => ({ sets: 0, reps: 0, seconds: 0, warmups: 0 }));
  const groups = new Map<string, number[]>();
  for (const row of rows) {
    if (row.warmup) {
      totals[row.period].warmups += row.sets;
      continue;
    }
    totals[row.period].sets += row.sets;
    totals[row.period].reps += row.reps;
    totals[row.period].seconds += row.seconds;

    const primaryMuscles: string[] = primaryById.get(row.exerciseId) ?? JSON.parse(row.muscles);
    const primaryLabels = new Set(primaryMuscles.map(muscleLabel));
    for (const label of primaryLabels) {
      const counts = groups.get(label) ?? [0, 0];
      counts[row.period] = Math.round((counts[row.period] + row.sets) * 10) / 10;
      groups.set(label, counts);
    }

    // Pelland et al. (2025/2026) kesirli hacim modeli: ikincil kaslar 0,5 set sayılır.
    const secondaryMuscles: string[] = secondaryById.get(row.exerciseId) ?? JSON.parse(row.secondaryMuscles || '[]');
    for (const label of new Set(secondaryMuscles.map(muscleLabel))) {
      if (primaryLabels.has(label)) continue;
      const counts = groups.get(label) ?? [0, 0];
      counts[row.period] = Math.round((counts[row.period] + row.sets * 0.5) * 10) / 10;
      groups.set(label, counts);
    }
  }

  const priorSets = totals[0].sets;
  const currentSets = totals[1].sets;
  const volumeSpikePercent = priorSets >= 8 && currentSets > priorSets
    ? Math.round(((currentSets - priorSets) / priorSets) * 100)
    : 0;

  return {
    ranges,
    totals,
    groups: [...groups].sort(([a, x], [b, y]) => y[1] - x[1] || a.localeCompare(b, 'tr')),
    whoActiveDays: activeDaysThisWeek.size,
    consecutiveWeeks,
    volumeSpikePercent,
  };
}
