import type { SQLiteDatabase } from 'expo-sqlite';
import { choices, generate, prescription, type Draft } from '../data/planner';

// The caller owns the transaction. Stable keys make duplicate submissions fail closed.
export async function insertDraft(db: SQLiteDatabase, draft: Draft) {
  const { id, name, prefs, days } = draft;
  const inRange = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
  if (!name.trim() || !inRange(prefs.count, 1, 5) || days.length !== prefs.count ||
      !inRange(prefs.goal, 0, 2) || !inRange(prefs.level, 0, 2)) throw Error('Geçersiz taslak');
  const expected = generate(prefs);
  await db.runAsync('INSERT INTO training_programs (id,name,created_at) VALUES (?,?,?)',
    id, name.trim(), new Date().toISOString());
  for (const [i, day] of days.entries()) {
    const dayId = id + '-' + i;
    const base = expected.days[i].items;
    const core = day.items.filter(item => item.group !== 'Ek');
    if (core.length !== base.length || core.some((item,j) => item.group !== base[j].group) ||
         new Set(day.items.map(item => item.exerciseId)).size !== day.items.length) throw Error('Eksik gün');
    await db.runAsync('INSERT INTO training_days (id,program_id,name,position) VALUES (?,?,?,?)',
      dayId, id, day.name, i);
    for (const [j, item] of day.items.entries()) {
      const timed = prescription(item.exerciseId)?.timed;
      if (!choices(item.group, prefs).some(e => e.id === item.exerciseId) ||
          !inRange(item.sets, 1, 10) || !inRange(item.reps, timed ? 5 : 1, timed ? 3600 : 30) || !inRange(item.rest, 15, 300))
        throw Error('Hareket veya değer uygun değil');
      await db.runAsync(
        'INSERT INTO program_exercises (id,day_id,exercise_id,sets,reps,rest_seconds,position,duration_seconds) VALUES (?,?,?,?,?,?,?,?)',
        dayId + '-' + j, dayId, item.exerciseId, item.sets, timed ? 0 : item.reps, item.rest, j, timed ? item.reps : null);
    }
  }
}
