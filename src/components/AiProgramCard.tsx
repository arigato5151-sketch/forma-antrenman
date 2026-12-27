import { Link, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getCatalogExerciseSummary, type AiGeneratedProgram } from '@/ai/programBuilder';
import { ExerciseThumb } from '@/components/ExerciseMedia';
import { saveGeneratedProgram } from '@/db/database';
import { useSQLiteContext } from '@/db/provider';
import { colors, radius } from '@/theme';

type Props = {
  program: AiGeneratedProgram;
};

export function AiProgramCard({ program }: Props) {
  const db = useSQLiteContext();
  const [name, setName] = useState(program.name);
  const [saving, setSaving] = useState(false);
  const [savedProgramId, setSavedProgramId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const totalExercises = program.days.reduce((sum, day) => sum + day.exercises.length, 0);

  const handleSave = async () => {
    if (saving || savedProgramId || !name.trim()) return;
    setSaving(true);
    setError('');
    try {
      const createdId = await saveGeneratedProgram(db, {
        name: name.trim(),
        days: program.days.map((day) => ({
          name: day.name,
          exercises: day.exercises.map((item) => ({
            exerciseId: item.exerciseId,
            sets: item.sets,
            reps: item.reps,
            durationSeconds: item.durationSeconds,
            restSeconds: item.restSeconds,
          })),
        })),
      });
      setSavedProgramId(createdId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Program kaydedilemedi. Tekrar dene.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>HAZIR ANTRENMAN PROGRAMI</Text>
        <Text style={styles.meta}>
          {program.days.length} gün · {totalExercises} hareket
        </Text>
      </View>

      <TextInput
        accessibilityLabel="Program adı"
        editable={!saving && !savedProgramId}
        maxLength={80}
        onChangeText={setName}
        placeholder="Program adı"
        placeholderTextColor={colors.muted}
        style={styles.nameInput}
        value={name}
      />

      {program.summary ? <Text style={styles.summary}>{program.summary}</Text> : null}

      {program.skippedCount > 0 ? (
        <Text style={styles.warning}>
          Katalogla eşleşmeyen {program.skippedCount} hareket otomatik olarak çıkarıldı.
        </Text>
      ) : null}

      <View style={styles.daysList}>
        {program.days.map((day, dayIndex) => (
          <View key={`${dayIndex}-${day.name}`} style={styles.dayBox}>
            <Text style={styles.dayTitle}>{day.name}</Text>
            <View style={styles.exerciseList}>
              {day.exercises.map((item, exIndex) => {
                const info = getCatalogExerciseSummary(item.exerciseId);
                const prescriptionText = item.durationSeconds !== null
                  ? `${item.sets} set · ${item.durationSeconds} sn · ${item.restSeconds} sn dinlenme`
                  : `${item.sets} set · ${item.reps} tekrar · ${item.restSeconds} sn dinlenme`;
                return (
                  <Link
                    key={`${item.exerciseId}-${exIndex}`}
                    href={{ pathname: '/exercise/[id]', params: { id: item.exerciseId } }}
                    asChild
                  >
                    <Pressable accessibilityRole="button" style={styles.exerciseRow}>
                      <ExerciseThumb exerciseId={item.exerciseId} size={50} />
                      <View style={styles.exerciseBody}>
                        <View style={styles.exerciseHead}>
                          <Text style={styles.exerciseName}>{info?.name ?? item.exerciseId}</Text>
                          {info && info.englishName.toLocaleLowerCase('tr-TR') !== info.name.toLocaleLowerCase('tr-TR') ? (
                            <Text style={styles.exerciseEnglish}>{info.englishName}</Text>
                          ) : null}
                        </View>
                        <Text style={styles.exercisePrescription}>{prescriptionText}</Text>
                        {info ? (
                          <Text style={styles.exerciseMeta}>
                            {info.muscles} · {info.equipment}
                          </Text>
                        ) : null}
                        {item.note ? <Text style={styles.exerciseNote}>{item.note}</Text> : null}
                      </View>
                    </Pressable>
                  </Link>
                );
              })}
            </View>
          </View>
        ))}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {savedProgramId ? (
        <View style={styles.savedRow}>
          <Text style={styles.savedText}>✓ Programlarım listesine kaydedildi.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/program/[id]', params: { id: savedProgramId } })}
            style={styles.openButton}
          >
            <Text style={styles.openButtonText}>Programı aç ›</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={saving || !name.trim()}
          onPress={() => void handleSave()}
          style={[styles.saveButton, (saving || !name.trim()) && styles.disabled]}
        >
          {saving ? (
            <ActivityIndicator color={colors.background} size="small" />
          ) : (
            <Text style={styles.saveButtonText}>Programlarım&apos;a kaydet</Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.dark,
    borderColor: colors.accent,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: 12,
    padding: 15,
    width: '100%',
  },
  header: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  eyebrow: { color: colors.accent, fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  meta: { color: colors.muted, fontSize: 11, fontWeight: '800' },
  nameInput: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.control,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 15,
    fontWeight: '800',
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  summary: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  warning: { color: '#FFB994', fontSize: 11, lineHeight: 16 },
  daysList: { gap: 10 },
  dayBox: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: 8,
    padding: 12,
  },
  dayTitle: { color: colors.accent, fontSize: 13, fontWeight: '900' },
  exerciseList: { gap: 8 },
  exerciseRow: {
    alignItems: 'flex-start',
    borderTopColor: colors.line,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: 10,
    paddingTop: 8,
  },
  exerciseBody: { flex: 1, gap: 3 },
  exerciseHead: { gap: 1 },
  exerciseName: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  exerciseEnglish: { color: colors.muted, fontSize: 11 },
  exercisePrescription: { color: colors.accentDark, fontSize: 12, fontWeight: '800', marginTop: 2 },
  exerciseMeta: { color: colors.muted, fontSize: 11 },
  exerciseNote: { color: colors.ink, fontSize: 11, fontStyle: 'italic', lineHeight: 16, marginTop: 2 },
  error: { color: '#FFB4AC', fontSize: 12, fontWeight: '700' },
  saveButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: radius.control,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 16,
  },
  saveButtonText: { color: colors.background, fontSize: 14, fontWeight: '900' },
  savedRow: {
    alignItems: 'center',
    backgroundColor: 'rgba(198, 243, 107, 0.14)',
    borderRadius: radius.control,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
    padding: 12,
  },
  savedText: { color: colors.accent, fontSize: 12, fontWeight: '800' },
  openButton: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  openButtonText: { color: colors.background, fontSize: 12, fontWeight: '900' },
  disabled: { opacity: 0.45 },
});
