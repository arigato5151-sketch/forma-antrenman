import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  analyzeProgramScience,
  volumeZoneMeta,
} from '@/data/fitnessScience';
import type { PlannedExercise } from '@/db/database';
import { colors, radius } from '@/theme';

type Props = {
  days: { name: string; exercises: PlannedExercise[] }[];
};

const formatSets = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1).replace('.', ',');

export function ProgramScienceCard({ days }: Props) {
  const report = useMemo(() => analyzeProgramScience(days), [days]);
  const [showMuscles, setShowMuscles] = useState(false);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>BİLİMSEL PROGRAM ANALİZİ</Text>
          <Text style={styles.title}>Sağlık, denge ve haftalık hacim</Text>
        </View>
        <View style={styles.totalPill}>
          <Text style={styles.totalPillText}>{report.totalWorkingSets} set/hafta</Text>
        </View>
      </View>

      {report.totalWorkingSets > 0 ? (
        <View style={styles.metricsRow}>
          <View style={styles.metricBox}>
            <Text style={styles.metricValue}>{report.dayCount}</Text>
            <Text style={styles.metricLabel}>aktif gün (WHO ≥2)</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricValue}>
              {report.pushSets} / {report.pullSets}
            </Text>
            <Text style={styles.metricLabel}>itiş / çekiş set</Text>
          </View>
          <View style={styles.metricBox}>
            <Text style={styles.metricValue}>{report.lowerSets}</Text>
            <Text style={styles.metricLabel}>alt vücut set</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.alerts}>
        {report.alerts.map((alert, index) => (
          <View
            key={`${alert.title}-${index}`}
            style={[
              styles.alertBox,
              alert.kind === 'ok'
                ? styles.alertOk
                : alert.kind === 'warning'
                  ? styles.alertWarning
                  : styles.alertInfo,
            ]}
          >
            <Text
              style={[
                styles.alertTitle,
                alert.kind === 'ok'
                  ? styles.alertTitleOk
                  : alert.kind === 'warning'
                    ? styles.alertTitleWarning
                    : styles.alertTitleInfo,
              ]}
            >
              {alert.kind === 'ok' ? '✓ ' : alert.kind === 'warning' ? '⚠ ' : 'ℹ '}
              {alert.title}
            </Text>
            <Text style={styles.alertBody}>{alert.body}</Text>
          </View>
        ))}
      </View>

      {report.muscleStats.length > 0 ? (
        <>
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowMuscles((prev) => !prev)}
            style={styles.toggleRow}
          >
            <Text style={styles.toggleText}>
              {showMuscles
                ? '▴ Kas grubu dağılımını gizle'
                : `▾ Kas grubu hacmini gör (${report.muscleStats.length} kas · kesirli sayım)`}
            </Text>
          </Pressable>

          {showMuscles ? (
            <View style={styles.muscleList}>
              <Text style={styles.methodNote}>
                Pelland et al. (2025/2026) kesirli modeli: birincil kaslar 1,0 set, bileşik hareketlerde ikincil kaslar 0,5 set sayılır. Çoğu kas için haftada 12–20 set optimal bölgedir.
              </Text>
              {report.muscleStats.map((stat) => {
                const meta = volumeZoneMeta(stat.zone);
                const widthPercent = Math.min(100, Math.round((stat.effectiveSets / 22) * 100));
                return (
                  <View key={stat.label} style={styles.muscleRow}>
                    <View style={styles.muscleHead}>
                      <Text style={styles.muscleName}>{stat.label}</Text>
                      <Text style={[styles.muscleZone, { color: meta.color }]}>
                        {formatSets(stat.effectiveSets)} set · {meta.label}
                      </Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          { backgroundColor: meta.color, width: `${Math.max(6, widthPercent)}%` },
                        ]}
                      />
                    </View>
                    {stat.indirectSets > 0 ? (
                      <Text style={styles.muscleBreakdown}>
                        {formatSets(stat.directSets)} doğrudan + {formatSets(stat.indirectSets)} dolaylı
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: 12,
    padding: 16,
  },
  header: { alignItems: 'flex-start', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  headerCopy: { flex: 1, gap: 3 },
  eyebrow: { color: colors.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.3 },
  title: { color: colors.ink, fontSize: 16, fontWeight: '900' },
  totalPill: { backgroundColor: colors.soft, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 6 },
  totalPillText: { color: colors.accent, fontSize: 11, fontWeight: '900' },
  metricsRow: { flexDirection: 'row', gap: 8 },
  metricBox: { backgroundColor: colors.dark, borderRadius: radius.control, flex: 1, gap: 3, padding: 11 },
  metricValue: { color: colors.ink, fontSize: 15, fontWeight: '900' },
  metricLabel: { color: colors.muted, fontSize: 10, fontWeight: '700' },
  alerts: { gap: 8 },
  alertBox: { borderRadius: radius.control, borderWidth: 1, gap: 4, padding: 11 },
  alertOk: { backgroundColor: 'rgba(198, 243, 107, 0.1)', borderColor: 'rgba(198, 243, 107, 0.35)' },
  alertWarning: { backgroundColor: 'rgba(255, 185, 148, 0.12)', borderColor: 'rgba(255, 185, 148, 0.4)' },
  alertInfo: { backgroundColor: colors.dark, borderColor: colors.line },
  alertTitle: { fontSize: 12, fontWeight: '900' },
  alertTitleOk: { color: colors.accent },
  alertTitleWarning: { color: '#FFB994' },
  alertTitleInfo: { color: colors.ink },
  alertBody: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  toggleRow: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 10 },
  toggleText: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  muscleList: { gap: 10, paddingTop: 2 },
  methodNote: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  muscleRow: { gap: 4 },
  muscleHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  muscleName: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  muscleZone: { fontSize: 11, fontWeight: '800' },
  barTrack: { backgroundColor: colors.dark, borderRadius: radius.pill, height: 7, overflow: 'hidden' },
  barFill: { borderRadius: radius.pill, height: 7 },
  muscleBreakdown: { color: colors.muted, fontSize: 10 },
});
