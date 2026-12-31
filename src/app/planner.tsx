import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { difficultyLabel, equipmentSummary, muscleLabel, muscleSummary } from '@/data/labels';
import { bilingualExerciseName, englishExerciseName, exerciseName } from '@/data/localization';
import { choices, gear, generate, prescription, goals, levels, type Draft, type Gear, type Preferences } from '@/data/planner';
import { saveDraft, useSQLiteContext } from '@/db/provider';
import { colors, radius } from '@/theme';

const sections: Record<string, Gear[]> = {
  'Serbest ağırlıklar': ['dumbbell','barbell','plates','trap_bar','landmine','kettlebell','second_kb',
    'ez_bar', 'round', 'heel', 'hex_pair', 'plate_pair', 'dip_belt'],
  'Sehpa, raf ve yükseltiler': ['flat_bench','incline','decline','high_bench','rack','step','plyo_box','platform','blocks','wall',
    'low_hooks', 'pins', 'fixed_grip', 'pad', 'mat', 'feet'],
  'Bant, askı ve barlar': ['resistance_band','mini_loop','loop_band','low_anchor','suspension_trainer','pull_up_bar','rings','dip_station',
    'assist_band', 'ankle_loop', 'knee_anchor', 'neutral', 'clearance', 'straight_dip', 'high_step'],
  'Toplar ve karın ekipmanı': ['bosu_ball','stability_ball','slam_ball','ab_wheel','chair'],
  'Kablo istasyonları ve aparatlar': ['cable','rope','ankle','twin_cable','lat_pulldown_machine','row_station','wide_bar','v_bar','single_handle',
    'angled', 'short_bar', 'parallel'],
  'Ek hareket ekipmanları': ['preacher', 'upright', 'nordic', 'hip_adduction_machine', 'prone_curl', 'sitting_curl', 'back_extension_machine', 'bicep_curl_machine', 'standing_calf_raise_machine', 'hip_abduction_machine', 'preacher_curl_machine', 'reverse_fly_machine', 'shoulder_press_machine', 'tricep_extension_machine', 'donkey_calf_raise_machine', 'plate_loaded_lateral_raise_machine', 'plate_loaded_dip_machine', 'shrug_machine', 'seated_calf_raise_machine', 'stack_dip', 'independent_press', 'independent_raise', 'foot_straps', 'wrist_roller',
    'hyper', 'calf_support', 'medicine_ball', 'throw_wall'],
  'Kardiyo, denge ve kaldırış': ['battle_rope', 'rope_anchor', 'rower', 'ski_erg', 'balance_rail', 'lifting_floor', 'second_pair'],
  'Makineler': ['smith_machine','seated_row_machine','chest_press_machine','ab_crunch_machine','leg_extension',
    'leg_press','horizontal_press','hack_squat','dip_machine','assisted_pullup_machine',
    'chest_fly_machine', 'pec_deck', 'sled', 't_row', 'hip_thrust_machine'],
};

const equipmentPresets: { id: string; label: string; description: string; gear: Gear[] }[] = [
  {
    id: 'bodyweight',
    label: 'Ekipmansız',
    description: 'Sadece vücut ağırlığı',
    gear: [],
  },
  {
    id: 'home_db',
    label: 'Evde Dambıl + Sehpa',
    description: 'Dambıl, düz/eğimli sehpa ve mat',
    gear: ['dumbbell', 'flat_bench', 'incline', 'mat'],
  },
  {
    id: 'band_bar',
    label: 'Bant + Barfiks',
    description: 'Direnç bandı, mini bant ve barfiks barı',
    gear: ['resistance_band', 'loop_band', 'pull_up_bar', 'mat'],
  },
  {
    id: 'full_gym',
    label: 'Tam Spor Salonu',
    description: 'Serbest ağırlık, kablo ve temel makineler',
    gear: [
      'dumbbell', 'barbell', 'plates', 'ez_bar', 'flat_bench', 'incline', 'rack',
      'cable', 'rope', 'lat_pulldown_machine', 'row_station', 'wide_bar', 'v_bar', 'single_handle',
      'pull_up_bar', 'dip_station', 'leg_press', 'leg_extension', 'seated_row_machine',
      'chest_press_machine', 'smith_machine', 'mat',
    ],
  },
];

function Button({ text, label, active, disabled, onPress }: {
  text: string; label?: string; active?: boolean; disabled?: boolean; onPress: () => void;
}) {
  return <Pressable accessibilityLabel={label ?? text} accessibilityRole="button"
    accessibilityState={{ selected: active, disabled }} disabled={disabled} onPress={onPress}
    style={[s.button, active && s.active, disabled && { opacity: 0.45 }]}>
    <Text style={[s.bold, active && { color: colors.background }]}>{text}</Text>
  </Pressable>;
}

type Item = Draft['days'][number]['items'][number];
const fields = (timed: boolean) => [
  ['sets', 'Set', 1, 10, 1], ['reps', timed ? 'Süre (sn)' : 'Tekrar', timed ? 5 : 1, timed ? 3600 : 30, timed ? 5 : 1], ['rest', 'Dinlenme (sn)', 15, 300, 15],
] as const;

export default function Planner() {
  const db = useSQLiteContext();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [prefs, setPrefs] = useState<Preferences>({ goal: 0, level: 0, count: 3, equipment: [] });
  const [draft, setDraft] = useState<Draft>();
  const [showDetailedGear, setShowDetailedGear] = useState(false);
  const { goal, level, count, equipment } = prefs;
  const generated = useMemo(() => generate(prefs), [prefs]);
  const missing = draft ? generated.missing : [];
  const [picker, setPicker] = useState<number>();
  const [query, setQuery] = useState('');
  const available = useMemo(() => choices('Ek', prefs), [prefs]);
  const groupPools = useMemo(() => {
    const map = new Map<string, ReturnType<typeof choices>>();
    if (!draft) return map;
    for (const day of draft.days) {
      for (const item of day.items) {
        if (item.group !== 'Ek' && !map.has(item.group)) {
          map.set(item.group, choices(item.group, prefs));
        }
      }
    }
    return map;
  }, [draft, prefs]);
  function toggleExtra(i: number, exerciseId: string) {
    setDraft(old => old && ({ ...old, days: old.days.map((day, index) => {
      if (index !== i) return day;
      if (day.items.some(item => item.exerciseId === exerciseId)) {
        return { ...day, items: day.items.filter(item => item.exerciseId !== exerciseId) };
      }
      const defaults = generate(old.prefs).days[i].items[0];
      const rule = prescription(exerciseId);
      const item: Item = { ...defaults, group: 'Ek', exerciseId,
        ...(rule && { sets: rule.sets, reps: rule.amount, rest: rule.rest }) };
      return { ...day, items: [...day.items, item].sort((a,b) =>
        (prescription(a.exerciseId)?.phase ?? 2) - (prescription(b.exerciseId)?.phase ?? 2)) };
    }) }));
    setPicker(undefined);
  }
  function preview() {
    setPicker(undefined);
    setError('');
    setDraft({ id: 'plan-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
      prefs, name: goals[goal] + ' · ' + count + ' gün', days: generate(prefs).days });
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function edit(i: number, j: number, patch: Partial<Item>) {
    setDraft(old => old && ({ ...old, days: old.days.map((day, index) => index !== i ? day : {
      ...day, items: day.items.map((item, k) => k === j ? { ...item, ...patch } : item),
    }) }));
  }
  async function save() {
    if (!draft || lock.current || !draft.name.trim()) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await saveDraft(db, draft);
      router.replace({ pathname: '/program/[id]', params: { id: draft.id } });
    } catch {
      setError('Kayıt doğrulanamadı. Yeniden denemeden önce Programlarım listesini kontrol et.');
      lock.current = false;
      setBusy(false);
    }
  }
  function options(key: 'goal' | 'level' | 'count', labels: string[]) {
    return <View style={s.row}>{labels.map((text, i) => {
      const value = key === 'count' ? i + 1 : i;
      return <Button key={text} text={text} active={prefs[key] === value}
        onPress={() => setPrefs({ ...prefs, [key]: value })} />;
    })}</View>;
  }
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
      <View style={s.row}>
        <Button text="‹ Programlar" disabled={busy} onPress={() => router.replace('/programs')} />
        {draft && <Button text="Taslağı bırak ve ayarla" disabled={busy} onPress={() => setDraft(undefined)} />}
      </View>
      <Text accessibilityRole="header" style={s.title}>{draft ? 'Haftalık taslak' : 'Bana program hazırla'}</Text>
      {!draft ? <>
        <Text style={s.info}>Bu cihazda kurallarla oluşturulan bir başlangıç planı. Ana hareketlerde hedef tekrar ve dinlenmeyi, seviye set sayısını ve zorluk sınırını belirler. Ek hareketlerde kategoriye göre düzenlenebilir hedefler kullanılır.</Text>
        <Text style={s.heading}>Hedef</Text>{options('goal', goals)}
        <Text style={s.heading}>Seviye</Text>{options('level', levels)}
        <Text style={s.heading}>Haftada kaç gün?</Text>{options('count', ['1 gün','2 gün','3 gün','4 gün','5 gün'])}
        <Text style={s.heading}>Mevcut ekipman</Text>
        <Text style={s.info}>Hızlı bir ortam profili seç veya aşağıdaki açılır bölümden ekipmanları tek tek özelleştir.</Text>
        <View style={s.row}>
          {equipmentPresets.map((preset) => {
            const matches =
              preset.gear.length === equipment.length &&
              preset.gear.every((item) => equipment.includes(item));
            return (
              <Button
                key={preset.id}
                text={preset.label}
                label={`${preset.label}: ${preset.description}`}
                active={matches}
                onPress={() =>
                  setPrefs({
                    ...prefs,
                    accessory: preset.gear.includes('pull_up_bar') ? prefs.accessory : false,
                    equipment: [...preset.gear],
                  })
                }
              />
            );
          })}
        </View>
        <Button
          text={showDetailedGear ? `▴ Detaylı ekipman seçimini gizle (${equipment.length} seçili)` : `▾ Detaylı ekipman seç (${equipment.length} seçili)`}
          active={false}
          onPress={() => setShowDetailedGear((prev) => !prev)}
        />
        {showDetailedGear ? (
          <>
            <Text style={s.info}>Vücut ağırlığı her zaman dahil. Ekipmansız çalışmak için hiçbirini seçme. Yalnızca kontrol edilmiş hareketler kullanılır. Raf, sehpa ve ip aparatını ayrıca seç. İstasyon ve uygun tutacağı ayrı ayrı seç. Çift kettlebell için iki seçeneği de işaretle.</Text>
            {Object.entries(sections).map(([title, keys]) => <View key={title} style={s.day}>
              <Text style={s.bold}>{title} · {keys.filter(k => equipment.includes(k)).length} seçili</Text>
              <View style={s.row}>{keys.map(key => {
              const active = equipment.includes(key);
              return <Button key={key} text={gear[key]} active={active} onPress={() => setPrefs({ ...prefs,
                accessory: key === 'pull_up_bar' && active ? false : prefs.accessory,
                equipment: active ? equipment.filter(k => k !== key) : [...equipment, key] })} />;
              })}</View>
            </View>)}
          </>
        ) : null}
        {equipment.includes('pull_up_bar') && <>
          <Button text="Kürek kemiği barfiksi ekle" active={!!prefs.accessory}
            onPress={() => setPrefs({ ...prefs, accessory: !prefs.accessory })} />
          <Text style={s.info}>İlk güne isteğe bağlı yardımcı hareket ekler. Tam çekişin yerini tutmaz.</Text>
        </>}
        <Text style={s.info}>1–3 gün tüm vücut, 4 gün üst ve alt vücut dönüşümlü. Beşinci gün tüm vücut.</Text>
        <Button text="Taslağı göster" active onPress={preview} />
      </> : <>
        <Text style={s.info}>{levels[level]} · {goals[goal]} · {count} gün · {['Vücut ağırlığı', ...equipment.map(k => gear[k])].join(', ')}</Text>
        <Text style={s.info}>Henüz kaydedilmedi. Sayfadan çıkınca veya yenileyince taslak silinir.</Text>
        {!!missing.length && <Text accessibilityRole="alert" style={s.warning}>
          Eksik grup · {missing.join(', ')}. Bu seviye ve ekipmanla yeterli eşleşme yok. {missing.includes('Çekiş') ? 'Çekiş için sabitlenmiş direnç bandı veya kurulu askı sistemi kullanabiliyorsan tercihlerine ekle.' : ''}
        </Text>}
        <Text style={s.bold}>Program adı</Text>
        <TextInput style={[s.button,s.bold]} accessibilityLabel="Taslak adı" editable={!busy} maxLength={80}
          value={draft.name} onChangeText={name => setDraft({ ...draft, name })} />
        {draft.days.map((day,i) => <View key={day.name} style={s.day}>
          <Text accessibilityRole="header" style={s.heading}>{day.name}</Text>
          {day.items.map((item,j) => {
            const pool = item.group === 'Ek' ? available : (groupPools.get(item.group) ?? []);
            const index = pool.findIndex(e => e.id === item.exerciseId);
            const e = pool[index];
            const name = exerciseName(e);
            const englishName = englishExerciseName(e);
            const rule = prescription(e.id);
            const context = day.name + ' ' + item.group + (item.group === 'Ek' ? ' ' + name : '');
            return <View key={item.exerciseId} style={s.card}>
              <Text style={s.info}>{item.group} · {muscleSummary(e)}</Text>
              <Text style={s.heading}>{name}</Text>
              {englishName ? <Text style={s.englishName}>{englishName}</Text> : null}
              <Text style={s.info}>{difficultyLabel(e.difficulty)} · {equipmentSummary(e)}</Text>
              {item.group === 'Ek' && <Button text="Ek hareketi kaldır" label={context + ' kaldır'}
                disabled={busy} onPress={() => toggleExtra(i, e.id)} />}
              {item.group !== 'Ek' && pool.length > 1 && <Button text="Hareketi değiştir" label={context + ' hareketini değiştir'}
                disabled={busy} onPress={() => edit(i,j,{ exerciseId: pool[(index + 1) % pool.length].id })} />}
              {rule && <Text style={s.info}>{rule.label} · Düzenlenebilir başlangıç hedefi. {rule.timed ? 'Her set saniye ile ölçülür.' : 'Hedef her set için tekrar sayısıdır.'}</Text>}
              {fields(!!rule?.timed).map(([key,title,min,max,step]) => <View key={key} style={s.row}>
                <Text accessibilityLiveRegion="polite" style={[s.bold,{ flex: 1 }]}>{title} · {item[key]}</Text>
                <Button text="−" label={context + ' ' + title + ' azalt'} disabled={busy || item[key] <= min}
                  onPress={() => edit(i,j,{ [key]: item[key] - step })} />
                <Button text="+" label={context + ' ' + title + ' artır'} disabled={busy || item[key] >= max}
                  onPress={() => edit(i,j,{ [key]: item[key] + step })} />
              </View>)}
            </View>;
          })}
          <Button text={picker === i ? 'Seçimi kapat' : 'Ek hareket seç'}
            label={day.name + (picker === i ? ' seçimi kapat' : ' ek hareket seç')}
            disabled={busy} onPress={() => { setQuery(''); setPicker(picker === i ? undefined : i); }} />
          {picker === i && <View style={s.card}>
            <Text style={s.info}>Seviyene ve ekipmanına uygun ek hareketler. Ana grupların yerini tutmaz. Taslakta önce dinamik esneme, ardından teknik ve patlayıcı hareketler, kuvvet çalışması ve son olarak kardiyo sıralanır. Kardiyo, dinamik esneme, süreli tutuş, patlayıcı hareket veya olimpik kaldırış arayabilirsin.</Text>
            <TextInput style={[s.button, s.bold]} accessibilityLabel="Ek hareket veya kas ara"
              placeholder="Hareket veya kas ara" placeholderTextColor={colors.muted}
              value={query} onChangeText={setQuery} />
            {(() => {
              const matches = available.filter(e => !day.items.some(item => item.exerciseId === e.id) &&
                [exerciseName(e), e.name, prescription(e.id)?.label ?? '', ...e.primaryMuscles.map(muscleLabel)].some(value =>
                  value.toLocaleLowerCase('tr').includes(query.trim().toLocaleLowerCase('tr'))));
              return matches.length ? matches.map(e => <Button key={e.id} disabled={busy}
                text={bilingualExerciseName(e) + ' · ' + (prescription(e.id) ? prescription(e.id)?.label + ' · ' : '') + e.primaryMuscles.map(muscleLabel).join(', ') + ' · ' + equipmentSummary(e)}
                label={exerciseName(e) + ' ekle · ' + equipmentSummary(e)}
                onPress={() => toggleExtra(i, e.id)} />)
                : <Text accessibilityLiveRegion="polite" style={s.info}>Eklenebilecek eşleşme yok.</Text>;
            })()}
          </View>}
        </View>)}
        {!!error && <Text accessibilityRole="alert" style={s.warning}>{error}</Text>}
        {!draft.name.trim() && <Text style={s.warning}>Program adı gir.</Text>}
        <Button text={busy ? 'Kaydediliyor…' : missing.length ? 'Eksik taslağı kaydet' : 'Taslağı kaydet'}
          active disabled={busy || !draft.name.trim() || draft.days.some(day => !day.items.length)} onPress={save} />
      </>}
    </ScrollView>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 18, gap: 14, paddingBottom: 48 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  title: { color: colors.ink, fontSize: 26, fontWeight: '900' },
  heading: { color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 4 },
  englishName: { color: colors.muted, fontSize: 13, fontWeight: '600', marginTop: -4 },
  bold: { color: colors.ink, fontWeight: '700' },
  info: { color: colors.muted, lineHeight: 21 },
  warning: { color: '#ffb994', lineHeight: 22 },
  day: { gap: 10 },
  card: { padding: 14, borderRadius: radius.card, backgroundColor: colors.surface, gap: 8 },
  button: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center',
    borderRadius: radius.control, padding: 12, backgroundColor: colors.soft, maxWidth: '100%' },
  active: { backgroundColor: colors.accent },
});
