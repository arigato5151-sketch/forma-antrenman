import { gear, requirements, type Gear } from './requirements';

function normalized(value: string) {
  return value.toLocaleLowerCase('en').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const muscleLabels: Record<string, string> = {
  'abdominals': 'Karın',
  'abs': 'Karın',
  'abductors': 'Kalça dışa açıcıları',
  'adductors': 'Kalça içe çekicileri',
  'anterior deltoid': 'Ön omuz',
  'biceps': 'Biseps',
  'biceps brachii': 'Biseps',
  'brachialis': 'Kol kası',
  'brachioradialis': 'Ön kol',
  'calves': 'Baldır',
  'chest': 'Göğüs',
  'deltoids': 'Omuz',
  'erector spinae': 'Bel kasları',
  'forearm extensors': 'Ön kol dış kasları',
  'forearm flexors': 'Ön kol iç kasları',
  'forearms': 'Ön kol',
  'gastrocnemius': 'Baldır (gastroknemius)',
  'glutes': 'Kalça',
  'gluteus maximus': 'Büyük kalça',
  'gluteus medius': 'Orta kalça',
  'hamstrings': 'Arka bacak',
  'hip flexors': 'Kalça fleksörleri',
  'infraspinatus teres minor': 'Rotator manşet',
  'iliopsoas': 'Kalça fleksörleri',
  'lateral deltoid': 'Yan omuz',
  'lats': 'Kanat kasları',
  'latissimus dorsi': 'Kanat kasları',
  'lower back': 'Bel',
  'obliquus externus abdominis': 'Yan karın',
  'obliques': 'Yan karın',
  'pectoralis major': 'Göğüs',
  'pectorals': 'Göğüs',
  'posterior deltoid': 'Arka omuz',
  'quadratus lumborum': 'Belin yan kasları',
  'quadriceps': 'Ön bacak',
  'quads': 'Ön bacak',
  'rectus abdominis': 'Düz karın kası',
  'rhomboids': 'Kürek kemiği çevresi',
  'serratus anterior': 'Ön testere kası',
  'supraspinatus': 'Kürek üstü kası',
  'tibialis anterior': 'Ön kaval kası',
  'shoulders': 'Omuz',
  'soleus': 'Baldır (soleus)',
  'traps': 'Trapez',
  'trapezius': 'Trapez',
  'transverse abdominis': 'Derin karın kası',
  'triceps': 'Triseps',
  'triceps brachii': 'Triseps',
  'upper back': 'Üst sırt',
};

const equipmentLabels: Record<string, string> = {
  'ab crunch machine': 'Karın makinesi',
  'chest fly machine': 'Göğüs açış makinesi',
  'chest press machine': 'Göğüs presi makinesi',
  'hip abduction machine': 'Kalça dışa açış makinesi',
  'leg extension': 'Diz açma makinesi',
  'pec deck': 'Dirsek destekli göğüs makinesi',
  'rower': 'Kürek makinesi',
  'standing calf raise machine': 'Ayakta baldır makinesi',
  'ab wheel': 'Karın tekerleği',
  'assisted pullup machine': 'Destekli barfiks makinesi',
  'back extension machine': 'Bel makinesi',
  'barbell': 'Halter',
  'battle rope': 'Savaş ipi',
  'bench': 'Sehpa',
  'bicep curl machine': 'Biseps makinesi',
  'bodyweight': 'Vücut ağırlığı',
  'bosu ball': 'BOSU topu',
  'cable': 'Kablo',
  'dip machine': 'Aşağı itiş makinesi',
  'dip station': 'Paralel bar istasyonu',
  'donkey calf raise machine': 'Baldır makinesi',
  'dumbbell': 'Dambıl',
  'ez bar': 'Z bar',
  'flat bench': 'Düz sehpa',
  'glute ham developer': 'Kalça ve arka bacak sehpası',
  'gym mat': 'Antrenman matı',
  'hack squat': 'Eğimli çömelme makinesi',
  'hip adduction machine': 'Kalça içe çekiş makinesi',
  'hip thrust machine': 'Kalça itiş makinesi',
  'incline bench': 'Eğimli sehpa',
  'kettlebell': 'Kulplu ağırlık',
  'lat pulldown machine': 'Üstten çekiş makinesi',
  'leg curl': 'Bacak bükme makinesi',
  'leg press': 'Bacak presi makinesi',
  'leverage machine': 'Ağırlık makinesi',
  'loop band': 'Halka direnç bandı',
  'machine': 'Makine',
  'medicine ball': 'Sağlık topu',
  'none (bodyweight exercise)': 'Vücut ağırlığı',
  'plate loaded dip machine': 'Plaka yüklü aşağı itiş makinesi',
  'plate loaded lateral raise machine': 'Plaka yüklü yana açış makinesi',
  'plates': 'Ağırlık plakaları',
  'plyo box': 'Pliometrik kutu',
  'preacher curl machine': 'Kol bükme sehpası',
  'pull up bar': 'Barfiks barı',
  'resistance band': 'Direnç bandı',
  'resistance bands': 'Direnç bandı',
  'reverse fly machine': 'Ters açış makinesi',
  'rings': 'Halka',
  'seated calf raise machine': 'Oturarak baldır makinesi',
  'seated row machine': 'Oturarak kürek makinesi',
  'shoulder press machine': 'Omuz pres makinesi',
  'shrug machine': 'Omuz silkme makinesi',
  'ski erg': 'Kayak ergometresi',
  'slam ball': 'Yere vuruş topu',
  'sled': 'Antrenman kızağı',
  'smith machine': 'Smith makinesi',
  'stability ball': 'Denge topu',
  'suspension': 'Askı sistemi',
  'suspension trainer': 'Askı sistemi',
  'swiss ball': 'Pilates topu',
  'sz bar': 'Z bar',
  'trap bar': 'Altıgen bar',
  'tricep extension machine': 'Triseps makinesi',
  'wrist roller': 'Bilek sarma aparatı',
};

const categoryLabels: Record<string, string> = {
  'arms': 'Kollar',
  'back': 'Sırt',
  'calves': 'Baldır',
  'cardio': 'Kardiyo',
  'chest': 'Göğüs',
  'legs': 'Bacaklar',
  'olympic': 'Olimpik kaldırış',
  'olympic weightlifting': 'Olimpik kaldırış',
  'plyometrics': 'Patlayıcı güç',
  'shoulders': 'Omuzlar',
  'strength': 'Kuvvet',
  'stretching': 'Esneme',
  'strongman': 'Güç antrenmanı',
};

const bodyPartLabels: Record<string, string> = {
  'arms': 'Kollar',
  'back': 'Sırt',
  'chest': 'Göğüs',
  'core': 'Merkez bölge',
  'full body': 'Tüm vücut',
  'lower arms': 'Ön kol',
  'upper arms': 'Üst kol',
  'lower legs': 'Alt bacak',
  'shoulders': 'Omuzlar',
  'upper legs': 'Bacaklar',
};

function prettify(value: string) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toLocaleUpperCase('tr-TR'));
}

export function muscleLabel(value: string) {
  return muscleLabels[normalized(value)] ?? prettify(value);
}

export function equipmentLabel(value: string) {
  return equipmentLabels[normalized(value)] ?? prettify(value);
}

export function categoryLabel(value: string) {
  return categoryLabels[normalized(value)] ?? prettify(value);
}

export function bodyPartLabel(value: string) {
  return bodyPartLabels[normalized(value)] ?? prettify(value);
}

export function difficultyLabel(value: string) {
  const labels: Record<string, string> = {
    advanced: 'İleri seviye',
    beginner: 'Başlangıç',
    intermediate: 'Orta seviye',
  };
  return labels[normalized(value)] ?? prettify(value);
}

export const equipmentFilters = ['bodyweight', 'leg_curl', ...Object.keys(gear).sort((a,b) =>
  gear[a as Gear].localeCompare(gear[b as Gear], 'tr'))];

export function filterLabel(key: string) {
  return key in gear ? gear[key as Gear] : equipmentLabel(key);
}

export function matchesEquipment(e: { id: string; equipment: string[] }, key: string) {
  const required = requirements(e);
  if (!required) return false;
  if (key === 'bodyweight') return required.length === 0;
  if (key === 'leg_curl') return required.includes('prone_curl') || required.includes('sitting_curl');
  if (key === 'glute_ham_developer') return required.includes('nordic');
  return required.includes(key as Gear);
}

export function muscleSummary(e: { primaryMuscles: string[]; secondaryMuscles: string[] }) {
  const main = e.primaryMuscles.map(muscleLabel).join(', ');
  const other = e.secondaryMuscles.map(muscleLabel).join(', ');
  return 'Birincil · ' + main + (other ? '\nİkincil · ' + other : '');
}

export function equipmentSummary(exercise: { id: string; equipment: string[] }) {
  const required = requirements(exercise);
  if (required) return required.map(key => gear[key]).join(' + ') || 'Vücut ağırlığı';
  const tags = exercise.equipment.map(equipmentLabel).join(', ');
  return tags ? 'Katalog etiketi · ' + tags + ' · Tam liste doğrulanmadı'
    : 'Ekipman gereksinimi doğrulanmadı';
}
