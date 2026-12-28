import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { pickBackupFileText } from '@/auth/backupFile';
import { useAuth } from '@/auth/provider';
import { colors, radius } from '@/theme';

type Tab = 'register' | 'signin';
type Notice = { kind: 'ok' | 'error'; message: string } | null;

export default function AuthScreen() {
  const params = useLocalSearchParams<{ intent?: string }>();
  const { accounts, counts, register, signIn, continueAsGuest, restoreBackup, mode } = useAuth();

  const isLinking = params.intent === 'link' || mode === 'guest';
  const [tab, setTab] = useState<Tab>(accounts.length > 0 ? 'signin' : 'register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [showPasteBackup, setShowPasteBackup] = useState(false);
  const [pasteJson, setPasteJson] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const hasExistingData =
    counts.programs > 0 || counts.sessions > 0 || counts.favorites > 0 || counts.notes > 0;

  const handleSubmit = async () => {
    setBusy(true);
    setNotice(null);
    try {
      if (tab === 'register') {
        await register({ fullName, email, password, confirmPassword });
      } else {
        await signIn({ email, password });
      }
      router.replace('/(tabs)');
    } catch (error) {
      setNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'İşlem tamamlanamadı. Tekrar deneyin.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleGuest = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await continueAsGuest();
      router.replace('/(tabs)');
    } catch {
      setNotice({ kind: 'error', message: 'Misafir modu başlatılamadı.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFromFile = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const content = await pickBackupFileText();
      if (!content) {
        setBusy(false);
        return;
      }
      const result = await restoreBackup(content);
      setNotice({
        kind: 'ok',
        message: result.restoredAccount
          ? `Yedek geri yüklendi (${result.restoredAccount.email}). Yönlendiriliyorsunuz…`
          : 'Yedek geri yüklendi. Yönlendiriliyorsunuz…',
      });
      router.replace('/(tabs)');
    } catch (error) {
      setNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Yedek dosyası okunamadı.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFromPaste = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const result = await restoreBackup(pasteJson);
      setPasteJson('');
      setShowPasteBackup(false);
      setNotice({
        kind: 'ok',
        message: result.restoredAccount
          ? `Yedek geri yüklendi (${result.restoredAccount.email}). Yönlendiriliyorsunuz…`
          : 'Yedek geri yüklendi. Yönlendiriliyorsunuz…',
      });
      router.replace('/(tabs)');
    } catch (error) {
      setNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Yapıştırılan yedek doğrulanamadı.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {isLinking ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
              style={styles.backRow}
            >
              <Text style={styles.backText}>‹ Geri dön</Text>
            </Pressable>
          ) : null}

          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>F</Text>
            </View>
            <Text style={styles.brand}>FORMA</Text>
          </View>

          <Text style={styles.eyebrow}>YEREL HESAP VE DEVAMLILIK</Text>
          <Text style={styles.title}>
            {tab === 'register' ? 'Hesap oluştur,\nkaldığın yerden devam et.' : 'Tekrar hoş geldin.'}
          </Text>
          <Text style={styles.subtitle}>
            Hesabın ve tüm antrenman geçmişin yalnızca bu cihazda güvenle tutulur. JSON yedeği ile güncelleme veya cihaz değişikliğinde verilerini taşıyabilirsin.
          </Text>

          {hasExistingData && mode !== 'account' ? (
            <View style={styles.dataBanner}>
              <Text style={styles.dataBannerTitle}>Mevcut cihaz verilerin korunacak</Text>
              <Text style={styles.dataBannerText}>
                {counts.programs} program · {counts.sessions} antrenman · {counts.favorites} favori · {counts.notes} not. Hesap oluşturduğunda veya giriş yaptığında bu veriler hesabına otomatik aktarılır.
              </Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <View style={styles.tabs}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === 'register' }}
                disabled={busy}
                onPress={() => {
                  setTab('register');
                  setNotice(null);
                }}
                style={[styles.tab, tab === 'register' && styles.tabActive]}
              >
                <Text style={[styles.tabText, tab === 'register' && styles.tabTextActive]}>
                  Kayıt Ol
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === 'signin' }}
                disabled={busy}
                onPress={() => {
                  setTab('signin');
                  setNotice(null);
                }}
                style={[styles.tab, tab === 'signin' && styles.tabActive]}
              >
                <Text style={[styles.tabText, tab === 'signin' && styles.tabTextActive]}>
                  Giriş Yap
                </Text>
              </Pressable>
            </View>

            {tab === 'signin' && accounts.length > 0 ? (
              <View style={styles.savedAccountsBox}>
                <Text style={styles.fieldLabel}>Bu cihazdaki kayıtlı hesaplar</Text>
                <View style={styles.chipWrap}>
                  {accounts.map((item) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => setEmail(item.email)}
                      style={[
                        styles.accountChip,
                        email.trim().toLowerCase() === item.email.toLowerCase() && styles.accountChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.accountChipText,
                          email.trim().toLowerCase() === item.email.toLowerCase() && styles.accountChipTextActive,
                        ]}
                      >
                        {item.fullName} · {item.email}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {tab === 'register' ? (
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Ad Soyad</Text>
                <TextInput
                  accessibilityLabel="Ad Soyad"
                  autoCapitalize="words"
                  editable={!busy}
                  onChangeText={setFullName}
                  placeholder="Örn. Ahmet Yılmaz"
                  placeholderTextColor={colors.muted}
                  style={styles.input}
                  value={fullName}
                />
              </View>
            ) : null}

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>E-posta</Text>
              <TextInput
                accessibilityLabel="E-posta"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!busy}
                keyboardType="email-address"
                onChangeText={setEmail}
                placeholder="ornek@posta.com"
                placeholderTextColor={colors.muted}
                style={styles.input}
                value={email}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Şifre</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  accessibilityLabel="Şifre"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!busy}
                  onChangeText={setPassword}
                  placeholder={tab === 'register' ? 'En az 6 karakter' : 'Şifrenizi girin'}
                  placeholderTextColor={colors.muted}
                  secureTextEntry={!showPassword}
                  style={styles.passwordInput}
                  value={password}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.toggleBtn}
                >
                  <Text style={styles.toggleBtnText}>{showPassword ? 'Gizle' : 'Göster'}</Text>
                </Pressable>
              </View>
            </View>

            {tab === 'register' ? (
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Şifre Tekrar</Text>
                <TextInput
                  accessibilityLabel="Şifre Tekrar"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!busy}
                  onChangeText={setConfirmPassword}
                  placeholder="Şifrenizi tekrar girin"
                  placeholderTextColor={colors.muted}
                  secureTextEntry={!showPassword}
                  style={styles.input}
                  value={confirmPassword}
                />
              </View>
            ) : null}

            {notice ? (
              <View style={[styles.notice, notice.kind === 'ok' ? styles.noticeOk : styles.noticeError]}>
                <Text style={notice.kind === 'ok' ? styles.noticeOkText : styles.noticeErrorText}>
                  {notice.message}
                </Text>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void handleSubmit()}
              style={[styles.primaryButton, busy && styles.disabled]}
            >
              {busy ? (
                <ActivityIndicator color={colors.background} size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {tab === 'register' ? 'Kayıt ol ve başla' : 'Giriş yap ve devam et'}
                </Text>
              )}
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void handleGuest()}
            style={[styles.guestButton, busy && styles.disabled]}
          >
            <Text style={styles.guestButtonText}>Şimdilik misafir olarak devam et</Text>
          </Pressable>

          <View style={styles.restoreCard}>
            <Text style={styles.restoreTitle}>Yedeğin mi var?</Text>
            <Text style={styles.restoreText}>
              Daha önce dışa aktardığın `.json` yedeğini seçerek hesabını ve tüm geçmişini geri yükleyebilirsin.
            </Text>
            <View style={styles.restoreActions}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void handleRestoreFromFile()}
                style={[styles.secondaryButton, busy && styles.disabled]}
              >
                <Text style={styles.secondaryButtonText}>Yedek dosyası seç (.json)</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => setShowPasteBackup((prev) => !prev)}
                style={[styles.textButton, busy && styles.disabled]}
              >
                <Text style={styles.textButtonText}>
                  {showPasteBackup ? 'Metin alanını gizle' : 'Metin olarak yapıştır'}
                </Text>
              </Pressable>
            </View>
            {showPasteBackup ? (
              <View style={styles.pasteBox}>
                <TextInput
                  accessibilityLabel="Yedek JSON metni"
                  multiline
                  editable={!busy}
                  onChangeText={setPasteJson}
                  placeholder='{"format":"forma-backup",...}'
                  placeholderTextColor={colors.muted}
                  style={styles.pasteInput}
                  value={pasteJson}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || !pasteJson.trim()}
                  onPress={() => void handleRestoreFromPaste()}
                  style={[styles.secondaryButton, (busy || !pasteJson.trim()) && styles.disabled]}
                >
                  <Text style={styles.secondaryButtonText}>Metinden geri yükle</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { backgroundColor: colors.background, flex: 1 },
  content: {
    alignSelf: 'center',
    gap: 14,
    maxWidth: 520,
    paddingBottom: 40,
    paddingHorizontal: 20,
    paddingTop: 18,
    width: '100%',
  },
  backRow: { alignSelf: 'flex-start', paddingVertical: 4 },
  backText: { color: colors.accentDark, fontSize: 13, fontWeight: '800' },
  brandRow: { alignItems: 'center', flexDirection: 'row', gap: 9, marginBottom: 4 },
  brandMark: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: 10,
    height: 30,
    justifyContent: 'center',
    width: 30,
  },
  brandMarkText: { color: colors.background, fontSize: 18, fontWeight: '900' },
  brand: { color: colors.ink, fontSize: 13, fontWeight: '900', letterSpacing: 2 },
  eyebrow: { color: colors.accentDark, fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '900', letterSpacing: -0.9, lineHeight: 35 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: -4 },
  dataBanner: {
    backgroundColor: 'rgba(198, 243, 107, 0.12)',
    borderColor: 'rgba(198, 243, 107, 0.4)',
    borderRadius: radius.control,
    borderWidth: 1,
    gap: 4,
    padding: 13,
  },
  dataBannerTitle: { color: colors.accent, fontSize: 12, fontWeight: '900' },
  dataBannerText: { color: colors.ink, fontSize: 12, lineHeight: 17 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: 13,
    padding: 18,
  },
  tabs: {
    backgroundColor: colors.dark,
    borderRadius: radius.control,
    flexDirection: 'row',
    gap: 6,
    padding: 4,
  },
  tab: {
    alignItems: 'center',
    borderRadius: 12,
    flex: 1,
    justifyContent: 'center',
    minHeight: 40,
  },
  tabActive: { backgroundColor: colors.accent },
  tabText: { color: colors.muted, fontSize: 13, fontWeight: '800' },
  tabTextActive: { color: colors.background, fontWeight: '900' },
  savedAccountsBox: { gap: 7 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  accountChip: {
    backgroundColor: colors.dark,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  accountChipActive: {
    backgroundColor: 'rgba(198, 243, 107, 0.14)',
    borderColor: colors.accent,
  },
  accountChipText: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  accountChipTextActive: { color: colors.accent },
  field: { gap: 6 },
  fieldLabel: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  input: {
    backgroundColor: colors.dark,
    borderColor: colors.line,
    borderRadius: radius.control,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 14,
    height: 48,
    paddingHorizontal: 13,
  },
  passwordRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  passwordInput: {
    backgroundColor: colors.dark,
    borderColor: colors.line,
    borderRadius: radius.control,
    borderWidth: 1,
    color: colors.ink,
    flex: 1,
    fontSize: 14,
    height: 48,
    paddingHorizontal: 13,
  },
  toggleBtn: {
    alignItems: 'center',
    backgroundColor: colors.soft,
    borderRadius: radius.control,
    height: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  toggleBtnText: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  notice: { borderRadius: radius.control, padding: 12 },
  noticeOk: { backgroundColor: 'rgba(198, 243, 107, 0.14)' },
  noticeError: { backgroundColor: 'rgba(197, 78, 68, 0.2)' },
  noticeOkText: { color: colors.accent, fontSize: 12, fontWeight: '700', lineHeight: 18 },
  noticeErrorText: { color: '#FFB4AC', fontSize: 12, fontWeight: '700', lineHeight: 18 },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: radius.control,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 16,
  },
  primaryButtonText: { color: colors.background, fontSize: 14, fontWeight: '900' },
  guestButton: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.control,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 16,
  },
  guestButtonText: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  restoreCard: {
    backgroundColor: colors.dark,
    borderColor: colors.line,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: 10,
    padding: 16,
  },
  restoreTitle: { color: colors.ink, fontSize: 14, fontWeight: '900' },
  restoreText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  restoreActions: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: colors.soft,
    borderRadius: radius.control,
    justifyContent: 'center',
    minHeight: 42,
    paddingHorizontal: 14,
  },
  secondaryButtonText: { color: colors.ink, fontSize: 12, fontWeight: '800' },
  textButton: { justifyContent: 'center', minHeight: 42, paddingHorizontal: 8 },
  textButtonText: { color: colors.accentDark, fontSize: 12, fontWeight: '800' },
  pasteBox: { gap: 8, marginTop: 4 },
  pasteInput: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.control,
    borderWidth: 1,
    color: colors.ink,
    fontSize: 12,
    minHeight: 96,
    padding: 12,
    textAlignVertical: 'top',
  },
  disabled: { opacity: 0.5 },
});
