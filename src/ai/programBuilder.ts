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

export type InterviewStepKey = 'goal' | 'level' | 'schedule' | 'equipment' | 'focus';

export type LocalInterviewStep = {
  key: InterviewStepKey;
  question: string;
  quickReplies: readonly string[];
};

export const PROGRAM_INTERVIEW_STEPS: readonly LocalInterviewStep[] = [
  {
    key: 'goal',
    question: 'Harika, sana özel programını birlikte hazırlayalım! Ana hedefin nedir?',
    quickReplies: [
      'Kas geliştirme',
      'Yağ yakımı & sıkılaşma',
      'Güç artışı',
      'Genel fitness & kondisyon',
    ],
  },
  {
    key: 'level',
    question: 'Antrenman deneyim seviyen nedir?',
    quickReplies: [
      'Yeni başlayan (0–6 ay)',
      'Orta seviye (6 ay–2 yıl)',
      'İleri seviye (2+ yıl)',
    ],
  },
  {
    key: 'schedule',
    question: 'Haftada kaç gün ve seans başına ortalama kaç dakika ayırabilirsin?',
    quickReplies: [
      'Haftada 3 gün · 45 dk',
      'Haftada 4 gün · 60 dk',
      'Haftada 5 gün · 60 dk',
      'Haftada 2 gün · 40 dk',
    ],
  },
  {
    key: 'equipment',
    question: 'Hangi ekipmanlara veya antrenman ortamına sahipsin?',
    quickReplies: [
      'Tam spor salonu',
      'Evde dambıl + sehpa',
      'Evde sadece vücut ağırlığı',
      'Direnç bandı + barfiks barı',
    ],
  },
  {
    key: 'focus',
    question: 'Varsa ağrı/sakatlık durumun veya özellikle odaklanmak istediğin bölge var mı?',
    quickReplies: [
      'Sakatlığım yok, dengeli olsun',
      'Bel/sırt hassasiyeti var',
      'Diz hassasiyeti var',
      'Omuz/üst vücut odaklı',
    ],
  },
] as const;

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

const filteredCatalogCache = new Map<string, string>();

const BODY_PART_ORDER = [
  'upper_legs',
  'back',
  'chest',
  'shoulders',
  'upper_arms',
  'core',
  'full_body',
  'lower_legs',
  'lower_arms',
] as const;

const SHORT_EQ_MAP: Record<string, string> = {
  dumbbell: 'db',
  barbell: 'bb',
  kettlebell: 'kb',
  cable: 'cb',
  ez_bar: 'ez',
  flat_bench: 'bn',
  pull_up_bar: 'pb',
  resistance_band: 'rb',
  loop_band: 'lb',
  smith_machine: 'sm',
  suspension_trainer: 'tx',
  rings: 'rg',
};

function shortEqLabel(equipment: string[]): string {
  if (!equipment.length) return 'bw';
  return equipment
    .slice(0, 2)
    .map((item) => SHORT_EQ_MAP[item] ?? item.replace(/_machine$/, '').slice(0, 6))
    .join(',');
}

function resolveEquipmentFilter(equipmentText?: string): {
  mode: 'bodyweight' | 'subset' | 'gym';
  allowed: Set<string>;
} {
  const lower = (equipmentText ?? '').toLocaleLowerCase('tr-TR');
  const mentionsGym = /spor salonu|tam salon|\bgym\b|makine|kablo|cable|smith/.test(lower);
  const mentionsDumbbell = /dambıl|dambil|dumbbell/.test(lower);
  const mentionsBand = /bant|band|lastik/.test(lower);
  const mentionsBar = /barfiks|pull.?up/.test(lower);
  const mentionsBench = /sehpa|bench/.test(lower);
  const mentionsKettlebell = /kettlebell|girya/.test(lower);
  const mentionsBarbell = /halter|barbell|\bbar\b/.test(lower) && !mentionsBar;
  const mentionsBodyOnly = /ekipmansız|ekipmansiz|vücut ağırlığı|vucut agirligi|evde sadece|hiçbiri/.test(lower);

  if (!lower.trim() || mentionsGym || mentionsBarbell) {
    return { mode: 'gym', allowed: new Set() };
  }

  if (mentionsBodyOnly && !mentionsDumbbell && !mentionsBand && !mentionsBar && !mentionsKettlebell) {
    return { mode: 'bodyweight', allowed: new Set() };
  }

  const allowed = new Set<string>();
  if (mentionsDumbbell) allowed.add('dumbbell');
  if (mentionsBench) allowed.add('flat_bench');
  if (mentionsBand) {
    allowed.add('resistance_band');
    allowed.add('loop_band');
  }
  if (mentionsBar) allowed.add('pull_up_bar');
  if (mentionsKettlebell) allowed.add('kettlebell');

  if (allowed.size === 0) {
    return { mode: 'gym', allowed: new Set() };
  }
  return { mode: 'subset', allowed };
}

function selectBalancedExercises(pool: ExerciseSeed[], maxCount: number): ExerciseSeed[] {
  if (pool.length <= maxCount) return pool;

  const buckets = new Map<string, ExerciseSeed[]>();
  for (const bp of BODY_PART_ORDER) {
    buckets.set(bp, []);
  }
  const other: ExerciseSeed[] = [];

  for (const item of pool) {
    const bucket = buckets.get(item.bodyPart);
    if (bucket) {
      bucket.push(item);
    } else {
      other.push(item);
    }
  }

  // Her bölge içinde bileşik ve popüler hareketleri öncelemek için zorluk/ekipman çeşitliliğiyle sırala.
  for (const bucket of buckets.values()) {
    bucket.sort((a, b) => {
      const score = (e: ExerciseSeed) => {
        let v = 0;
        if (e.equipment.length === 0) v += 3;
        if (e.equipment.some((eq) => ['barbell', 'dumbbell', 'cable', 'pull_up_bar', 'kettlebell'].includes(eq))) v += 4;
        if (e.difficulty === 'beginner') v += 2;
        if (e.difficulty === 'intermediate') v += 1;
        return v;
      };
      return score(b) - score(a) || a.id.localeCompare(b.id);
    });
  }

  const selected: ExerciseSeed[] = [];
  const allBuckets = [...BODY_PART_ORDER.map((bp) => buckets.get(bp) ?? []), other].filter(
    (list) => list.length > 0,
  );
  let cursor = 0;
  while (selected.length < maxCount) {
    let added = false;
    for (const bucket of allBuckets) {
      if (cursor < bucket.length && selected.length < maxCount) {
        selected.push(bucket[cursor]);
        added = true;
      }
    }
    if (!added) break;
    cursor += 1;
  }

  return selected;
}

export function buildFilteredCatalogList(equipmentText?: string, maxCount = 150): string {
  const filter = resolveEquipmentFilter(equipmentText);
  const cacheKey = `${filter.mode}|${[...filter.allowed].sort().join(',')}|${maxCount}`;
  const cached = filteredCatalogCache.get(cacheKey);
  if (cached) return cached;

  let pool: ExerciseSeed[];
  if (filter.mode === 'bodyweight') {
    pool = seeds.filter((exercise) => exercise.equipment.length === 0);
  } else if (filter.mode === 'subset') {
    pool = seeds.filter(
      (exercise) =>
        exercise.equipment.length === 0 ||
        exercise.equipment.every((eq) => filter.allowed.has(eq)),
    );
  } else {
    pool = [...seeds];
  }

  const chosen = selectBalancedExercises(pool, maxCount);
  const compact = chosen
    .map((exercise) => {
      const trName = exerciseName(exercise);
      if (filter.mode === 'bodyweight') {
        return `${exercise.id}|${trName}`;
      }
      return `${exercise.id}|${trName}|${shortEqLabel(exercise.equipment)}`;
    })
    .join('\n');

  filteredCatalogCache.set(cacheKey, compact);
  return compact;
}

export function buildProgramPromptFromAnswers(
  answers: Partial<Record<InterviewStepKey, string>>,
  extraRequest?: string,
): string {
  const lines = [
    'Aşağıdaki bilgilere göre hemen kişisel haftalık antrenman programını status: "program" ile oluştur:',
  ];
  if (answers.goal) lines.push(`- Hedef: ${answers.goal}`);
  if (answers.level) lines.push(`- Seviye: ${answers.level}`);
  if (answers.schedule) lines.push(`- Gün ve süre: ${answers.schedule}`);
  if (answers.equipment) lines.push(`- Ekipman / ortam: ${answers.equipment}`);
  if (answers.focus) lines.push(`- Odak / hassasiyet: ${answers.focus}`);
  if (extraRequest?.trim()) lines.push(`- Ek not: ${extraRequest.trim()}`);
  return lines.join('\n');
}

export function summarizeProgramForRevision(program: AiGeneratedProgram): string {
  const lines = [`Mevcut program: ${program.name}`];
  program.days.forEach((day, idx) => {
    const items = day.exercises
      .map((ex) => {
        const amount = ex.durationSeconds ? `${ex.durationSeconds}sn` : `${ex.reps}`;
        return `${ex.exerciseId} (${ex.sets}x${amount}, din:${ex.restSeconds}sn)`;
      })
      .join(', ');
    lines.push(`${idx + 1}. Gün - ${day.name}: ${items}`);
  });
  return lines.join('\n');
}

export function buildProgramInterviewInstruction(
  options: { userContextSummary?: string; includeCatalog?: boolean; equipmentHint?: string } = {},
): string {
  const { userContextSummary, includeCatalog = true, equipmentHint } = options;
  const parts = [
    'Sen FORMA fitness uygulamasının kişiselleştirilmiş antrenman programı oluşturan yapay zeka koçusun.',
    'Görevin: Kullanıcının verdiği bilgilere göre FORMA kataloğundaki GERÇEK hareket ID\'leriyle dengeli, kanıta dayalı bir haftalık antrenman programı üretmek (status: "program").',
    '',
    'PROGRAM KURALLARI:',
    '- Programdaki HER exercise_id değeri mutlaka aşağıdaki KATALOG listesindeki ilk sütunda (| öncesi) yer alan birebir ID olmalıdır. Asla listede olmayan ID uydurma.',
    '- Kullanıcının sahip olmadığı ekipmanı gerektiren hareketleri seçme.',
    '- Kullanıcının ağrı/sakatlık belirttiği eklemi zorlayacak hareketlerden kaçın; note alanında güvenli form uyarısı ver.',
    '- İtiş/çekiş ve alt/üst vücut dengesini koru. Bileşik hareketleri başa, izolasyon/merkez hareketlerini sona koy.',
    '- Haftalık kas grubu hacmini yeni başlayan için 6–12, orta/ileri için 12–18 set civarında tut; 20 seti aşma.',
    '- Dinlenme: bileşiklerde 90–150 sn, izolasyon/merkezde 60–90 sn.',
    '- Gün sayısı 1 ile 6 arasında, her günde 4 ile 6 hareket olsun (aynı günde aynı exercise_id tekrar etmesin).',
    '- Süreli hareketlerde duration_seconds kullan ve reps=0 yap; tekrarlılarda reps kullan ve duration_seconds=0 yap.',
    '- message, program adı, özet (kısa RIR/ısınma ipucu) ve notlar kısa, akıcı Türkçe olsun.',
    '- Kullanıcı revizyon isterse güncellenmiş tüm programı yine status: "program" ile döndür.',
    '- 3–4 kısa Türkçe quick_replies revizyon önerisi ver (ör. "Daha hafif yap", "Süreyi kısalt", "Farklı alternatifler öner").',
  ];

  if (userContextSummary) {
    parts.push('', userContextSummary);
  }

  if (includeCatalog) {
    parts.push(
      '',
      'KATALOG (id|ad veya id|ad|ekipman):',
      buildFilteredCatalogList(equipmentHint),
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
        description: 'Program hazırken "program".',
      },
      message: {
        type: 'string',
        description: 'Kullanıcıya gösterilecek kısa Türkçe açıklama.',
      },
      step: {
        type: 'integer',
        description: 'Mevcut soru adımı (1-5).',
      },
      total_steps: {
        type: 'integer',
        description: 'Toplam planlanan soru sayısı (5).',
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
