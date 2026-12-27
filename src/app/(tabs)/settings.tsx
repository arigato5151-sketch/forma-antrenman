import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { testGeminiConnection } from '@/ai/gemini';
import {
  clearGeminiApiKey,
  DEFAULT_GEMINI_MODEL,
  FALLBACK_GEMINI_MODELS,
  GEMINI_API_KEY_STUDIO_URL,
  readGeminiSettings,
  saveGeminiSettings,
  type GeminiModelOption,
} from '@/ai/settings';
import { SCIENCE_REFERENCES } from '@/data/fitnessScience';
import { useSQLiteContext } from '@/db/provider';
import { colors, radius } from '@/theme';

const repdbLicenseUrl = 'https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md';
const freeLicenseUrl = 'https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE';

type StatusNotice = { kind: 'ok' | 'error'; message: string } | null;

function LicenseLink({ label, url }: { label: string; url: string }) {
  return (
    <Pressable onPress={() => void Linking.openURL(url)} style={styles.licenseLink} accessibilityRole="link">
      <Text style={styles.licenseLinkText}>{label}</Text>
      <Text style={styles.external}>↗</Text>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const [apiKey, setApiKey] = useState('');
  const [savedKey, setSavedKey] = useState('');
  const [model, setModel] = useState(DEFAULT_GEMINI_MODEL);
  const [models, setModels] = useState<GeminiModelOption[]>([...FALLBACK_GEMINI_MODELS]);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<StatusNotice>(null);

  const loadSettings = useCallback(async () => {
    const current = await readGeminiSettings(db);
    setApiKey(current.apiKey);
    setSavedKey(current.apiKey);
    setModel(current.model);
    setModels(current.cachedModels.length > 0 ? current.cachedModels : [...FALLBACK_GEMINI_MODELS]);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void loadSettings();
    }, [loadSettings]),
  );

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const trimmed = apiKey.trim();
      await saveGeminiSettings(db, { apiKey: trimmed, model });
      setApiKey(trimmed);
      setSavedKey(trimmed);
      setNotice({
        kind: 'ok',
        message: trimmed
          ? 'Gemini ayarları cihazında kaydedildi. Artık Koç sekmesini kullanabilirsin.'
          : 'API anahtarı temizlendi.',
      });
    } catch {
      setNotice({ kind: 'error', message: 'Ayarlar kaydedilemedi. Tekrar dene.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      setNotice({ kind: 'error', message: 'Test etmek için önce Gemini API anahtarını gir.' });
      return;
    }
    setTesting(true);
    setNotice(null);
    try {
      const result = await testGeminiConnection(trimmed, model);
      await saveGeminiSettings(db, {
        apiKey: trimmed,
        model: result.model,
        cachedModels: result.models,
      });
      setApiKey(trimmed);
      setSavedKey(trimmed);
      setModel(result.model);
      setModels(result.models);
      setNotice({
        kind: 'ok',
        message: `Bağlantı doğrulandı (${result.model}). Hesabındaki ${result.models.length} model yüklendi ve ayarların kaydedildi.`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Bağlantı testi başarısız oldu.';
      setNotice({ kind: 'error', message });
    } finally {
      setTesting(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    setNotice(null);
    try {
      await clearGeminiApiKey(db);
      setApiKey('');
      setSavedKey('');
      setModel(DEFAULT_GEMINI_MODEL);
      setModels([...FALLBACK_GEMINI_MODELS]);
      setNotice({ kind: 'ok', message: 'API anahtarı bu cihazdan silindi.' });
    } catch {
      setNotice({ kind: 'error', message: 'Anahtar silinemedi. Tekrar dene.' });
    } finally {
      setSaving(false);
    }
  };

  const isConnected = savedKey.length > 0;
  const busy = saving || testing;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>F</Text></View>
          <Text style={styles.brand}>FORMA</Text>
        </View>
        <Text style={styles.eyebrow}>UYGULAMA</Text>
        <Text style={styles.title}>Ayarlar</Text>

        <View style={styles.aiCard}>
          <View style={styles.aiHeader}>
            <View style={styles.aiTitleBlock}>
              <Text style={styles.licenseSource}>YAPAY ZEKA · KENDİ ÜCRETSİZ ANAHTARIN</Text>
              <Text style={styles.cardTitle}>Gemini Antrenman Koçu</Text>
            </View>
            <View style={[styles.badge, isConnected ? styles.badgeActive : styles.badgeIdle]}>
              <Text style={[styles.badgeText, isConnected ? styles.badgeTextActive : styles.badgeTextIdle]}>
                {isConnected ? 'Bağlı' : 'Kurulum gerekli'}
              </Text>
            </View>
          </View>

          <Text style={styles.cardBody}>
            Google AI Studio üzerinden ücretsiz Gemini API anahtarı oluşturup aşağıya yapıştırarak Koç sekmesini açabilirsin. Anahtarın yalnızca bu cihazda tutulur ve istekler doğrudan Google Gemini sunucusuna gider.
          </Text>

          <Pressable
            onPress={() => void Linking.openURL(GEMINI_API_KEY_STUDIO_URL)}
            style={styles.studioButton}
            accessibilityRole="link"
          >
            <Text style={styles.studioButtonText}>Google AI Studio&apos;dan ücretsiz anahtar al</Text>
            <Text style={styles.external}>↗</Text>
          </Pressable>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Gemini API Anahtarı</Text>
            <View style={styles.keyInputRow}>
              <TextInput
                accessibilityLabel="Gemini API Anahtarı"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!busy}
                onChangeText={setApiKey}
                placeholder="AQ.... veya AIza..."
                placeholderTextColor={colors.muted}
                secureTextEntry={!showKey}
                style={styles.keyInput}
                value={apiKey}
              />
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => setShowKey((prev) => !prev)}
                style={styles.toggleButton}
              >
                <Text style={styles.toggleButtonText}>{showKey ? 'Gizle' : 'Göster'}</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Model</Text>
            <View style={styles.modelList}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: model === DEFAULT_GEMINI_MODEL }}
                disabled={busy}
                onPress={() => setModel(DEFAULT_GEMINI_MODEL)}
                style={[styles.modelOption, model === DEFAULT_GEMINI_MODEL && styles.modelOptionSelected]}
              >
                <View style={styles.modelOptionHead}>
                  <Text style={[styles.modelLabel, model === DEFAULT_GEMINI_MODEL && styles.modelLabelSelected]}>
                    Otomatik (Önerilen)
                  </Text>
                  {model === DEFAULT_GEMINI_MODEL ? <Text style={styles.modelCheck}>✓</Text> : null}
                </View>
                <Text style={[styles.modelDesc, model === DEFAULT_GEMINI_MODEL && styles.modelDescSelected]}>
                  Hesabındaki en uygun güncel Gemini modelini otomatik seçer
                </Text>
              </Pressable>

              {models.map((item) => {
                const selected = model === item.id;
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    disabled={busy}
                    onPress={() => setModel(item.id)}
                    style={[styles.modelOption, selected && styles.modelOptionSelected]}
                  >
                    <View style={styles.modelOptionHead}>
                      <Text style={[styles.modelLabel, selected && styles.modelLabelSelected]}>{item.label}</Text>
                      {selected ? <Text style={styles.modelCheck}>✓</Text> : null}
                    </View>
                    <Text style={[styles.modelDesc, selected && styles.modelDescSelected]} numberOfLines={2}>
                      {item.id}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {notice ? (
            <View style={[styles.noticeBox, notice.kind === 'ok' ? styles.noticeOk : styles.noticeError]}>
              <Text style={notice.kind === 'ok' ? styles.noticeOkText : styles.noticeErrorText}>{notice.message}</Text>
            </View>
          ) : null}

          <View style={styles.actionsRow}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void handleSave()}
              style={[styles.primaryButton, busy && styles.disabled]}
            >
              {saving ? (
                <ActivityIndicator color={colors.background} size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>Kaydet</Text>
              )}
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={busy || !apiKey.trim()}
              onPress={() => void handleTest()}
              style={[styles.secondaryButton, (busy || !apiKey.trim()) && styles.disabled]}
            >
              {testing ? (
                <ActivityIndicator color={colors.ink} size="small" />
              ) : (
                <Text style={styles.secondaryButtonText}>Bağlantıyı test et</Text>
              )}
            </Pressable>

            {isConnected ? (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void handleClear()}
                style={[styles.dangerButton, busy && styles.disabled]}
              >
                <Text style={styles.dangerButtonText}>Sil</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.offlineCard}>
          <Text style={styles.offlineIcon}>◉</Text>
          <View style={styles.offlineCopy}>
            <Text style={[styles.cardTitle, styles.offlineCardTitle]}>Verilerin bu cihazda</Text>
            <Text style={styles.cardBody}>Egzersiz kütüphanesi, programların ve geçmişin çevrimdışı çalışır. Hesap gerekmez; yalnızca Koç sekmesini kullandığında mesajların kendi anahtarınla Gemini&apos;ye iletilir.</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Bilimsel temel ve kaynaklar</Text>
        {SCIENCE_REFERENCES.map((ref) => (
          <View key={ref.title} style={styles.licenseCard}>
            <Text style={styles.licenseSource}>{ref.source}</Text>
            <Text style={styles.cardTitle}>{ref.title}</Text>
            <Text style={styles.cardBody}>{ref.summary}</Text>
          </View>
        ))}

        <Text style={styles.sectionTitle}>Hakkında ve lisanslar</Text>
        <View style={styles.licenseCard}>
          <Text style={styles.licenseSource}>REPDB · EGZERSİZ VERİSİ</Text>
          <Text style={styles.cardTitle}>RepDB Free Tier License v1.0</Text>
          <Text style={styles.cardBody}>RepDB egzersiz verisi uygulama içinde, ticari kullanım dahil kullanılabilir. Görünür atıf gerekir. Veri seti veya türetilmiş veri seti olarak yeniden dağıtılamaz. 3D animasyonların kaynağı aşağıda ayrıca belirtilmiştir.</Text>
          <Pressable onPress={() => void Linking.openURL(repdbLicenseUrl)} style={styles.attribution}>
            <Text style={styles.attributionText}>Exercise data by RepDB (repdb.co)</Text>
            <Text style={styles.external}>↗</Text>
          </Pressable>
          <LicenseLink label="RepDB lisansının tam metni" url={repdbLicenseUrl} />
        </View>

        <View style={styles.licenseCard}>
          <Text style={styles.licenseSource}>SKETCHFAB · FREE STANDARD</Text>
          <Text style={styles.cardTitle}>Egzersiz animasyonları</Text>
          <Text style={styles.cardBody}>3D model: Male Muscular Anatomy – dakarmirajendra (Sketchfab). Animasyon ve kas vurguları: FORMA.</Text>
        </View>

        <View style={styles.licenseCard}>
          <Text style={styles.licenseSource}>FREE-EXERCISE-DB · BAZI TALİMATLAR</Text>
          <Text style={styles.cardTitle}>The Unlicense</Text>
          <Text style={styles.cardBody}>Yalnızca eşleşen egzersizlerin talimat metni kullanılır. Bu kaynağın görselleri kullanılmaz.</Text>
          <LicenseLink label="The Unlicense metni" url={freeLicenseUrl} />
        </View>

        <View style={styles.aboutCard}>
          <Text style={styles.sectionTitle}>Uygulama bilgisi</Text>
          <View style={styles.aboutRow}><Text style={styles.aboutLabel}>Sürüm</Text><Text style={styles.aboutValue}>1.0.0 · MVP</Text></View>
          <View style={styles.aboutRow}><Text style={styles.aboutLabel}>Veri saklama</Text><Text style={styles.aboutValue}>Bu cihazda · SQLite</Text></View>
          <View style={styles.aboutRow}><Text style={styles.aboutLabel}>Yapay Zeka</Text><Text style={styles.aboutValue}>{isConnected ? `Gemini · ${model === 'auto' ? 'Otomatik' : model}` : 'İsteğe bağlı · Kendi anahtarın'}</Text></View>
          <Text style={styles.aboutNote}>Egzersiz kataloğu ve görseller uygulamayla birlikte gelir. Programlar ve antrenman kayıtları cihazındaki yerel veritabanında tutulur.</Text>
        </View>

        <View style={styles.note}>
          <Text style={styles.noteTitle}>Egzersiz bilgisi</Text>
          <Text style={styles.noteText}>Hareket açıklamaları ve yapay zeka önerileri genel bilgilendirme içindir. Yeni bir programa başlamadan önce sağlık uzmanına danış.</Text>
        </View>
        <Text style={styles.version}>© FORMA · Egzersiz verisi: RepDB (repdb.co)</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: { alignSelf: 'center', gap: 14, maxWidth: 720, paddingBottom: 32, paddingHorizontal: 20, paddingTop: 12, width: '100%' },
  brandRow: { alignItems: 'center', flexDirection: 'row', gap: 9, marginBottom: 16 },
  brandMark: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: 10, height: 30, justifyContent: 'center', width: 30 },
  brandMarkText: { color: colors.background, fontSize: 18, fontWeight: '900' },
  brand: { color: colors.ink, fontSize: 13, fontWeight: '900', letterSpacing: 2 },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 32, fontWeight: '900', letterSpacing: -1, marginTop: -10 },
  aiCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, gap: 13, padding: 18 },
  aiHeader: { alignItems: 'flex-start', flexDirection: 'row', gap: 10, justifyContent: 'space-between' },
  aiTitleBlock: { flex: 1 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  badgeActive: { backgroundColor: 'rgba(198, 243, 107, 0.16)' },
  badgeIdle: { backgroundColor: colors.soft },
  badgeText: { fontSize: 11, fontWeight: '800' },
  badgeTextActive: { color: colors.accent },
  badgeTextIdle: { color: colors.muted },
  studioButton: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: colors.soft, borderRadius: radius.pill, flexDirection: 'row', gap: 8, paddingHorizontal: 13, paddingVertical: 10 },
  studioButtonText: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  fieldGroup: { gap: 8 },
  fieldLabel: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  keyInputRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  keyInput: { backgroundColor: colors.dark, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, color: colors.ink, flex: 1, fontSize: 13, height: 46, paddingHorizontal: 13 },
  toggleButton: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: radius.control, height: 46, justifyContent: 'center', paddingHorizontal: 14 },
  toggleButtonText: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  modelList: { gap: 8 },
  modelOption: { backgroundColor: colors.dark, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, gap: 4, padding: 12 },
  modelOptionSelected: { backgroundColor: 'rgba(198, 243, 107, 0.12)', borderColor: colors.accent },
  modelOptionHead: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  modelLabel: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  modelLabelSelected: { color: colors.accent },
  modelCheck: { color: colors.accent, fontSize: 14, fontWeight: '900' },
  modelDesc: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  modelDescSelected: { color: colors.ink },
  noticeBox: { borderRadius: radius.control, padding: 12 },
  noticeOk: { backgroundColor: 'rgba(198, 243, 107, 0.14)' },
  noticeError: { backgroundColor: 'rgba(197, 78, 68, 0.2)' },
  noticeOkText: { color: colors.accent, fontSize: 12, fontWeight: '700', lineHeight: 18 },
  noticeErrorText: { color: '#FFB4AC', fontSize: 12, fontWeight: '700', lineHeight: 18 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryButton: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: radius.control, flexGrow: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 16 },
  primaryButtonText: { color: colors.background, fontSize: 13, fontWeight: '900' },
  secondaryButton: { alignItems: 'center', backgroundColor: colors.soft, borderRadius: radius.control, flexGrow: 1, justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  secondaryButtonText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  dangerButton: { alignItems: 'center', backgroundColor: 'rgba(197, 78, 68, 0.22)', borderRadius: radius.control, justifyContent: 'center', minHeight: 44, paddingHorizontal: 14 },
  dangerButtonText: { color: '#FFB4AC', fontSize: 13, fontWeight: '800' },
  disabled: { opacity: 0.5 },
  offlineCard: { alignItems: 'flex-start', backgroundColor: colors.dark, borderRadius: radius.card, flexDirection: 'row', gap: 12, padding: 18 },
  offlineIcon: { color: colors.accent, fontSize: 22, fontWeight: '900' },
  offlineCopy: { flex: 1, gap: 5 },
  cardTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' },
  cardBody: { color: colors.muted, fontSize: 12, lineHeight: 19, marginTop: 5 },
  offlineCardTitle: { color: '#FFFFFF' },
  sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: '900', marginTop: 8 },
  licenseCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, padding: 17 },
  licenseSource: { color: colors.accentDark, fontSize: 9, fontWeight: '900', letterSpacing: 1.15, marginBottom: 9 },
  attribution: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: colors.soft, borderRadius: radius.pill, flexDirection: 'row', gap: 8, marginTop: 13, paddingHorizontal: 12, paddingVertical: 9 },
  attributionText: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  external: { color: colors.accentDark, fontSize: 14, fontWeight: '900' },
  licenseLink: { alignItems: 'center', alignSelf: 'flex-start', flexDirection: 'row', gap: 7, marginTop: 11, paddingVertical: 3 },
  licenseLinkText: { color: colors.accentDark, fontSize: 11, fontWeight: '800', textDecorationLine: 'underline' },
  aboutCard: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, gap: 11, padding: 17 },
  aboutRow: { alignItems: 'center', borderBottomColor: colors.line, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 9 },
  aboutLabel: { color: colors.muted, fontSize: 11 },
  aboutValue: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  aboutNote: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  note: { backgroundColor: '#2B2620', borderColor: '#4A3E2D', borderRadius: radius.control, borderWidth: 1, padding: 16 },
  noteTitle: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  noteText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  version: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1, marginTop: 8, textAlign: 'center' },
});
