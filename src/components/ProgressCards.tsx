import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import {
  classifyWeeklyVolume,
  suggestDoubleProgression,
  volumeZoneMeta,
} from '@/data/fitnessScience';
import { setLabels } from '@/db/database';
import { useSQLiteContext } from '@/db/provider';
import { previousSets, weeklySets, type PreviousSet } from '@/db/trainingInsights';
import { colors, radius } from '@/theme';

function setValue(set: PreviousSet) {
  const load = String(set.weight).replace('.', ',') + ' kg';
  if (set.seconds) return (set.weight ? load + ' · ' : '') + set.seconds + ' sn';
  return load + ' × ' + set.reps + ' tekrar';
}

const formatSets = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1).replace('.', ',');

export function PreviousPerformance({
  id,
  sessionId,
  number,
  targetReps,
  targetDurationSeconds,
}: {
  id: string;
  sessionId: string;
  number: number;
  targetReps?: number;
  targetDurationSeconds?: number | null;
}) {
  const db = useSQLiteContext();
  const [rows, setRows] = useState<PreviousSet[] | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void previousSets(db, sessionId, id)
        .then((data) => {
          if (active) {
            setRows(data);
            setFailed(false);
          }
        })
        .catch(() => {
          if (active) setFailed(true);
        });
      return () => {
        active = false;
      };
    }, [db, id, sessionId]),
  );

  const prior = rows?.find((row) => row.number === number);
  const workingRows = rows?.filter((row) => row.kind !== 'warmup') ?? [];
  const referenceSet = prior && prior.kind !== 'warmup' ? prior : workingRows[0];
  const progressionTip =
    referenceSet && (targetReps || targetDurationSeconds)
      ? suggestDoubleProgression({
          previousWeight: referenceSet.weight,
          previousReps: referenceSet.reps,
          previousSeconds: referenceSet.seconds,
          targetReps: targetReps ?? 10,
          targetDurationSeconds: targetDurationSeconds ?? null,
        })
      : null;

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Önceki performans</Text>
      {failed ? (
        <Text style={styles.hint}>Önceki setler yüklenemedi.</Text>
      ) : !rows ? (
        <Text style={styles.hint}>Geçmiş yükleniyor…</Text>
      ) : !rows.length ? (
        <Text style={styles.hint}>Bu hareket için tamamlanmış antrenman yok. İlk antrenmanda tekniği oturtacak, 2–3 tekrar yedek bırakan bir ağırlık seç.</Text>
      ) : (
        <>
          <Text style={styles.hint}>Son tamamlama · {new Date(rows[0].date).toLocaleDateString('tr-TR')}</Text>
          <Text accessibilityLiveRegion="polite" style={styles.value}>
            {prior ? `${number}. set · ${setValue(prior)}` : 'Önceki antrenmanda bu set yok.'}
          </Text>
          {prior ? <Text style={styles.hint}>{setLabels[prior.kind]}{prior.extra ? ' · Ek set' : ''}</Text> : null}
          {progressionTip ? (
            <View style={styles.tipBox}>
              <Text style={styles.tipTitle}>✦ ÇİFT İLERLEME ÖNERİSİ</Text>
              <Text style={styles.tipText}>{progressionTip}</Text>
            </View>
          ) : null}
          {rows
            .filter((r) => r !== prior)
            .map((r, index) => (
              <Text key={index} style={styles.hint}>
                {`${r.number}. set · ${setValue(r)} · ${setLabels[r.kind]}${r.extra ? ' · Ek set' : ''}`}
              </Text>
            ))}
        </>
      )}
    </View>
  );
}

const shortDate = (date: Date) => date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });

export function WeeklyProgress({ selected }: { selected: string }) {
  const db = useSQLiteContext();
  const [data, setData] = useState<Awaited<ReturnType<typeof weeklySets>> | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void weeklySets(db, selected)
        .then((result) => {
          if (active) {
            setData(result);
            setFailed(false);
          }
        })
        .catch(() => {
          if (active) setFailed(true);
        });
      return () => {
        active = false;
      };
    }, [db, selected]),
  );

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Haftalık bilimsel özet</Text>
      <Text style={styles.hint}>
        Pazartesiden seçilen güne kadar tamamlanan antrenmanlar. Normal ve drop setleri sayılır; birincil kaslar 1,0, bileşik ikincil kaslar 0,5 set olarak hesaplanır (Pelland et al. 2025).
      </Text>
      {failed ? (
        <Text style={styles.hint}>Haftalık kayıtlar yüklenemedi.</Text>
      ) : !data ? (
        <Text style={styles.hint}>Haftalar yükleniyor…</Text>
      ) : (
        <>
          <View style={styles.whoBox}>
            <View style={styles.whoHead}>
              <Text style={styles.whoTitle}>WHO / ACSM haftalık kuvvet hedefi</Text>
              <Text style={data.whoActiveDays >= 2 ? styles.whoOk : styles.whoPending}>
                {data.whoActiveDays} / 2+ gün {data.whoActiveDays >= 2 ? '✓' : ''}
              </Text>
            </View>
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  {
                    backgroundColor: data.whoActiveDays >= 2 ? colors.accent : '#8CD7F7',
                    width: `${Math.min(100, Math.round((data.whoActiveDays / 2) * 100))}%`,
                  },
                ]}
              />
            </View>
            <Text style={styles.whoSub}>
              {data.whoActiveDays >= 2
                ? 'Haftalık temel sağlık ve kas koruma hedefini karşıladın.'
                : 'Dünya Sağlık Örgütü haftada en az 2 gün kuvvet antrenmanı önerir.'}
            </Text>
          </View>

          {data.volumeSpikePercent >= 35 ? (
            <View style={styles.warningBox}>
              <Text style={styles.warningTitle}>⚠ Ani hacim artışı (+%{data.volumeSpikePercent})</Text>
              <Text style={styles.warningBody}>
                Haftalık çalışma setin önceki haftaya göre hızlı yükseldi. Tendon ve eklem sağlığı için artışı kademeli tutman ve uyku/toparlanmaya dikkat etmen önerilir.
              </Text>
            </View>
          ) : null}

          {data.consecutiveWeeks >= 5 ? (
            <View style={styles.tipBox}>
              <Text style={styles.tipTitle}>✦ TOPARLANMA (DELOAD) HATIRLATMASI</Text>
              <Text style={styles.tipText}>
                Art arda {data.consecutiveWeeks} haftadır düzenli çalışıyorsun. Yorgunluk veya eklem sertliği hissediyorsan 1 hafta set sayını %30–50 azaltarak deload yapmak uzun vadeli gelişimi korur.
              </Text>
            </View>
          ) : null}

          {[1, 0].map((index) => {
            const range = data.ranges[index];
            const total = data.totals[index];
            return (
              <View key={index} style={styles.period}>
                <Text style={styles.hint}>
                  {index ? 'Seçilen hafta' : 'Önceki hafta'} · {shortDate(range.from)} – {shortDate(range.through)}
                </Text>
                <Text style={index ? styles.value : styles.label}>
                  {total.sets || total.warmups
                    ? `${total.sets} set${total.reps || !total.seconds ? ' · ' + total.reps + ' tekrar' : ''}${total.seconds ? ' · ' + total.seconds + ' sn' : ''}`
                    : 'Tamamlanmış antrenman yok.'}
                </Text>
                {total.warmups > 0 ? <Text style={styles.hint}>Ayrıca {total.warmups} ısınma seti</Text> : null}
              </View>
            );
          })}

          {data.groups.length > 0 ? (
            <>
              <Text accessibilityRole="header" style={styles.title}>Kas başına haftalık etkili set</Text>
              <Text style={styles.hint}>Hedef bölge: başlangıç 6–11 set · optimal hipertrofi 12–20 set · yüksek &gt;20 set.</Text>
              {data.groups.map(([label, [before, now]]) => {
                const zone = classifyWeeklyVolume(now);
                const meta = volumeZoneMeta(zone);
                return (
                  <View key={label} style={styles.line}>
                    <View style={styles.lineTop}>
                      <Text style={styles.label}>{label}</Text>
                      <Text style={[styles.zoneBadge, { color: meta.color }]}>
                        {formatSets(now)} set · {meta.label}
                      </Text>
                    </View>
                    <Text style={styles.subHint}>
                      {data.totals[0].sets || data.totals[0].warmups
                        ? `Önceki hafta · ${formatSets(before)} etkili set`
                        : 'Önceki hafta kaydı yok'}
                    </Text>
                  </View>
                );
              })}
            </>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, borderColor: colors.line, borderWidth: 1, gap: 10, padding: 16, marginTop: 10 },
  title: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  subHint: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  value: { color: colors.accent, fontSize: 16, fontWeight: '800' },
  label: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  period: { gap: 4, paddingVertical: 4 },
  line: { borderTopWidth: 1, borderColor: colors.line, paddingTop: 10, gap: 4 },
  lineTop: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' },
  zoneBadge: { fontSize: 12, fontWeight: '800' },
  whoBox: { backgroundColor: colors.dark, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, gap: 7, padding: 12 },
  whoHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  whoTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  whoOk: { color: colors.accent, fontSize: 12, fontWeight: '900' },
  whoPending: { color: '#8CD7F7', fontSize: 12, fontWeight: '900' },
  whoSub: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  barTrack: { backgroundColor: colors.soft, borderRadius: radius.pill, height: 7, overflow: 'hidden' },
  barFill: { borderRadius: radius.pill, height: 7 },
  tipBox: { backgroundColor: 'rgba(198, 243, 107, 0.1)', borderColor: 'rgba(198, 243, 107, 0.35)', borderRadius: radius.control, borderWidth: 1, gap: 4, padding: 11 },
  tipTitle: { color: colors.accent, fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  tipText: { color: colors.ink, fontSize: 12, lineHeight: 18 },
  warningBox: { backgroundColor: 'rgba(255, 185, 148, 0.12)', borderColor: 'rgba(255, 185, 148, 0.4)', borderRadius: radius.control, borderWidth: 1, gap: 4, padding: 11 },
  warningTitle: { color: '#FFB994', fontSize: 12, fontWeight: '900' },
  warningBody: { color: colors.muted, fontSize: 11, lineHeight: 17 },
});
