import { WeeklyProgress } from '@/components/ProgressCards';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from '@/db/provider';

import { englishExerciseName } from '@/data/localization';
import { deleteWorkoutSession, getExerciseProgress, getProgressExercises, getWorkoutHistory, type ExerciseProgressPoint, type ProgressExerciseOption, type WorkoutHistoryItem } from '@/db/database';
import { colors, radius } from '@/theme';

const weekDays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const dateKeyFromIso = (value: string) => dateKey(new Date(value));
const monthTitle = (date: Date) => date.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });

export default function HistoryScreen() {
  const db = useSQLiteContext();
  const today = new Date();
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(dateKey(today));
  const [history, setHistory] = useState<WorkoutHistoryItem[]>([]);
  const [exerciseOptions, setExerciseOptions] = useState<ProgressExerciseOption[]>([]);
  const [selectedExercise, setSelectedExercise] = useState('');
  const [points, setPoints] = useState<ExerciseProgressPoint[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [sessions, options] = await Promise.all([getWorkoutHistory(db), getProgressExercises(db)]);
      setHistory(sessions);
      setExerciseOptions(options);
      setSelectedExercise((current) => options.some((option) => option.id === current) ? current : options[0]?.id ?? '');
      setError('');
    } catch {
      setError('Geçmiş kayıtlar yüklenemedi.');
    }
  }, [db]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));

  const handleDeleteSession = async (sessionId: string) => {
    try {
      setError('');
      await deleteWorkoutSession(db, sessionId);
      setConfirmDeleteId(null);
      await refresh();
    } catch {
      setError('Antrenman oturumu silinemedi.');
    }
  };

  useFocusEffect(useCallback(() => {
    if (!selectedExercise) return;
    let active = true;
    void getExerciseProgress(db, selectedExercise).then((rows) => { if (active) setPoints(rows); });
    return () => { active = false; };
  }, [db, selectedExercise]));

  const calendarDays = useMemo(() => {
    const offset = (month.getDay() + 6) % 7;
    const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array<null>(offset).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)];
  }, [month]);
  const recorded = history.filter(session => session.setCount > 0);
  const activityDates = new Set(recorded.map((session) => dateKeyFromIso(session.startedAt)));
  const selectedSessions = useMemo(() => history.filter((session) => dateKeyFromIso(session.startedAt) === selectedDate), [history, selectedDate]);
  const timedChart = points.some(point => point.seconds > 0);
  const peakSeconds = Math.max(1, ...points.map(point => point.seconds));
  const maxWeight = Math.max(...points.map((point) => point.maxWeight), 0);
  const maxTotalReps = Math.max(...points.map((entry) => entry.totalReps), 1);
  const selectedOption = exerciseOptions.find((option) => option.id === selectedExercise);
  const selectedEnglishName = selectedOption ? englishExerciseName(selectedOption) : null;
  const totalDays = activityDates.size;

  const changeMonth = (delta: number) => {
    const next = new Date(month.getFullYear(), month.getMonth() + delta, 1);
    setMonth(next);
    setSelectedDate(dateKey(next));
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>İSTİKRARINI TAKİP ET</Text>
        <Text style={styles.title}>Geçmiş ve ilerleme</Text>
        <Text style={styles.subtitle}>Antrenman günlerini ve hareket kayıtlarını burada gör.</Text>

        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}><Text style={styles.summaryNumber}>{recorded.length}</Text><Text style={styles.summaryCaption}>kaydedilen antrenman</Text></View>
          <View style={styles.summaryCard}><Text style={styles.summaryNumber}>{totalDays}</Text><Text style={styles.summaryCaption}>aktif gün</Text></View>
        </View>

        <View style={styles.calendarCard}>
          <View style={styles.calendarHead}>
            <View><Text style={styles.sectionTitle}>Antrenman takvimi</Text><Text style={styles.monthText}>{monthTitle(month)}</Text></View>
            <View style={styles.monthControls}>
              <Pressable onPress={() => changeMonth(-1)} accessibilityLabel="Önceki ay" style={styles.monthButton}><Text style={styles.monthButtonText}>‹</Text></Pressable>
              <Pressable onPress={() => changeMonth(1)} accessibilityLabel="Sonraki ay" style={styles.monthButton}><Text style={styles.monthButtonText}>›</Text></Pressable>
            </View>
          </View>
          <View style={styles.calendarGrid}>
            {weekDays.map((day) => <Text key={day} style={styles.weekDay}>{day}</Text>)}
            {calendarDays.map((day, index) => {
              if (day === null) return <View key={`blank-${index}`} style={styles.dateCell} />;
              const key = dateKey(new Date(month.getFullYear(), month.getMonth(), day));
              const active = key === selectedDate;
              const hasWorkout = activityDates.has(key);
              return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: active }}
                accessibilityLabel={new Date(month.getFullYear(), month.getMonth(), day).toLocaleDateString('tr-TR', { dateStyle: 'long' }) + (hasWorkout ? ', antrenman var' : '')}
                onPress={() => setSelectedDate(key)} style={[styles.dateCell, styles.dateButton, active && styles.dateSelected]}>
                <Text style={[styles.dateText, active && styles.dateTextSelected]}>{day}</Text>
                {hasWorkout ? <View style={[styles.activityDot, active && styles.activityDotSelected]} /> : <View style={styles.activityDotPlaceholder} />}
              </Pressable>;
            })}
          </View>
          <View style={styles.legend}><View style={styles.legendDot} /><Text style={styles.legendText}>Antrenman kaydı olan gün</Text></View>
        </View>

        <View style={styles.daySection}>
          <Text style={styles.sectionTitle}>{new Date(`${selectedDate}T12:00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}</Text>
          {selectedSessions.length === 0 ? <Text style={styles.empty}>Bu gün için kayıtlı antrenman yok.</Text> : selectedSessions.map((session) => (
            <View key={session.id} style={styles.sessionCard}>
              <View style={styles.sessionHeader}><View style={styles.sessionMark}><Text style={styles.sessionMarkText}>{session.completedAt ? '✓' : '…'}</Text></View><View style={styles.sessionCopy}><Text style={styles.sessionName}>{session.dayName}</Text><Text style={styles.sessionProgram}>{session.programName}</Text></View><Text style={styles.sessionTime}>{new Date(session.startedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</Text></View>
              <View style={styles.sessionStats}><Text style={styles.sessionStat}>{session.movementCount} hareket</Text><Text style={styles.statDivider}>·</Text><Text style={styles.sessionStat}>{session.setCount} set</Text><Text style={styles.statDivider}>·</Text><Text style={styles.sessionStat}>{session.completedAt ? 'Tamamlandı' : session.setCount ? 'Kısmi kayıt' : 'Taslak'}</Text></View>
              {session.setCount ? (
                <Text style={styles.breakdown}>{session.setCount - session.warmups - session.drops} normal · {session.warmups} ısınma · {session.drops} drop{session.seconds ? ' · ' + session.seconds + ' sn' : ''}{session.extras ? ` · ${session.extras} ek set dahil` : ''}</Text>
              ) : null}
              {!session.completedAt ? (
                <Link href={{ pathname: '/workout/[id]', params: { id: session.id } }} style={styles.resume}>
                  Antrenmana devam et
                </Link>
              ) : null}
              <View style={styles.sessionFooter}>
                <Pressable accessibilityRole="button" onPress={() => setConfirmDeleteId(confirmDeleteId === session.id ? null : session.id)}>
                  <Text style={styles.deleteLink}>Oturumu sil</Text>
                </Pressable>
              </View>
              {confirmDeleteId === session.id ? (
                <View style={styles.confirmBox}>
                  <Text style={styles.confirmText}>Bu antrenman kaydı kalıcı olarak silinecek.</Text>
                  <View style={styles.confirmRow}>
                    <Pressable accessibilityRole="button" onPress={() => void handleDeleteSession(session.id)} style={styles.confirmDeleteBtn}>
                      <Text style={styles.confirmDeleteText}>Onayla ve sil</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" onPress={() => setConfirmDeleteId(null)} style={styles.confirmCancelBtn}>
                      <Text style={styles.confirmCancelText}>Vazgeç</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          ))}
        </View>
        {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}

        <WeeklyProgress selected={selectedDate} />

        <View style={styles.progressCard}>
          <Text style={styles.sectionTitle}>Hareket bazlı ilerleme</Text>
          <Text style={styles.chartSubtitle}>Antrenman başına en yüksek kayıtlı ağırlık · Isınmalar hariç</Text>
          {exerciseOptions.length === 0 ? (
            <View style={styles.chartEmpty}><Text style={styles.chartEmptyTitle}>Henüz ilerleme verisi yok</Text><Text style={styles.chartEmptyText}>Normal veya drop seti içeren bir antrenmanı tamamladığında ağırlık grafiği burada oluşur.</Text></View>
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.exerciseChips}>
                {exerciseOptions.map((option) => {
                  const englishName = englishExerciseName(option);
                  const selected = selectedExercise === option.id;
                  return (
                    <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setSelectedExercise(option.id)} style={[styles.exerciseChip, selected && styles.exerciseChipSelected]}>
                      <Text numberOfLines={1} style={[styles.exerciseChipText, selected && styles.exerciseChipTextSelected]}>{option.name}</Text>
                      {englishName ? <Text numberOfLines={1} style={[styles.exerciseChipSubtext, selected && styles.exerciseChipSubtextSelected]}>{englishName}</Text> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Text style={styles.chartName}>{selectedOption?.name}</Text>
              {selectedEnglishName ? <Text style={styles.chartEnglishName}>{selectedEnglishName}</Text> : null}
              {points.length === 0 ? <Text style={styles.empty}>Bu hareket için tamamlanmış antrenman kaydı yok.</Text> : <>
                <View style={styles.chartSummary}><Text style={styles.chartPeak}>{timedChart ? `${peakSeconds} sn` : maxWeight > 0 ? `${maxWeight} kg` : `${points[points.length - 1].totalReps} tekrar`}</Text><Text style={styles.chartPeakCaption}>{timedChart ? 'en yüksek toplam süre' : maxWeight > 0 ? 'en yüksek ağırlık' : 'son antrenmandaki toplam tekrar'}</Text></View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chartScroll}>
                  <View style={styles.chart}>
                    {points.map((point) => {
                      const height = timedChart ? point.seconds / peakSeconds * 104 : maxWeight > 0 ? Math.max(8, point.maxWeight / maxWeight * 104) : Math.max(8, point.totalReps / maxTotalReps * 104);
                      return <View key={point.sessionId} style={styles.chartColumn}>
                        <Text style={styles.barValue}>{timedChart ? point.seconds || '—' : maxWeight > 0 ? point.maxWeight : point.totalReps}</Text>
                        <View style={styles.barTrack}><View style={[styles.bar, { height }]} /></View>
                        <Text style={styles.barDate}>{new Date(point.startedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}</Text>
                      </View>;
                    })}
                  </View>
                </ScrollView>
                <Text style={styles.chartFootnote}>{timedChart ? 'Sütunlar çalışma süresini saniye olarak gösterir. Çizgi, yalnızca tekrar kaydı olan antrenmanları belirtir.' : maxWeight > 0 ? 'Her sütun bir antrenmandaki en yüksek ağırlığı gösterir.' : 'Ağırlık girilmediği için sütunlar toplam tekrar sayısını gösterir.'}</Text>
              </>}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: { alignSelf: 'center', gap: 15, maxWidth: 820, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 35, width: '100%' },
  eyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 1.4, marginTop: 8 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '900', letterSpacing: -0.9 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: -8 },
  summaryRow: { flexDirection: 'row', gap: 10, marginTop: 3 },
  summaryCard: { backgroundColor: colors.dark, borderRadius: radius.card, flex: 1, gap: 3, padding: 15 },
  summaryNumber: { color: colors.accent, fontSize: 25, fontWeight: '900' },
  summaryCaption: { color: '#D4DAD5', fontSize: 10 },
  calendarCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, padding: 16 },
  calendarHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15 },
  sectionTitle: { color: colors.ink, fontSize: 16, fontWeight: '900' },
  monthText: { color: colors.muted, fontSize: 11, marginTop: 3, textTransform: 'capitalize' },
  monthControls: { flexDirection: 'row', gap: 7 },
  monthButton: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: 10, height: 34, justifyContent: 'center', width: 34 },
  monthButtonText: { color: colors.ink, fontSize: 24, lineHeight: 27 },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekDay: { color: colors.muted, fontSize: 9, fontWeight: '900', paddingBottom: 7, textAlign: 'center', width: '14.2857%' },
  dateCell: { alignItems: 'center', height: 43, justifyContent: 'center', width: '14.2857%' },
  dateButton: { borderRadius: 12 },
  dateSelected: { backgroundColor: colors.ink },
  dateText: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  dateTextSelected: { color: colors.background, fontWeight: '900' },
  activityDot: { backgroundColor: colors.accentDark, borderRadius: 3, height: 5, marginTop: 2, width: 5 },
  activityDotSelected: { backgroundColor: colors.dark },
  activityDotPlaceholder: { height: 7 },
  legend: { alignItems: 'center', flexDirection: 'row', gap: 6, marginTop: 10 },
  legendDot: { backgroundColor: colors.accentDark, borderRadius: 3, height: 6, width: 6 },
  legendText: { color: colors.muted, fontSize: 9 },
  daySection: { gap: 10, marginTop: 2 },
  empty: { backgroundColor: colors.surface, borderRadius: radius.control, color: colors.muted, fontSize: 12, lineHeight: 19, padding: 15 },
  sessionCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, padding: 14 },
  sessionHeader: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  resume: { color: colors.accent, paddingVertical: 13, fontWeight: '800', textAlign: 'center' },
  sessionMark: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: 11, height: 38, justifyContent: 'center', width: 38 },
  sessionMarkText: { color: colors.accentDark, fontSize: 17, fontWeight: '900' },
  sessionCopy: { flex: 1, gap: 3 },
  sessionName: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  sessionProgram: { color: colors.muted, fontSize: 10 },
  sessionTime: { color: colors.muted, fontSize: 10, fontWeight: '800' },
  breakdown: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 8 },
  sessionStats: { flexWrap: 'wrap', alignItems: 'center', flexDirection: 'row', gap: 7, marginLeft: 48, marginTop: 8 },
  sessionStat: { color: colors.muted, fontSize: 9, fontWeight: '700' },
  statDivider: { color: colors.accentDark, fontSize: 11 },
  progressCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, gap: 10, marginTop: 3, padding: 16 },
  chartSubtitle: { color: colors.muted, fontSize: 10, marginTop: -6 },
  chartEmpty: { alignItems: 'center', backgroundColor: colors.background, borderRadius: radius.control, gap: 7, marginTop: 4, padding: 20 },
  chartEmptyTitle: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  chartEmptyText: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  exerciseChips: { gap: 7, paddingVertical: 3 },
  exerciseChip: { backgroundColor: colors.background, borderColor: colors.line, borderRadius: radius.pill, borderWidth: 1, maxWidth: 230, paddingHorizontal: 11, paddingVertical: 8 },
  exerciseChipSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  exerciseChipText: { color: colors.ink, fontSize: 10, fontWeight: '800' },
  exerciseChipTextSelected: { color: colors.background },
  exerciseChipSubtext: { color: colors.muted, fontSize: 9, fontWeight: '600', marginTop: 1 },
  exerciseChipSubtextSelected: { color: colors.surface },
  chartName: { color: colors.ink, fontSize: 13, fontWeight: '900', marginTop: 2 },
  chartEnglishName: { color: colors.muted, fontSize: 11, fontWeight: '600', marginTop: -8 },
  chartSummary: { alignItems: 'baseline', flexDirection: 'row', gap: 7 },
  chartPeak: { color: colors.accentDark, fontSize: 21, fontWeight: '900' },
  chartPeakCaption: { color: colors.muted, fontSize: 10 },
  chartScroll: { minWidth: '100%' },
  chart: { alignItems: 'flex-end', borderBottomColor: colors.line, borderBottomWidth: 1, flexDirection: 'row', gap: 7, height: 154, justifyContent: 'flex-start', paddingHorizontal: 2, paddingTop: 8 },
  chartColumn: { alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end', width: 52 },
  barValue: { color: colors.muted, fontSize: 8, fontWeight: '800' },
  barTrack: { alignItems: 'center', height: 108, justifyContent: 'flex-end', width: '100%' },
  bar: { backgroundColor: colors.accent, borderTopLeftRadius: 5, borderTopRightRadius: 5, maxWidth: 27, minWidth: 13, width: '72%' },
  barDate: { color: colors.muted, fontSize: 8 },
  chartFootnote: { color: colors.muted, fontSize: 9, lineHeight: 14 },
  sessionFooter: { alignItems: 'flex-end', marginTop: 8 },
  deleteLink: { color: '#FFB4AC', fontSize: 11, fontWeight: '700', paddingVertical: 2 },
  confirmBox: { backgroundColor: 'rgba(197, 78, 68, 0.14)', borderColor: 'rgba(197, 78, 68, 0.45)', borderRadius: 12, borderWidth: 1, gap: 8, marginTop: 8, padding: 10 },
  confirmText: { color: colors.ink, fontSize: 11, lineHeight: 16 },
  confirmRow: { flexDirection: 'row', gap: 8 },
  confirmDeleteBtn: { backgroundColor: colors.danger, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  confirmDeleteText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  confirmCancelBtn: { backgroundColor: colors.soft, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  confirmCancelText: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  errorText: { backgroundColor: 'rgba(197, 78, 68, 0.18)', borderRadius: radius.control, color: '#FFB4AC', fontSize: 12, fontWeight: '700', padding: 12 },
});
