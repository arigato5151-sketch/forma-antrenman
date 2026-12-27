import { muscleLabel } from '@/data/labels';
import type { PlannedExercise } from '@/db/database';

export type VolumeZone = 'low' | 'moderate' | 'optimal' | 'high';

export type MuscleVolumeStat = {
  muscle: string;
  label: string;
  directSets: number;
  indirectSets: number;
  effectiveSets: number;
  zone: VolumeZone;
};

export type ScienceAlert = {
  kind: 'ok' | 'info' | 'warning';
  title: string;
  body: string;
};

export type ProgramScienceReport = {
  dayCount: number;
  totalWorkingSets: number;
  meetsWhoFrequency: boolean;
  pushSets: number;
  pullSets: number;
  lowerSets: number;
  upperSets: number;
  muscleStats: MuscleVolumeStat[];
  alerts: ScienceAlert[];
};

const PUSH_MUSCLES = new Set([
  'pectoralis_major',
  'pectoralis_minor',
  'anterior_deltoid',
  'triceps_brachii',
]);

const PULL_MUSCLES = new Set([
  'latissimus_dorsi',
  'rhomboids',
  'trapezius',
  'posterior_deltoid',
  'biceps_brachii',
  'brachialis',
  'erector_spinae',
  'infraspinatus_teres_minor',
]);

const LOWER_MUSCLES = new Set([
  'quadriceps',
  'hamstrings',
  'gluteus_maximus',
  'gluteus_medius',
  'gluteus_minimus',
  'adductors',
  'calves',
  'gastrocnemius',
  'soleus',
  'hip_flexors',
  'tibialis_anterior',
]);

export function classifyWeeklyVolume(effectiveSets: number): VolumeZone {
  if (effectiveSets < 6) return 'low';
  if (effectiveSets < 12) return 'moderate';
  if (effectiveSets <= 20) return 'optimal';
  return 'high';
}

export function volumeZoneMeta(zone: VolumeZone): { label: string; color: string; hint: string } {
  switch (zone) {
    case 'low':
      return {
        label: 'Koruma (<6)',
        color: '#9BA8B4',
        hint: 'Başlangıç veya koruma düzeyi; gelişim için kademeli artırılabilir.',
      };
    case 'moderate':
      return {
        label: 'Gelişim (6–11)',
        color: '#8CD7F7',
        hint: 'Yeni ve orta seviye için sürdürülebilir, güvenli gelişim aralığı.',
      };
    case 'optimal':
      return {
        label: 'Optimal (12–20)',
        color: '#C6F36B',
        hint: 'Meta-analizlerde (Baz-Valle 2022, Pelland 2025) en verimli hipertrofi bölgesi.',
      };
    case 'high':
      return {
        label: 'Yüksek (>20)',
        color: '#FFB994',
        hint: 'Azalan verim ve yorgunluk riski; uyku ve toparlanmanı yakından izle.',
      };
  }
}

export function isCompoundExercise(exercise: Pick<PlannedExercise, 'primaryMuscles' | 'secondaryMuscles'>): boolean {
  return exercise.primaryMuscles.length + exercise.secondaryMuscles.length >= 3;
}

export function analyzeProgramScience(
  days: { name: string; exercises: PlannedExercise[] }[],
): ProgramScienceReport {
  const byMuscle = new Map<string, { direct: number; indirect: number }>();
  let totalWorkingSets = 0;
  let pushSets = 0;
  let pullSets = 0;
  let lowerSets = 0;
  let upperSets = 0;
  let shortRestCompoundCount = 0;

  for (const day of days) {
    for (const exercise of day.exercises) {
      if (exercise.category === 'stretching') continue;
      const sets = exercise.sets;
      totalWorkingSets += sets;

      if (isCompoundExercise(exercise) && exercise.category === 'strength' && exercise.restSeconds < 60) {
        shortRestCompoundCount += 1;
      }

      const primaryLabels = new Set<string>();
      for (const muscle of exercise.primaryMuscles) {
        const current = byMuscle.get(muscle) ?? { direct: 0, indirect: 0 };
        current.direct += sets;
        byMuscle.set(muscle, current);
        primaryLabels.add(muscle);
      }

      // Pelland et al. (2025/2026) kesirli hacim modeli: bileşik hareketlerde ikincil kaslar 0,5 set sayılır.
      for (const muscle of exercise.secondaryMuscles) {
        if (primaryLabels.has(muscle)) continue;
        const current = byMuscle.get(muscle) ?? { direct: 0, indirect: 0 };
        current.indirect += sets * 0.5;
        byMuscle.set(muscle, current);
      }

      const touchesPush = exercise.primaryMuscles.some((m) => PUSH_MUSCLES.has(m));
      const touchesPull = exercise.primaryMuscles.some((m) => PULL_MUSCLES.has(m));
      const touchesLower = exercise.primaryMuscles.some((m) => LOWER_MUSCLES.has(m));

      if (touchesPush) pushSets += sets;
      if (touchesPull) pullSets += sets;
      if (touchesLower) lowerSets += sets;
      if (touchesPush || touchesPull) upperSets += sets;
    }
  }

  // Aynı Türkçe etikete düşen alt kasları (ör. gastrocnemius + soleus -> Baldır) birleştir.
  const merged = new Map<string, MuscleVolumeStat>();
  for (const [muscle, counts] of byMuscle.entries()) {
    const label = muscleLabel(muscle);
    const existing = merged.get(label);
    const directSets = (existing?.directSets ?? 0) + counts.direct;
    const indirectSets = (existing?.indirectSets ?? 0) + counts.indirect;
    const effectiveSets = Math.round((directSets + indirectSets) * 10) / 10;
    merged.set(label, {
      muscle,
      label,
      directSets,
      indirectSets,
      effectiveSets,
      zone: classifyWeeklyVolume(effectiveSets),
    });
  }

  const muscleStats = [...merged.values()].sort(
    (a, b) => b.effectiveSets - a.effectiveSets || a.label.localeCompare(b.label, 'tr'),
  );

  const activeDayCount = days.filter((d) => d.exercises.length > 0).length;
  const meetsWhoFrequency = activeDayCount >= 2;
  const alerts: ScienceAlert[] = [];

  if (totalWorkingSets === 0) {
    alerts.push({
      kind: 'info',
      title: 'Hareket ekledikçe analiz güncellenir',
      body: 'Program günlerine hareket eklediğinde kas dengesi, haftalık set hacmi ve dinlenme süreleri burada değerlendirilir.',
    });
  } else {
    if (!meetsWhoFrequency) {
      alerts.push({
        kind: 'info',
        title: 'WHO / ACSM sıklık hedefi',
        body: 'Dünya Sağlık Örgütü ve ACSM, yetişkinler için haftada en az 2 gün büyük kas gruplarını çalıştıran kuvvet antrenmanı önerir.',
      });
    } else {
      alerts.push({
        kind: 'ok',
        title: 'WHO / ACSM haftalık sıklığı karşılanıyor',
        body: `Haftada ${activeDayCount} aktif gün ile temel sağlık ve kas gelişimi sıklık hedefi karşılanıyor.`,
      });
    }

    if (pushSets >= 6 && pullSets < pushSets * 0.6) {
      alerts.push({
        kind: 'warning',
        title: 'İtiş / çekiş dengesi',
        body: `İtiş setleri (${pushSets}) çekiş setlerinden (${pullSets}) belirgin şekilde yüksek. Omuz sağlığı ve duruş için kürek/çekiş hareketi eklemen önerilir.`,
      });
    } else if (pullSets >= 6 && pushSets < pullSets * 0.5) {
      alerts.push({
        kind: 'info',
        title: 'İtiş hacmi düşük',
        body: `Çekiş setleri (${pullSets}) itiş setlerinden (${pushSets}) oldukça fazla; dengeli gelişim için göğüs/omuz itişi ekleyebilirsin.`,
      });
    }

    if (upperSets >= 8 && lowerSets < 4) {
      alerts.push({
        kind: 'warning',
        title: 'Alt vücut hacmi düşük',
        body: 'Üst vücut hacmine göre bacak ve kalça çalışması az. Haftada en az 6–10 set alt vücut eklemek genel kuvvet ve eklem dengesi için önemlidir.',
      });
    }

    if (shortRestCompoundCount > 0) {
      alerts.push({
        kind: 'warning',
        title: 'Bileşik hareketlerde kısa dinlenme',
        body: `${shortRestCompoundCount} bileşik harekette dinlenme 60 sn altında. Araştırmalar (Singer et al. 2024) 90–180 sn dinlenmenin toplam performansı ve kas gelişimini daha iyi koruduğunu gösterir.`,
      });
    }

    const highVolumeMuscles = muscleStats.filter((stat) => stat.zone === 'high');
    if (highVolumeMuscles.length > 0) {
      alerts.push({
        kind: 'warning',
        title: 'Yüksek haftalık hacim (>20 set)',
        body: `${highVolumeMuscles.map((m) => m.label).join(', ')} için haftalık etkili hacim 20 setin üzerinde. Aşırı yorgunluk veya eklem hassasiyeti hissedersen set azaltmayı ya da 4–6 haftada bir deload haftası yapmayı değerlendir.`,
      });
    }
  }

  return {
    dayCount: activeDayCount,
    totalWorkingSets,
    meetsWhoFrequency,
    pushSets,
    pullSets,
    lowerSets,
    upperSets,
    muscleStats,
    alerts,
  };
}

export type RampStep = {
  code: 'R' | 'A' | 'M' | 'P';
  title: string;
  detail: string;
};

export const RAMP_WARMUP_STEPS: readonly RampStep[] = [
  {
    code: 'R',
    title: 'Nabzı yükselt (3–5 dk)',
    detail: 'Hafif tempolu yürüyüş, bisiklet, ip veya yerinde hareketle vücut ısısını ve kan akışını artır.',
  },
  {
    code: 'A',
    title: 'Kasları aktive et (2 dk)',
    detail: 'Bugün çalışacak bölgenin dengeleyici kaslarını uyandır (ör. kalça köprüsü, bant çekişi, kürek kemiği kontrolü).',
  },
  {
    code: 'M',
    title: 'Dinamik mobilite (2–3 dk)',
    detail: 'Eklemleri soğuk statik esnetme yerine kontrollü dinamik hareketlerle tam hareket açıklığına hazırla.',
  },
  {
    code: 'P',
    title: 'Kademeli ısınma setleri',
    detail: 'İlk ana harekette çalışma ağırlığının ~%50 ve ~%70’i ile 1–2 hafif ısınma seti yapıp ana setlere geç.',
  },
];

export const RIR_GUIDE = [
  {
    tag: '2–3 RIR',
    label: 'Kuvvet & Yeni Başlayan',
    detail: 'Set bitiminde temiz formla 2–3 tekrar daha yapabilecek pay bırak (düşük eklem ve sinir sistemi yıpranması).',
  },
  {
    tag: '0–2 RIR',
    label: 'Kas Gelişimi',
    detail: 'Formu bozmadan tükenişe yakın çalış (Robinson et al. 2024: tükenişe yakınlık kas gelişimini artırır).',
  },
] as const;

export function suggestDoubleProgression(options: {
  previousWeight: number;
  previousReps: number;
  previousSeconds: number | null;
  targetReps: number;
  targetDurationSeconds: number | null;
}): string | null {
  if (options.targetDurationSeconds) {
    if ((options.previousSeconds ?? 0) >= options.targetDurationSeconds) {
      return `Önceki antrenmanda ${options.targetDurationSeconds} sn hedefine ulaştın. Formun temizse +5 sn eklemeyi veya hafif yük artırmayı deneyebilirsin.`;
    }
    return null;
  }

  if (options.previousReps >= options.targetReps) {
    if (options.previousWeight > 0) {
      const increment = options.previousWeight >= 40 ? '2,5' : '1,25';
      return `Önceki antrenmanda hedef tekrara (${options.targetReps}) ulaştın. Çift ilerleme: formun temizse +${increment} kg veya +1 tekrar dene.`;
    }
    return `Önceki antrenmanda hedef tekrara (${options.targetReps}) ulaştın. Formun temizse +1–2 tekrar veya daha yavaş tempo dene.`;
  }

  return `Önceki performans: ${options.previousReps} tekrar. Aynı ağırlıkta tekniği koruyarak ${options.targetReps} tekrara yaklaşmayı hedefle.`;
}

export const SCIENCE_REFERENCES = [
  {
    source: 'PELLAND ET AL. (2025/2026) · SPORTS MEDICINE',
    title: 'Haftalık set hacmi ve kesirli sayım (67 çalışma)',
    summary: 'Birincil kaslara 1,0, bileşik hareketlerde ikincil kaslara 0,5 set sayımı gerçek kas gelişimini ve kuvveti en iyi öngörür. Hacim arttıkça azalan verim görülür.',
  },
  {
    source: 'BAZ-VALLE ET AL. (2022) · JOURNAL OF HUMAN KINETICS',
    title: 'Kas grubu başına haftada 12–20 set aralığı',
    summary: 'Antrenmanlı bireylerde çoğu büyük kas grubu için haftalık 12–20 zorlu çalışma seti verimli bölgedir; 20 setin üzeri yorgunluğu hızla artırır.',
  },
  {
    source: 'ROBINSON & REFALO ET AL. (2024) · SPORTS MEDICINE',
    title: 'Tükenişe yakınlık (RIR) — Kuvvet vs. Kas gelişimi',
    summary: 'Kas gelişimi tükenişe yaklaştıkça (0–2 RIR) artar; kuvvet artışı ise her sette tükenişe gitmeden (2–3 RIR) daha az yorgunlukla elde edilebilir.',
  },
  {
    source: 'SINGER, REFALO & SCHOENFELD (2024) · FRONTIERS IN SPORTS',
    title: 'Set arası dinlenme süreleri',
    summary: '60–90 saniyenin üzerindeki dinlenme süreleri (özellikle bileşik hareketlerde 2–3 dk) toplam set performansını ve kas gelişimini korur.',
  },
  {
    source: 'WHO (DSÖ) · ACSM · JEFFREYS RAMP PROTOKOLÜ',
    title: 'Sağlık sıklığı, dinamik ısınma ve deload haftası',
    summary: 'Haftada en az 2 gün büyük kas grupları çalışılmalı; soğuk statik esneme yerine RAMP dinamik ısınma yapılmalı ve 4–8 haftada bir hafifletme (deload) haftası planlanmalıdır.',
  },
] as const;
