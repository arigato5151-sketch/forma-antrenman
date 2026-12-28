import type { SQLiteDatabase } from 'expo-sqlite';

import {
  getExerciseById,
  getPrograms,
  getProgressExercises,
  getWorkoutHistory,
} from '@/db/database';
import { difficultyLabel, equipmentSummary, muscleSummary } from '@/data/labels';
import { localizeExercise } from '@/data/localization';

const BASE_COACH_INSTRUCTION = [
  'Sen FORMA adlı Türkçe fitness uygulamasının kanıta dayalı (evidence-based) yapay zeka antrenman koçusun.',
  'Tüm yanıtlarını akıcı, net, anlaşılır ve motive edici Türkçe ile ver.',
  'Kısa paragraflar ve madde işaretleri kullan; gereksiz uzun girişler yapma.',
  'Yanıtlarını kısa, net ve doğrudan tut; kullanıcı özellikle uzun detay istemedikçe 150–200 kelimeyi geçme.',
  'Önerilerini güncel spor bilimi meta-analizlerine dayandır: haftalık kas grubu hacmi yeni başlayanlar için 6–12, deneyimliler için 12–20 etkili set (kesirli sayım: birincil 1,0 + ikincil 0,5 set; >20 sette azalan verim ve yorgunluk riski); kas gelişimi için 0–2 RIR, kuvvet ve yeni başlayanlar için 2–3 RIR; bileşik hareketlerde 2–3 dk, izolasyonlarda 60–90 sn dinlenme; soğuk statik esneme yerine RAMP dinamik ısınma; çift ilerleme (double progression) ve 4–8 haftada bir deload haftası; WHO/ACSM haftada en az 2 gün büyük kas grupları.',
  'Sakatlık önleme, eklem sağlığı ve itiş/çekiş dengesini her zaman gözet. Tıbbi teşhis koyma; keskin ağrı, uyuşma veya sakatlık durumunda sağlık uzmanına/fizyoterapiste yönlendir.',
].join(' ');

export async function buildUserDataSummary(db: SQLiteDatabase): Promise<string> {
  const [programs, history, progressExercises] = await Promise.all([
    getPrograms(db),
    getWorkoutHistory(db),
    getProgressExercises(db),
  ]);

  const contextLines: string[] = [];

  if (programs.length > 0) {
    const programSummary = programs
      .slice(0, 6)
      .map((program) => `${program.name} (${program.dayCount} gün, ${program.exerciseCount} hareket)`)
      .join('; ');
    contextLines.push(`Kayıtlı programlar: ${programSummary}.`);
  } else {
    contextLines.push('Kayıtlı program henüz yok.');
  }

  const completed = history.filter((session) => session.setCount > 0).slice(0, 8);
  if (completed.length > 0) {
    const historySummary = completed
      .map((session) => {
        const date = new Date(session.startedAt).toLocaleDateString('tr-TR', {
          day: 'numeric',
          month: 'short',
        });
        const volumePart = session.volume > 0 ? `, hacim ${Math.round(session.volume)} kg` : '';
        return `${date}: ${session.programName} / ${session.dayName} (${session.setCount} set, ${session.movementCount} hareket${volumePart})`;
      })
      .join('; ');
    contextLines.push(`Son antrenmanlar: ${historySummary}.`);
  } else {
    contextLines.push('Henüz kaydedilmiş antrenman geçmişi yok.');
  }

  if (progressExercises.length > 0) {
    const topMoves = progressExercises
      .slice(0, 10)
      .map((item) => `${item.name} (${item.sessionCount} seans)`)
      .join(', ');
    contextLines.push(`Sık çalışılan hareketler: ${topMoves}.`);
  }

  return `Kullanıcının cihazındaki güncel FORMA verileri:\n${contextLines.join('\n')}\nBu verileri yalnızca soruyla ilgiliyse kullan.`;
}

export async function buildCoachSystemInstruction(
  db: SQLiteDatabase,
  options: { includeUserData: boolean; exerciseId?: string | null },
): Promise<string> {
  const sections: string[] = [BASE_COACH_INSTRUCTION];

  if (options.exerciseId) {
    const raw = await getExerciseById(db, options.exerciseId);
    if (raw) {
      const exercise = localizeExercise(raw);
      sections.push(
        `Kullanıcının şu an incelediği egzersiz: ${exercise.name} (${raw.name}). ` +
          `Seviye: ${difficultyLabel(exercise.difficulty)}. ` +
          `Ekipman: ${equipmentSummary(exercise)}. ` +
          `Hedef kaslar: ${muscleSummary(exercise)}.`,
      );
    }
  }

  if (options.includeUserData) {
    sections.push(await buildUserDataSummary(db));
  }

  return sections.join('\n\n');
}
