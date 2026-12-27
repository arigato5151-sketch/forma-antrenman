import catalog from '../../assets/catalog/exercises.json';
import { difficultyLabel, equipmentSummary, muscleSummary } from '@/data/labels';
import { exerciseName } from '@/data/localization';
import { prescription } from '@/data/requirements';
import type { ExerciseSeed } from '@/data/types';
import type { GeminiResponseFormat } from '@/ai/gemini';

const seeds = catalog as ExerciseSeed[];
const seedById = new Map(seeds.map((item) => [item.id, item]));
const seedByNormalizedId = new Map(
  seeds.map((item) => [item.id.toLowerCase().replace(/[^a-z0-9]/g, ''), item]),
);

export type AiProgramExercise = {
  exerciseId: string;
  sets: number;
  reps: number;
  durationSeconds: number | null;
  restSeconds: number;
  note?: string;
};

export type AiProgramDay = {
  name: string;
  exercises: AiProgramExercise[];
};

export type AiGeneratedProgram = {
  name: string;
  summary: string;
  days: AiProgramDay[];
  skippedCount: number;
};

export type ProgramInterviewTurn =
  | {
      status: 'question';
      message: string;
      step: number;
      totalSteps: number;
      quickReplies: string[];
    }
  | {
      status: 'program';
      message: string;
      program: AiGeneratedProgram;
      quickReplies: string[];
    };

let cachedCatalogText: string | null = null;

function buildCompactCatalogList(): string {
  if (cachedCatalogText) return cachedCatalogText;
  // Token sayısını yarıya indirmek için yalnızca id, Türkçe ad ve ekipman bilgisini ekle.
  cachedCatalogText = seeds
    .map((exercise) => {
      const trName = exerciseName(exercise);
      const eq = exercise.equipment.length ? exercise.equipment.join(',') : 'vucut';
      return `${exercise.id}|${trName}|${eq}`;
    })
    .join('\n');
  return cachedCatalogText;
}

export function buildProgramInterviewInstruction(
  options: { userContextSummary?: string; includeCatalog?: boolean } = {},
): string {
  const { userContextSummary, includeCatalog = true } = options;
  const parts = [
    'Sen FORMA fitness uygulamasının kişiselleştirilmiş antrenman programı oluşturan yapay zeka koçusun.',
    'Görevin: Kullanıcıya adım adım kısa, net Türkçe sorular sorarak ihtiyacını anlamak ve yeterli bilgiyi topladığında FORMA kataloğundaki GERÇEK hareket ID\'leriyle dengeli bir haftalık antrenman programı üretmek.',
    '',
    'SORU-CEVAP KURALLARI:',
    '- Her turda SADECE 1 kısa ve anlaşılır soru sor (status: "question").',
    '- Toplam 4 ila 5 kısa soruda şu bilgileri topla: (1) Ana hedef, (2) Deneyim seviyesi, (3) Haftada kaç gün ve seans başına kaç dakika, (4) Mevcut ekipmanlar / ortam (evde ekipmansız, dambıl, direnç bandı, tam spor salonu vb.), (5) Varsa ağrı/sakatlık veya özellikle odaklanmak istediği bölge.',
    '- Kullanıcı ilk mesajında bazı bilgileri zaten verdiyse onları tekrar sorma, doğrudan eksik bilgiye geç.',
    '- Her soruda kullanıcının tek dokunuşla seçebileceği 3 ila 5 kısa Türkçe quick_replies seçeneği ver.',
    '- Tüm bilgiler toplandığında (veya kullanıcı "şimdi oluştur" dediğinde) status: "program" döndür.',
    '- Program oluşturulduktan sonra kullanıcı değişiklik isterse (ör. "2. günü değiştir", "squat yerine başka hareket koy", "4 güne çıkar"), güncellenmiş programı yine status: "program" ile döndür.',
    '',
    'PROGRAM KURALLARI (ÇOK ÖNEMLİ — KANITA DAYALI):',
    '- Programdaki HER exercise_id değeri mutlaka aşağıdaki KATALOG listesindeki ilk sütunda (| öncesi) yer alan birebir ID olmalıdır. Asla listede olmayan ID uydurma.',
    '- Kullanıcının sahip olmadığı ekipmanı gerektiren hareketleri seçme.',
    '- Kullanıcının ağrı/sakatlık belirttiği eklemi aşırı zorlayacak hareketlerden kaçın; not kısmında güvenli form uyarısı yaz.',
    '- İtiş/çekiş dengesini (göğüs-omuz itişi vs sırt-arka omuz çekişi) ve alt/üst vücut dengesini koru.',
    '- Her gün çok eklemli bileşik hareketleri başa, izolasyon/merkez hareketlerini sona yerleştir.',
    '- Haftalık kas grubu etkili hacmini başlangıç için 6–12, orta/ileri için 12–18 set civarında tut; 20 seti aşan gereksiz hacimden kaçın.',
    '- Dinlenme süreleri: bileşik kuvvet hareketlerinde 90–150 sn, izolasyon ve merkez hareketlerinde 60–90 sn olsun (60 sn altına düşme).',
    '- Gün sayısı 1 ile 6 arasında, her günde 4 ile 7 arası dengeli hareket olsun (aynı günde aynı exercise_id tekrar etmesin).',
    '- Süreli hareketler (plank, hold, carry, koşu vb.) için duration_seconds kullan (örn. 30-60) ve reps değerini 0 yap; tekrarlı hareketlerde reps kullan (örn. 6-15) ve duration_seconds değerini 0 yap.',
    '- Tüm gün adları, program adı, özet (RIR/ısınma/ilerleme ipucu dahil) ve hareket notları akıcı Türkçe olsun.',
  ];

  if (userContextSummary) {
    parts.push('', userContextSummary);
  }

  if (includeCatalog) {
    parts.push(
      '',
      'KATALOG (format: id|türkçe_ad|ekipman):',
      buildCompactCatalogList(),
    );
  } else {
    parts.push(
      '',
      'Şu an mülakatın ilk adımlarındasın. Sadece status: "question" ile sıradaki kısa soruyu ve quick_replies seçeneklerini döndür; henüz program üretme.',
    );
  }

  return parts.join('\n');
}

export const PROGRAM_INTERVIEW_RESPONSE_FORMAT: GeminiResponseFormat = {
  type: 'text',
  mime_type: 'application/json',
  schema: {
    type: 'object',
    properties: {
      status: {
        type: 'string',
        enum: ['question', 'program'],
        description: 'Bilgi toplarken "question", program hazırken "program".',
      },
      message: {
        type: 'string',
        description: 'Kullanıcıya gösterilecek kısa Türkçe soru veya program açıklaması.',
      },
      step: {
        type: 'integer',
        description: 'Mevcut soru adımı (1-5).',
      },
      total_steps: {
        type: 'integer',
        description: 'Toplam planlanan soru sayısı (genellikle 5).',
      },
      quick_replies: {
        type: 'array',
        items: { type: 'string' },
        description: 'Tek dokunuşla seçilebilecek kısa Türkçe yanıt veya revizyon önerileri.',
      },
      program: {
        type: 'object',
        description: 'Yalnızca status="program" olduğunda doldurulur.',
        properties: {
          name: { type: 'string' },
          summary: { type: 'string' },
          days: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                exercises: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      exercise_id: { type: 'string' },
                      sets: { type: 'integer' },
                      reps: { type: 'integer' },
                      duration_seconds: { type: 'integer' },
                      rest_seconds: { type: 'integer' },
                      note: { type: 'string' },
                    },
                    required: ['exercise_id', 'sets', 'reps', 'rest_seconds'],
                  },
                },
              },
              required: ['name', 'exercises'],
            },
          },
        },
        required: ['name', 'days'],
      },
    },
    required: ['status', 'message'],
  },
};

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.max(min, Math.min(max, num));
}

function resolveCatalogExercise(rawId: unknown): ExerciseSeed | null {
  if (typeof rawId !== 'string') return null;
  const trimmed = rawId.trim();
  if (!trimmed) return null;
  const exact = seedById.get(trimmed);
  if (exact) return exact;
  const normalized = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  return seedByNormalizedId.get(normalized) ?? null;
}

function extractJsonObject(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      const parsed = JSON.parse(cleaned.slice(start, end + 1)) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    }
  }
  throw new Error('JSON ayrıştırılamadı');
}

export function parseProgramInterviewTurn(rawText: string): ProgramInterviewTurn {
  let data: Record<string, unknown>;
  try {
    data = extractJsonObject(rawText);
  } catch {
    return {
      status: 'question',
      message: rawText.trim() || 'Hedefini biraz daha açık yazabilir misin?',
      step: 1,
      totalSteps: 5,
      quickReplies: [],
    };
  }

  const message = typeof data.message === 'string' && data.message.trim()
    ? data.message.trim()
    : 'Devam etmek için cevabını yazabilirsin.';

  const quickReplies = Array.isArray(data.quick_replies)
    ? data.quick_replies
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 6)
    : [];

  if (data.status === 'program' && data.program && typeof data.program === 'object') {
    const rawProgram = data.program as Record<string, unknown>;
    const rawDays = Array.isArray(rawProgram.days) ? rawProgram.days : [];
    const days: AiProgramDay[] = [];
    let skippedCount = 0;

    for (const [index, rawDay] of rawDays.entries()) {
      if (!rawDay || typeof rawDay !== 'object') continue;
      const dayObj = rawDay as Record<string, unknown>;
      const dayName = typeof dayObj.name === 'string' && dayObj.name.trim()
        ? dayObj.name.trim()
        : `${index + 1}. Gün`;
      const rawExercises = Array.isArray(dayObj.exercises) ? dayObj.exercises : [];
      const seen = new Set<string>();
      const exercises: AiProgramExercise[] = [];

      for (const rawItem of rawExercises) {
        if (!rawItem || typeof rawItem !== 'object') continue;
        const itemObj = rawItem as Record<string, unknown>;
        const matched = resolveCatalogExercise(itemObj.exercise_id ?? itemObj.exerciseId);
        if (!matched) {
          skippedCount += 1;
          continue;
        }
        if (seen.has(matched.id)) continue;
        seen.add(matched.id);

        const rule = prescription(matched.id);
        const rawDuration = typeof itemObj.duration_seconds === 'number' ? itemObj.duration_seconds : 0;
        const isTimed = Boolean(rule?.timed) || rawDuration >= 5;

        const sets = clampInt(itemObj.sets, rule?.sets ?? 3, 1, 10);
        const restSeconds = clampInt(itemObj.rest_seconds, rule?.rest ?? 90, 15, 300);
        const durationSeconds = isTimed
          ? clampInt(rawDuration > 0 ? rawDuration : rule?.amount ?? 30, 30, 5, 3600)
          : null;
        const reps = isTimed
          ? 0
          : clampInt(itemObj.reps, rule?.timed ? 10 : rule?.amount ?? 10, 1, 30);
        const note = typeof itemObj.note === 'string' && itemObj.note.trim() ? itemObj.note.trim() : undefined;

        exercises.push({
          exerciseId: matched.id,
          sets,
          reps,
          durationSeconds,
          restSeconds,
          note,
        });
      }

      if (exercises.length > 0) {
        days.push({ name: dayName, exercises });
      }
    }

    if (days.length > 0) {
      const programName = typeof rawProgram.name === 'string' && rawProgram.name.trim()
        ? rawProgram.name.trim()
        : 'Kişisel Antrenman Programı';
      const summary = typeof rawProgram.summary === 'string' ? rawProgram.summary.trim() : '';

      return {
        status: 'program',
        message,
        program: {
          name: programName,
          summary,
          days,
          skippedCount,
        },
        quickReplies: quickReplies.length
          ? quickReplies
          : ['Daha hafif hale getir', 'Gün sayısını değiştir', 'Alternatif hareket öner'],
      };
    }
  }

  const totalSteps = clampInt(data.total_steps, 5, 2, 7);
  const step = clampInt(data.step, 1, 1, totalSteps);

  return {
    status: 'question',
    message,
    step,
    totalSteps,
    quickReplies,
  };
}

export function getCatalogExerciseSummary(exerciseId: string) {
  const seed = seedById.get(exerciseId);
  if (!seed) return null;
  return {
    id: seed.id,
    name: exerciseName(seed),
    englishName: seed.name,
    difficulty: difficultyLabel(seed.difficulty),
    equipment: equipmentSummary(seed),
    muscles: muscleSummary(seed),
  };
}
