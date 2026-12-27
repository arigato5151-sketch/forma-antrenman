import { extras, groups, requirements, type Gear } from './requirements';
import catalog from '../../assets/catalog/exercises.json';
export { gear, prescription, type Gear } from './requirements';

export const goals = ['Genel kondisyon', 'Kuvvet', 'Kas gelişimi'];
export const levels = ['Başlangıç', 'Orta', 'İleri'];
export type Preferences = { goal: number; level: number; count: number; equipment: Gear[]; accessory?: boolean };

type Group = keyof typeof groups | 'Ek';
const library = new Map(catalog.map(e => [e.id, e]));
const ranks = ['beginner', 'intermediate', 'advanced'];

function reviewedChoices(group: Group) {
  if (group === 'Ek') {
    return Array.from(extras).flatMap(([id, rule]) => {
      const e = library.get(id);
      if (!e || e.category !== (rule.category ?? 'strength') || e.primaryMuscles.length !== rule.muscles.length ||
          !rule.muscles.every(m => e.primaryMuscles.includes(m))) return [];
      const required = requirements(e);
      return required ? [{ ...e, required }] : [];
    });
  }
  const rule = groups[group];
  return Object.values(rule.moves).flat().flatMap(id => {
    const e = library.get(id);
    if (!e || e.category !== 'strength' || !e.primaryMuscles.includes(rule.muscle)) return [];
    const required = requirements(e);
    return required ? [{ ...e, required }] : [];
  }).sort((a,b) => Number(!!b.required.length) - Number(!!a.required.length) || ranks.indexOf(b.difficulty) - ranks.indexOf(a.difficulty));
}

const pools = new Map((Object.keys(groups) as Group[]).map(key => [key, reviewedChoices(key)]));

pools.set('Ek', reviewedChoices('Ek'));

export function choices(group: Group, p: Preferences) {
  const allowed = ranks.slice(0, p.level + 1);
  return (pools.get(group) ?? []).filter(e =>
    allowed.includes(e.difficulty) && e.required.every(k => p.equipment.includes(k)));
}

export function generate(p: Preferences) {
  const all: Group[] = ['Diz', 'İtiş', 'Kalça', 'Çekiş', 'Merkez'];
  const missing = all.filter(group => !choices(group, p).length);
  const [reps, rest] = [[12, 60], [6, 120], [10, 90]][p.goal];
  const sets = 2 + Number(p.level > 0) + Number(p.level === 2 && p.goal !== 0);
  const days = Array.from({ length: p.count }, (_, i) => {
    const split = p.count >= 4 && i < 4;
    const upper = i % 2 === 0;
    const slots: Group[] = split ? (upper ? ['İtiş', 'Çekiş', 'Merkez'] : ['Diz', 'Kalça'])
      : upper ? all : ['Kalça', 'Çekiş', 'Diz', 'İtiş', 'Merkez'];
    const name = (i + 1) + '. gün · ' + (split ? (upper ? 'Üst vücut' : 'Alt vücut') : 'Tüm vücut');
    const items = slots.flatMap(group => {
      const pool = choices(group, p);
      const rotation = p.count >= 4 ? Math.floor(i / 2) : i;
      return pool.length ? [{ group, exerciseId: pool[rotation % pool.length].id, sets, reps, rest }] : [];
    });
    if (i === 0 && p.accessory && choices('Yardımcı', p).length) {
      items.push({ group: 'Yardımcı', exerciseId: 'scapular-pull-ups', sets, reps, rest });
    }
    return { name, items };
  });
  return { days, missing };
}

export type Draft = { id: string; name: string; prefs: Preferences; days: ReturnType<typeof generate>['days'] };
