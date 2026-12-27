import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSQLiteContext } from '@/db/provider';
import { readNote, writeNote, type Note } from '@/db/trainingInsights';
import { colors, radius } from '@/theme';

type Props = { id: string; onEditing?: (editing: boolean) => void };

export function ExerciseNote({ id, onEditing }: Props) {
  const db = useSQLiteContext();
  const [note, setNote] = useState<Note | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const editing = draft !== null;

  useFocusEffect(useCallback(() => {
    if (editing) return;
    let active = true;
    void readNote(db, id).then(value => {
      if (active) setNote(value);
    }).catch(() => {
      if (active) {
        setNote(null);
        setMessage('Not okunamadı.');
      }
    });
    return () => { active = false; };
  }, [db, id, editing]));

  function edit(value: string | null) {
    setMessage('');
    setDraft(value);
    onEditing?.(value !== null);
  }

  async function save() {
    if (!note || draft === null || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const body = draft.trim();
      if (!await writeNote(db, id, { body, revision: note.revision })) {
        setMessage('Not başka bir ekranda değişti. İstersen taslağını kopyala. Güncel notu görmek için Vazgeç’e dokun.');
        return;
      }
      setNote({ body, revision: note.revision + 1 });
      edit(null);
      setMessage(body ? 'Not kaydedildi.' : 'Not silindi.');
    } catch {
      setMessage('Not kaydedilemedi. Taslağın burada, tekrar dene.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Egzersiz notum</Text>
      {editing ? (
        <>
          <TextInput multiline maxLength={1000} accessibilityLabel="Kişisel egzersiz notu"
            placeholder="Örneğin sehpa ayarı veya tutuş" placeholderTextColor={colors.muted}
            editable={!saving} value={draft} onChangeText={setDraft} style={styles.input} />
          <Text style={styles.hint}>Bu hareketin tüm programlarında görünür. {draft.length}/1000</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => edit(null)}>
              <Text style={styles.cancel}>Vazgeç</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={saving || (!draft.trim() && !note?.body)} onPress={() => void save()}>
              <Text style={styles.action}>{saving ? 'Kaydediliyor…' : !draft.trim() && note?.body ? 'Notu sil' : 'Notu kaydet'}</Text>
            </Pressable>
          </View>
        </>
      ) : note ? (
        <>
          <Text selectable style={note.body ? styles.body : styles.hint}>{note.body || 'Bu hareket için henüz notun yok.'}</Text>
          <Pressable accessibilityRole="button" onPress={() => edit(note.body)}>
            <Text style={styles.action}>{note.body ? 'Notu düzenle' : 'Not ekle'}</Text>
          </Pressable>
        </>
      ) : !message ? <Text style={styles.hint}>Not yükleniyor…</Text> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={styles.hint}>{message}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.control, padding: 16, gap: 8 },
  title: { fontSize: 16, fontWeight: '800', color: colors.ink },
  body: { color: colors.ink, fontSize: 15, lineHeight: 22 },
  hint: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  input: { color: colors.ink, backgroundColor: colors.background, padding: 12, borderRadius: 12,
    minHeight: 92, textAlignVertical: 'top', fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  action: { color: colors.accent, fontWeight: '800', paddingVertical: 14 },
  cancel: { color: colors.ink, paddingVertical: 14 },
});
