import { equipmentSummary, muscleSummary } from '@/data/labels';
import { RAMP_WARMUP_STEPS, RIR_GUIDE } from '@/data/fitnessScience';
import { bilingualExerciseName, englishExerciseName } from '@/data/localization';
import { ExerciseAnimationPreview } from '@/components/ExerciseMedia';
import { ExerciseNote } from '@/components/ExerciseNote';
import { PreviousPerformance } from '@/components/ProgressCards';
import { useEffect, useRef, useState } from 'react';
import { Link, router, Stack, useLocalSearchParams } from 'expo-router';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSQLiteContext } from '@/db/provider';

import {
  appendSet,
  changeSetKind,
  completeWorkout,
  deferWorkoutExercise,
  deleteLoggedWorkoutSet,
  deleteWorkoutSession,
  readWorkout,
  saveWorkoutSet,
  skipWorkoutExercise,
  toggleTimer,
  updateLoggedWorkoutSet,
  setLabels,
  type SetKind,
} from '@/db/database';
import { colors, radius } from '@/theme';

function SetStopwatch({ start, targetSeconds }: { start: number; targetSeconds: number }) {
  const [elapsed, setElapsed] = useState(() => Math.max(0, Math.floor((Date.now() - start) / 1000)));
  useEffect(() => {
    const tick = () => {
      const nextSeconds = Math.max(0, Math.floor((Date.now() - start) / 1000));
      setElapsed((prev) => (prev === nextSeconds ? prev : nextSeconds));
    };
    tick();
    const interval = setInterval(tick, 250);
    const subscription = AppState.addEventListener('change', tick);
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [start]);

  return (
    <>
      <Text style={styles.restTime}>{elapsed} sn</Text>
      {elapsed >= targetSeconds ? (
        <Text accessibilityLiveRegion="polite" style={styles.setLabel}>Süre hedefine ulaştın</Text>
      ) : null}
    </>
  );
}

export default function WorkoutScreen() {
  const { id: sessionId } = useLocalSearchParams<{ id: string }>();
  const [attempt, setAttempt] = useState(0);
  return <WorkoutSession key={sessionId + ':' + attempt} sessionId={sessionId} retry={() => setAttempt(v => v + 1)} />;
}

function WorkoutSession({ sessionId, retry }: { sessionId: string; retry: () => void }) {
  const db = useSQLiteContext();
  const [session, setSession] = useState<Awaited<ReturnType<typeof readWorkout>>>(null);
  const [error, setError] = useState('');
  const [validation, setValidation] = useState('');
  const busy = useRef(false);
  const [editingNote, setEditingNote] = useState(false);
  const [weight, setWeight] = useState('0');
  const [reps, setReps] = useState('10');
  const [remaining, setRemaining] = useState(0);
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showWarmup, setShowWarmup] = useState(false);
  const [checkedRamp, setCheckedRamp] = useState<string[]>([]);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [editingLast, setEditingLast] = useState(false);
  const [lastWeightDraft, setLastWeightDraft] = useState('');
  const [lastAmountDraft, setLastAmountDraft] = useState('');
  const [lastNotice, setLastNotice] = useState('');
  const [allSkippedEmpty, setAllSkippedEmpty] = useState(false);
  const restSkippedRef = useRef(false);

  useEffect(() => {
    let active = true;
    void readWorkout(db, sessionId).then(async data => {
      if (!active) return;
      if (!data || (!data.finished && !data.moves.length)) {
        if (data && !data.finished && data.loggedCount === 0) {
          setSession(data);
          setAllSkippedEmpty(true);
          return;
        }
        setError('Antrenman bulunamadı veya programda hareket kalmadı.');
        return;
      }
      const next = data.pending[0];
      if (!next && !data.finished) {
        if (data.loggedCount === 0) {
          setSession(data);
          setAllSkippedEmpty(true);
          return;
        }
        // Recover if closing the app interrupted the final completion write.
        await completeWorkout(db, sessionId);
        if (!active) return;
      }
      setSession(data);
      setFinished(data.finished || !next);
      if (!next || data.finished) return;
      setReps(String(next.measured ?? next.move.durationSeconds ?? next.move.reps));
      setWeight(data.last?.planId === next.move.planId ? String(data.last.weight).replace('.', ',') : '0');
      if (data.last) {
        const previous = data.moves.find(move => move.planId === data.last?.planId);
        const until = Date.parse(data.last.saved) + (previous?.restSeconds ?? 0) * 1000;
        if (until > Date.now()) {
          restSkippedRef.current = false;
          setRestUntil(until);
          setRemaining(Math.ceil((until - Date.now()) / 1000));
        }
      }
    }).catch(() => {
      if (active) setError('Antrenman yüklenemedi. Tekrar dene.');
    });
    return () => { active = false; };
  }, [db, sessionId]);

  useEffect(() => {
    if (restUntil === null) return undefined;
    const updateRemaining = () => {
      const seconds = Math.max(0, Math.ceil((restUntil - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) {
        setRestUntil(null);
        if (!restSkippedRef.current && Platform.OS !== 'web') {
          try {
            Vibration.vibrate(250);
          } catch {
            // Titreşim desteklenmiyorsa sessizce geç.
          }
        }
      }
    };
    const timer = setInterval(updateRemaining, 1000);
    const subscription = AppState.addEventListener('change', updateRemaining);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [restUntil]);

  const { moves = [], day, pending = [] } = session ?? {};
  const current = pending[0];
  const exercise = current?.move;
  const exerciseEnglishName = exercise ? englishExerciseName(exercise) : null;
  const moveIndex = moves.indexOf(exercise);
  const totalSets = Math.max(1, session?.activeTotalSets ?? moves.reduce((sum, item) => sum + item.sets, 0));
  const completedSets = session?.loggedCount ?? Math.max(0, totalSets - pending.length);
  const next = pending[1];
  const hasOtherMoves = Boolean(exercise && pending.some((item) => item.planId !== exercise.planId));

  const [announcement, setAnnouncement] = useState('');
  const timed = !!exercise?.durationSeconds;
  const start = current?.timerStarted;
  const updateSet = async (kind?: SetKind | 'timer') => {
    if (!current || busy.current || editingNote || current.kind === kind) return;
    busy.current = true;
    setSaving(true);
    try {
      if (kind === 'timer') {
        const measured = await toggleTimer(db, sessionId, current);
        if (measured !== null) setReps(String(measured));
        setValidation('');
      } else if (kind) await changeSetKind(db, sessionId, current, kind);
      else await appendSet(db, sessionId, current);
      const updated = await readWorkout(db, sessionId);
      const first = updated?.pending[0];
      if (!first || first.planId !== current.planId || first.setNumber !== current.setNumber) {
        throw new Error('Set değişti.');
      }
      setSession(updated);
      setAnnouncement(kind === 'timer' ? first.timerStarted ? 'Sayaç başladı.' : 'Sayaç durdu. Süreyi kontrol edip seti kaydet.'
        : kind ? 'Set türü kaydedildi.' : `${first.move.sets}. set bu hareketin sonuna eklendi.`);
    } catch {
      setError('Set değişikliği doğrulanamadı. Güncel setleri görmek için yeniden yükle.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const finishSet = async () => {
    if (!session || !exercise || start || busy.current || editingNote) return;
    const kg = weight.trim().replace(',', '.');
    const count = reps.trim();
    const parsedKg = Number(kg);
    if (!/^\d+(?:\.\d+)?$/.test(kg) || !Number.isFinite(parsedKg)) {
      setValidation('Ağırlığı 0 veya pozitif bir sayı olarak gir. Örneğin 12,5.');
      return;
    }
    if (parsedKg < 0 || parsedKg > 2000) {
      setValidation('Ağırlık 0 ile 2000 kg arasında olmalıdır.');
      return;
    }
    const parsedCount = Number(count);
    if (!/^\d+$/.test(count) || !Number.isSafeInteger(parsedCount) || parsedCount < 1) {
      setValidation(timed ? 'Süreyi en az 1 saniye olacak şekilde tam sayı olarak gir.' : 'Tekrar sayısını en az 1 olacak şekilde tam sayı olarak gir.');
      return;
    }
    busy.current = true;
    setSaving(true);
    setValidation('');
    setAnnouncement('');
    setLastNotice('');
    try {
      await saveWorkoutSet(db, sessionId, current, parsedKg, parsedCount);
      if (remaining > 0) skipRest();
      const updated = await readWorkout(db, sessionId);
      if (!updated) throw new Error('Antrenman okunamadı.');
      setSession(updated);
      setEditingLast(false);
      const nextPending = updated.pending[0];
      if (!nextPending) {
        await completeWorkout(db, sessionId);
        setFinished(true);
      } else {
        if (nextPending.move.planId !== exercise.planId || nextPending.move.durationSeconds) {
          if (nextPending.move.planId !== exercise.planId) setWeight('0');
          setReps(String(nextPending.measured ?? nextPending.move.durationSeconds ?? nextPending.move.reps));
        }
        beginRest(exercise.restSeconds);
      }
    } catch {
      setError('Kayıt doğrulanamadı. Son kaydedilen seti kontrol etmek için antrenmanı yeniden yükle.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const handleDeferExercise = async () => {
    if (!exercise || busy.current || editingNote) return;
    busy.current = true;
    setSaving(true);
    try {
      await deferWorkoutExercise(db, sessionId, exercise.planId);
      const updated = await readWorkout(db, sessionId);
      if (!updated) throw new Error('Antrenman okunamadı.');
      setSession(updated);
      const nextPending = updated.pending[0];
      if (nextPending) {
        setWeight(updated.last?.planId === nextPending.move.planId ? String(updated.last.weight).replace('.', ',') : '0');
        setReps(String(nextPending.measured ?? nextPending.move.durationSeconds ?? nextPending.move.reps));
      }
      setAnnouncement('Hareket sıranın sonuna alındı.');
    } catch {
      setError('Hareket sona alınamadı. Yeniden yükle.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const handleSkipExercise = async () => {
    if (!exercise || busy.current || editingNote) return;
    busy.current = true;
    setSaving(true);
    try {
      await skipWorkoutExercise(db, sessionId, exercise.planId);
      const updated = await readWorkout(db, sessionId);
      if (!updated) throw new Error('Antrenman okunamadı.');
      setSession(updated);
      const nextPending = updated.pending[0];
      if (!nextPending) {
        if (updated.loggedCount > 0) {
          await completeWorkout(db, sessionId);
          setFinished(true);
        } else {
          setAllSkippedEmpty(true);
        }
      } else {
        setWeight(updated.last?.planId === nextPending.move.planId ? String(updated.last.weight).replace('.', ',') : '0');
        setReps(String(nextPending.measured ?? nextPending.move.durationSeconds ?? nextPending.move.reps));
        setAnnouncement('Hareket bu antrenmanda atlandı.');
      }
    } catch {
      setError('Hareket atlanamadı. Yeniden yükle.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const handleCancelWorkout = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await deleteWorkoutSession(db, sessionId);
      router.replace('/(tabs)/programs');
    } catch {
      setError('Antrenman iptal edilemedi.');
      busy.current = false;
      setSaving(false);
    }
  };

  const openEditLast = () => {
    const last = session?.last;
    if (!last) return;
    setLastWeightDraft(String(last.weight).replace('.', ','));
    setLastAmountDraft(String(last.durationSeconds ?? last.reps));
    setEditingLast(true);
    setLastNotice('');
  };

  const handleSaveLastEdit = async () => {
    const last = session?.last;
    if (!last || busy.current) return;
    const kg = lastWeightDraft.trim().replace(',', '.');
    const amount = lastAmountDraft.trim();
    const parsedKg = Number(kg);
    const parsedAmount = Number(amount);
    if (!/^\d+(?:\.\d+)?$/.test(kg) || !Number.isFinite(parsedKg) || parsedKg < 0 || parsedKg > 2000) {
      setLastNotice('Ağırlık 0 ile 2000 kg arasında olmalıdır.');
      return;
    }
    const isLastTimed = last.durationSeconds !== null;
    if (!/^\d+$/.test(amount) || !Number.isSafeInteger(parsedAmount) || parsedAmount < 1 || parsedAmount > (isLastTimed ? 86400 : 1000)) {
      setLastNotice(isLastTimed ? 'Geçerli bir süre (sn) gir.' : 'Geçerli bir tekrar sayısı gir.');
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      await updateLoggedWorkoutSet(db, last.id, parsedKg, parsedAmount, isLastTimed);
      const updated = await readWorkout(db, sessionId);
      if (updated) setSession(updated);
      setEditingLast(false);
      setLastNotice('Son set güncellendi.');
    } catch {
      setLastNotice('Son set güncellenemedi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const handleUndoLast = async () => {
    const last = session?.last;
    if (!last || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await deleteLoggedWorkoutSet(db, last.id);
      const updated = await readWorkout(db, sessionId);
      if (updated) {
        setSession(updated);
        const nextPending = updated.pending[0];
        if (nextPending) {
          setWeight(String(last.weight).replace('.', ','));
          setReps(String(last.durationSeconds ?? last.reps));
        }
        setAllSkippedEmpty(false);
      }
      setEditingLast(false);
      setLastNotice('Son set geri alındı.');
    } catch {
      setLastNotice('Son set geri alınamadı.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const beginRest = (seconds: number) => {
    restSkippedRef.current = false;
    setRemaining(seconds);
    setRestUntil(Date.now() + seconds * 1000);
  };

  const skipRest = () => {
    restSkippedRef.current = true;
    setRestUntil(null);
    setRemaining(0);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Stack.Screen options={{ title: 'Antrenman', headerShown: false }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          <Link href="/(tabs)/programs" style={styles.exit}>‹  Antrenmandan çık</Link>
          {!finished ? (
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => setConfirmCancel((prev) => !prev)}>
              <Text style={styles.cancelLink}>Antrenmanı iptal et</Text>
            </Pressable>
          ) : null}
        </View>
        {confirmCancel ? (
          <View style={styles.confirmBox}>
            <Text style={styles.confirmText}>Bu antrenman oturumunu ve içindeki kayıtları tamamen silmek istiyor musun?</Text>
            <View style={styles.confirmActions}>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => void handleCancelWorkout()} style={styles.dangerBtn}>
                <Text style={styles.dangerBtnText}>Evet, iptal et</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => setConfirmCancel(false)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Vazgeç</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {error ? (
          <View style={styles.doneCard}>
            <Text accessibilityRole="alert" style={styles.doneText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={retry}>
              <Text style={styles.doneButton}>Yeniden yükle</Text>
            </Pressable>
          </View>
        ) : allSkippedEmpty ? (
          <View style={styles.doneCard}>
            <Text style={styles.doneTitle}>Kayıtlı set yok</Text>
            <Text style={styles.doneText}>Tüm hareketler atlandı. Bu boş oturumu iptal edebilir veya yeniden yükleyebilirsin.</Text>
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => void handleCancelWorkout()}>
              <Text style={styles.doneButton}>Antrenmanı iptal et</Text>
            </Pressable>
          </View>
        ) : finished ? (
          <View style={styles.doneCard}><Text style={styles.doneIcon}>✓</Text><Text style={styles.doneTitle}>Antrenman tamamlandı</Text><Text style={styles.doneText}>{day?.name ?? 'Bugünkü antrenman'} kaydedildi. Eline sağlık!</Text><Link href="/(tabs)/programs" style={styles.doneButton}>Programlarıma dön</Link></View>
        ) : exercise ? (
          <>
            <Text style={styles.eyebrow}>{day?.name ?? 'ANTRENMAN'} · {Math.min(totalSets, completedSets + 1)}/{totalSets} SET</Text>
            <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.round((completedSets / totalSets) * 100)}%` }]} /></View>

            <View style={styles.warmupBox}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowWarmup((prev) => !prev)}
                style={styles.warmupToggle}
              >
                <Text style={styles.warmupToggleTitle}>
                  RAMP Dinamik Isınma · {checkedRamp.length}/{RAMP_WARMUP_STEPS.length}
                </Text>
                <Text style={styles.warmupToggleChevron}>{showWarmup ? '▴' : '▾'}</Text>
              </Pressable>
              {showWarmup ? (
                <View style={styles.warmupBody}>
                  <Text style={styles.warmupNote}>
                    Soğuk kaslara uzun statik esneme kuvvet çıkışını geçici azaltabilir; dinamik ısınma yapıp statik esnemeyi antrenman sonuna bırak.
                  </Text>
                  {RAMP_WARMUP_STEPS.map((step) => {
                    const checked = checkedRamp.includes(step.code);
                    return (
                      <Pressable
                        key={step.code}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked }}
                        onPress={() =>
                          setCheckedRamp((prev) =>
                            checked ? prev.filter((item) => item !== step.code) : [...prev, step.code],
                          )
                        }
                        style={[styles.rampRow, checked && styles.rampRowDone]}
                      >
                        <View style={[styles.rampBadge, checked && styles.rampBadgeDone]}>
                          <Text style={[styles.rampBadgeText, checked && styles.rampBadgeTextDone]}>
                            {checked ? '✓' : step.code}
                          </Text>
                        </View>
                        <View style={styles.rampCopy}>
                          <Text style={styles.rampTitle}>{step.title}</Text>
                          <Text style={styles.rampDetail}>{step.detail}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>

            <Text style={styles.moveCount}>HAREKET {moveIndex + 1} / {moves.length}</Text>
            <Text style={styles.title}>{exercise.name}</Text>
            {exerciseEnglishName ? <Text style={styles.englishTitle}>{exerciseEnglishName}</Text> : null}
            <ExerciseAnimationPreview key={exercise.id} exerciseId={exercise.id} compact />
            <Link href={{ pathname: '/exercise/[id]', params: { id: exercise.id } }} style={styles.detailLink}>
              Hareket talimatları ve form ipuçları ↗
            </Link>
            <Text style={styles.target}>{equipmentSummary(exercise)}</Text>
            <Text style={styles.target}>{muscleSummary(exercise)}</Text>
            <Text style={styles.target}>Bu antrenman · {exercise.sets} set × {timed ? exercise.durationSeconds + ' sn' : exercise.reps + ' tekrar'} · set arası {exercise.restSeconds} sn</Text>
            <PreviousPerformance
              key={exercise.id}
              id={exercise.id}
              sessionId={sessionId}
              number={current.setNumber}
              targetReps={exercise.reps}
              targetDurationSeconds={exercise.durationSeconds}
            />
            <View style={styles.setCard}>
              <Text style={styles.setLabel}>SET {current.setNumber} / {exercise.sets}</Text>
              {current.extra === 1 ? <Text style={styles.setLabel}>EK SET</Text> : null}
              <View accessibilityRole="radiogroup" accessibilityLabel="Set türü" style={styles.types}>
                {(Object.keys(setLabels) as SetKind[]).map(kind => (
                  <Pressable key={kind} accessibilityRole="radio" accessibilityLabel={setLabels[kind]} aria-checked={current.kind === kind}
                    accessibilityState={{ checked: current.kind === kind, disabled: saving || editingNote }}
                    disabled={saving || editingNote} onPress={() => void updateSet(kind)}
                    style={[styles.kind, kind === current.kind && styles.activeKind]}>
                    <Text style={[styles.kindText, kind === current.kind && styles.activeText]}>{setLabels[kind]}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.help}>{current.kind === 'warmup'
                ? 'Isınma kaydedilir. Haftalık çalışma toplamına ve ağırlık grafiğine dahil edilmez.'
                : current.kind === 'drop' ? 'Drop, ayrı bir çalışma seti sayılır. Ağırlığı kendin gir.'
                : 'Normal ve drop setleri haftalık çalışmaya dahil edilir.'}</Text>
              <View style={styles.rirBox}>
                <Text style={styles.rirHeading}>ZORLUK REHBERİ (RIR · YEDEKTE TEKRAR)</Text>
                {RIR_GUIDE.map((item) => (
                  <Text key={item.tag} style={styles.rirLine}>
                    <Text style={styles.rirTag}>{item.tag}</Text> · {item.label}: {item.detail}
                  </Text>
                ))}
                <Text style={styles.rirSafety}>Keskin eklem ağrısı veya form bozulması hissedersen seti sonlandır.</Text>
              </View>
              <View style={styles.inputs}>
                <View style={styles.inputGroup}><Text style={styles.inputLabel}>AĞIRLIK · KG</Text><TextInput value={weight} onChangeText={setWeight} keyboardType="decimal-pad" selectTextOnFocus style={styles.input} accessibilityLabel="Kaldırılan ağırlık, kilogram" /></View>
                <View style={styles.inputGroup}><Text style={styles.inputLabel}>{timed ? 'SÜRE · SN' : 'TEKRAR'}</Text><TextInput editable={!start} value={start ? 'Sayılıyor…' : reps} onChangeText={setReps} keyboardType="number-pad" selectTextOnFocus style={[styles.input, Boolean(start) && styles.inputMuted]} accessibilityLabel={timed ? 'Tamamlanan süre, saniye' : 'Tamamlanan tekrar'} /></View>
              </View>
              {timed && !remaining ? <View style={styles.rest}>
                <Text style={styles.help}>Saniyeyi elle gir veya sayacı kullan. Hedefe ulaşınca sayaç devam eder.</Text>
                {start ? <SetStopwatch start={start} targetSeconds={exercise.durationSeconds ?? 0} /> : null}
                <Pressable accessibilityRole="button" disabled={saving || editingNote} onPress={() => void updateSet('timer')}>
                  <Text style={styles.skip}>{start ? 'Sayacı durdur' : 'Sayacı başlat'}</Text>
                </Pressable>
              </View> : null}
              {remaining > 0 ? <View style={styles.rest}><Text style={styles.restLabel}>DİNLENME</Text><Text style={styles.restTime}>{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</Text><Pressable accessibilityRole="button" onPress={skipRest}><Text style={styles.skip}>Dinlenmeyi geç</Text></Pressable></View> : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Ek set ekle"
                disabled={saving || editingNote} onPress={() => void updateSet()}>
                <Text style={styles.append}>＋ Ek set ekle</Text>
              </Pressable>
              <Text style={styles.help}>Yalnızca bu harekete eklenir. Programın değişmez.</Text>
              <View style={styles.moveActions}>
                {hasOtherMoves ? (
                  <Pressable accessibilityRole="button" disabled={saving || editingNote} onPress={() => void handleDeferExercise()} style={styles.secondaryBtn}>
                    <Text style={styles.secondaryBtnText}>Sona al (makine dolu)</Text>
                  </Pressable>
                ) : null}
                <Pressable accessibilityRole="button" disabled={saving || editingNote} onPress={() => void handleSkipExercise()} style={styles.skipMoveBtn}>
                  <Text style={styles.skipMoveText}>Bu hareketi atla</Text>
                </Pressable>
              </View>
              {announcement ? <Text accessibilityLiveRegion="polite" style={styles.help}>{announcement}</Text> : null}
              {validation ? <Text accessibilityRole="alert" style={styles.warning}>{validation}</Text> : null}
              <Pressable accessibilityRole="button" onPress={() => void finishSet()} disabled={saving || editingNote || !!start}
                accessibilityState={{ disabled: saving || editingNote || !!start, busy: saving }}
                style={[styles.completeSet, (saving || editingNote || !!start) && styles.disabled]}>
                <Text style={styles.completeText}>{saving ? 'Kaydediliyor…' : editingNote ? 'Önce notu kaydet veya vazgeç' : start ? 'Önce sayacı durdur' : next ? 'Seti tamamla  ✓' : 'Antrenmanı tamamla'}</Text>
              </Pressable>
            </View>
            {session?.last ? (
              <View style={styles.lastCard}>
                <Text style={styles.lastEyebrow}>SON KAYDEDİLEN SET</Text>
                <Text style={styles.lastSummary}>
                  {session.last.exerciseName} · {session.last.setNumber}. set · {String(session.last.weight).replace('.', ',')} kg × {session.last.durationSeconds ? `${session.last.durationSeconds} sn` : `${session.last.reps} tekrar`}
                </Text>
                {editingLast ? (
                  <View style={styles.lastEditRow}>
                    <TextInput accessibilityLabel="Son set ağırlık" value={lastWeightDraft} onChangeText={setLastWeightDraft} keyboardType="decimal-pad" style={styles.lastInput} />
                    <TextInput accessibilityLabel={session.last.durationSeconds ? 'Son set süre' : 'Son set tekrar'} value={lastAmountDraft} onChangeText={setLastAmountDraft} keyboardType="number-pad" style={styles.lastInput} />
                    <Pressable accessibilityRole="button" disabled={saving} onPress={() => void handleSaveLastEdit()} style={styles.saveLastBtn}>
                      <Text style={styles.saveLastText}>Kaydet</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={saving} onPress={() => setEditingLast(false)} style={styles.secondaryBtn}>
                      <Text style={styles.secondaryBtnText}>Vazgeç</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.confirmActions}>
                    <Pressable accessibilityRole="button" disabled={saving} onPress={openEditLast} style={styles.secondaryBtn}>
                      <Text style={styles.secondaryBtnText}>Düzenle</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={saving} onPress={() => void handleUndoLast()} style={styles.skipMoveBtn}>
                      <Text style={styles.skipMoveText}>Geri al</Text>
                    </Pressable>
                  </View>
                )}
                {lastNotice ? <Text accessibilityLiveRegion="polite" style={styles.help}>{lastNotice}</Text> : null}
              </View>
            ) : null}
            <ExerciseNote key={exercise.planId} id={exercise.id} onEditing={setEditingNote} />
            <Text style={styles.nextLabel}>{next ? 'SIRADAKİ SET' : 'SON SET'}</Text>
            <Text style={styles.nextMove}>{next ? `${bilingualExerciseName(next.move)} · ${next.setNumber}. set` : 'Bu seti kaydettiğinde antrenman tamamlanacak.'}</Text>
              {next && next.move.id !== exercise.id && <Text style={styles.target}>{equipmentSummary(next.move)}</Text>}
          </>
        ) : <Text style={styles.title}>Antrenman hazırlanıyor…</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: { alignSelf: 'center', flexGrow: 1, gap: 15, maxWidth: 600, padding: 20, paddingTop: 12, width: '100%' },
  exit: { color: colors.muted, fontSize: 12, fontWeight: '800' },
  topRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  cancelLink: { color: '#FFB4AC', fontSize: 12, fontWeight: '800' },
  confirmBox: { backgroundColor: 'rgba(197, 78, 68, 0.14)', borderColor: 'rgba(197, 78, 68, 0.45)', borderRadius: radius.control, borderWidth: 1, gap: 10, padding: 12 },
  confirmText: { color: colors.ink, fontSize: 12, lineHeight: 18 },
  confirmActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dangerBtn: { backgroundColor: colors.danger, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  dangerBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  secondaryBtn: { backgroundColor: colors.soft, borderRadius: radius.pill, paddingHorizontal: 13, paddingVertical: 8 },
  secondaryBtnText: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  moveActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  skipMoveBtn: { backgroundColor: 'rgba(197, 78, 68, 0.2)', borderRadius: radius.pill, paddingHorizontal: 13, paddingVertical: 8 },
  skipMoveText: { color: '#FFB4AC', fontSize: 12, fontWeight: '800' },
  inputMuted: { color: colors.muted, fontSize: 14 },
  lastCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, gap: 8, padding: 14 },
  lastEyebrow: { color: colors.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  lastSummary: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  lastEditRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lastInput: { backgroundColor: colors.dark, borderColor: colors.line, borderRadius: 10, borderWidth: 1, color: colors.ink, fontSize: 14, fontWeight: '800', height: 38, minWidth: 74, paddingHorizontal: 10, textAlign: 'center' },
  saveLastBtn: { backgroundColor: colors.accent, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  saveLastText: { color: colors.background, fontSize: 12, fontWeight: '900' },
  eyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 1.1 },
  progressTrack: { backgroundColor: colors.line, borderRadius: radius.pill, height: 7, overflow: 'hidden' },
  progressFill: { backgroundColor: colors.accent, height: 7 },
  warmupBox: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, overflow: 'hidden' },
  warmupToggle: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 11 },
  warmupToggleTitle: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  warmupToggleChevron: { color: colors.accentDark, fontSize: 14, fontWeight: '900' },
  warmupBody: { borderTopColor: colors.line, borderTopWidth: 1, gap: 8, padding: 12 },
  warmupNote: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  rampRow: { alignItems: 'flex-start', backgroundColor: colors.dark, borderColor: colors.line, borderRadius: 12, borderWidth: 1, flexDirection: 'row', gap: 10, padding: 10 },
  rampRowDone: { backgroundColor: 'rgba(198, 243, 107, 0.1)', borderColor: 'rgba(198, 243, 107, 0.4)' },
  rampBadge: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: 9, height: 26, justifyContent: 'center', width: 26 },
  rampBadgeDone: { backgroundColor: colors.accent },
  rampBadgeText: { color: colors.accentDark, fontSize: 11, fontWeight: '900' },
  rampBadgeTextDone: { color: colors.background },
  rampCopy: { flex: 1, gap: 2 },
  rampTitle: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  rampDetail: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  rirBox: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, gap: 5, padding: 11 },
  rirHeading: { color: colors.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  rirLine: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  rirTag: { color: colors.ink, fontWeight: '900' },
  rirSafety: { color: '#FFB994', fontSize: 11, fontWeight: '700', marginTop: 2 },
  moveCount: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1.2, marginTop: 12 },
  title: { color: colors.ink, fontSize: 29, fontWeight: '900', letterSpacing: -0.8, lineHeight: 34 },
  englishTitle: { color: colors.muted, fontSize: 15, fontWeight: '700', lineHeight: 20, marginTop: -10 },
  detailLink: { color: colors.accentDark, fontSize: 12, fontWeight: '800' },
  target: { color: colors.muted, fontSize: 12 },
  setCard: { backgroundColor: colors.dark, borderRadius: radius.card, gap: 17, marginTop: 12, padding: 20 },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  kind: { flexGrow: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, backgroundColor: colors.soft, borderRadius: 12 },
  activeKind: { backgroundColor: colors.accent },
  kindText: { color: colors.ink, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  activeText: { color: colors.background },
  append: { color: colors.accent, fontWeight: '800', textAlign: 'center', paddingVertical: 13, borderWidth: 1, borderColor: colors.line, borderRadius: 12 },
  help: { fontSize: 13, lineHeight: 18, color: colors.muted },
  setLabel: { color: colors.accent, fontSize: 11, fontWeight: '900', letterSpacing: 1.4 },
  inputs: { flexDirection: 'row', gap: 12 },
  inputGroup: { flex: 1, gap: 7 },
  inputLabel: { color: '#B7C2BA', fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  input: { backgroundColor: colors.surface, borderRadius: radius.control, color: colors.ink, fontSize: 22, fontWeight: '900', height: 60, paddingHorizontal: 14, textAlign: 'center' },
  rest: { alignItems: 'center', backgroundColor: '#FFFFFF12', borderRadius: radius.control, gap: 5, padding: 13 },
  restLabel: { color: '#D4DAD5', fontSize: 9, fontWeight: '900', letterSpacing: 1.4 },
  restTime: { color: colors.accent, fontSize: 32, fontWeight: '900' },
  skip: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', padding: 14 },
  completeSet: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: radius.control, padding: 15 },
  disabled: { opacity: 0.6 },
  completeText: { color: colors.background, fontSize: 13, fontWeight: '900' },
  warning: { color: '#FFB4AB', fontSize: 14, lineHeight: 20 },
  nextLabel: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1.2, marginTop: 10 },
  nextMove: { color: colors.ink, fontSize: 13, fontWeight: '700' },
  doneCard: { alignItems: 'center', backgroundColor: colors.dark, borderRadius: radius.card, gap: 13, marginTop: 80, padding: 26 },
  doneIcon: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: 30, color: colors.background, fontSize: 28, fontWeight: '900', height: 58, overflow: 'hidden', paddingTop: 11, textAlign: 'center', width: 58 },
  doneTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  doneText: { color: '#D4DAD5', fontSize: 13, lineHeight: 20, textAlign: 'center' },
  doneButton: { backgroundColor: colors.accent, borderRadius: radius.control, color: colors.background, fontSize: 13, fontWeight: '900', overflow: 'hidden', paddingHorizontal: 18, paddingVertical: 13 },
});
