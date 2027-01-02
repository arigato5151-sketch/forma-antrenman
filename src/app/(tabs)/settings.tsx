import Constants from 'expo-constants';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { exportCurrentBackup } from '@/auth/auth';
import { exportBackupToFile, makeBackupFilename } from '@/auth/backupFile';
import { useAuth } from '@/auth/provider';
import { useBackupImport, type RestoreBackupResult } from '@/auth/useBackupImport';
import { ACCOUNT_DELETION_URL, PRIVACY_POLICY_URL } from '@/cloud/sync';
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
import {
  clearOfflineVideoCache,
  downloadAllOfflineVideos,
  getOfflineVideoStats,
  type OfflineDownloadProgress,
  type OfflineVideoStats,
} from '@/data/videoCache';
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

function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'F';
  if (parts.length === 1) return parts[0].slice(0, 2).toLocaleUpperCase('tr-TR');
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toLocaleUpperCase('tr-TR');
}

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const {
    account,
    counts,
    cloudUser,
    cloudSyncing,
    lastSyncedAt,
    refresh: refreshAuth,
    updateProfile,
    changePassword,
    signOut,
    restoreBackup,
    cloudSignUp,
    cloudSignIn,
    cloudSignOut,
    cloudResetPassword,
    cloudDeleteAccount,
    syncNow,
  } = useAuth();
  const [cloudTab, setCloudTab] = useState<'signin' | 'signup'>('signin');
  const [cloudName, setCloudName] = useState('');
  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<StatusNotice>(null);
  const [deleteCloudConfirm, setDeleteCloudConfirm] = useState(false);
  const [accountNotice, setAccountNotice] = useState<StatusNotice>(null);
  const [accountBusyState, setAccountBusy] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  const [apiKey, setApiKey] = useState('');
  const [savedKey, setSavedKey] = useState('');
  const [model, setModel] = useState(DEFAULT_GEMINI_MODEL);
  const [models, setModels] = useState<GeminiModelOption[]>([...FALLBACK_GEMINI_MODELS]);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<StatusNotice>(null);

  const [videoStats, setVideoStats] = useState<OfflineVideoStats | null>(null);
  const [videoDownloading, setVideoDownloading] = useState(false);
  const [videoProgress, setVideoProgress] = useState<OfflineDownloadProgress | null>(null);
  const [videoNotice, setVideoNotice] = useState<StatusNotice>(null);
  const videoAbortRef = useRef<AbortController | null>(null);

  const refreshVideoStats = useCallback(async () => {
    const stats = await getOfflineVideoStats();
    setVideoStats(stats);
  }, []);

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
      void refreshAuth();
      void refreshVideoStats();
    }, [loadSettings, refreshAuth, refreshVideoStats]),
  );

  const handleDownloadOfflineVideos = async () => {
    if (videoDownloading) return;
    const controller = new AbortController();
    videoAbortRef.current = controller;
    setVideoDownloading(true);
    setVideoNotice(null);
    try {
      const result = await downloadAllOfflineVideos({
        signal: controller.signal,
        concurrency: 4,
        onProgress: (progress) => setVideoProgress(progress),
      });
      await refreshVideoStats();
      if (result.aborted) {
        setVideoNotice({ kind: 'ok', message: `İndirme durduruldu (${result.done}/${result.total} video cihazda).` });
      } else if (result.failed > 0) {
        setVideoNotice({
          kind: 'error',
          message: `${result.done}/${result.total} video indirildi, ${result.failed} video alınamadı. İnternet bağlantını kontrol edip tekrar dene.`,
        });
      } else {
        setVideoNotice({ kind: 'ok', message: `Tüm ${result.total} egzersiz videosu çevrimdışı kullanım için indirildi.` });
      }
    } finally {
      videoAbortRef.current = null;
      setVideoDownloading(false);
    }
  };

  const handleStopOfflineVideos = () => {
    videoAbortRef.current?.abort();
  };

  const handleClearOfflineVideos = async () => {
    setVideoNotice(null);
    await clearOfflineVideoCache();
    setVideoProgress(null);
    await refreshVideoStats();
    setVideoNotice({ kind: 'ok', message: 'İndirilen video önbelleği temizlendi.' });
  };

  const handleSaveProfile = async () => {
    setAccountBusy(true);
    setAccountNotice(null);
    try {
      await updateProfile(profileName);
      setEditProfileOpen(false);
      setAccountNotice({ kind: 'ok', message: 'Profil adı güncellendi.' });
    } catch (error) {
      setAccountNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Profil güncellenemedi.',
      });
    } finally {
      setAccountBusy(false);
    }
  };

  const handleChangePassword = async () => {
    setAccountBusy(true);
    setAccountNotice(null);
    try {
      await changePassword(currentPw, newPw, confirmPw);
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPasswordOpen(false);
      setAccountNotice({ kind: 'ok', message: 'Şifreniz güncellendi.' });
    } catch (error) {
      setAccountNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Şifre değiştirilemedi.',
      });
    } finally {
      setAccountBusy(false);
    }
  };

  const handleExportBackup = async () => {
    setAccountBusy(true);
    setAccountNotice(null);
    try {
      const { json, email } = await exportCurrentBackup(db);
      const filename = makeBackupFilename(email);
      const result = await exportBackupToFile(json, filename);
      setAccountNotice({
        kind: 'ok',
        message:
          result.method === 'download'
            ? `Yedek dosyası indirildi: ${result.filename}`
            : `Yedek hazırlandı ve paylaşım penceresi açıldı: ${result.filename}`,
      });
    } catch (error) {
      setAccountNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Yedek dışa aktarılamadı.',
      });
    } finally {
      setAccountBusy(false);
    }
  };

  const hasWorkspaceData =
    counts.programs > 0 || counts.sessions > 0 || counts.favorites > 0 || counts.notes > 0;

  const handleImportSuccess = useCallback(
    async (result: RestoreBackupResult, source: 'file' | 'paste') => {
      if (source === 'paste') {
        setPasteText('');
        setPasteOpen(false);
      }
      await loadSettings();
      const label = result.restoredAccount?.email ?? result.backupProfile?.email;
      setAccountNotice({
        kind: 'ok',
        message: label
          ? `Yedek geri yüklendi (${label}): ${result.counts.programs} program, ${result.counts.sessions} antrenman.`
          : `Yedek geri yüklendi: ${result.counts.programs} program, ${result.counts.sessions} antrenman.`,
      });
    },
    [loadSettings],
  );

  const handleImportError = useCallback((message: string) => {
    setAccountNotice({ kind: 'error', message });
  }, []);

  const {
    busy: importBusy,
    pendingBackup,
    importFromFile,
    importFromPaste,
    confirmPendingImport,
    cancelPendingImport,
  } = useBackupImport({
    hasExistingData: hasWorkspaceData,
    restoreBackup,
    onSuccess: handleImportSuccess,
    onError: handleImportError,
  });

  const accountBusy = accountBusyState || importBusy;

  const handleImportBackupFile = async () => {
    setAccountNotice(null);
    await importFromFile();
  };

  const handleImportBackupPaste = async () => {
    setAccountNotice(null);
    await importFromPaste(pasteText);
  };

  const handleSignOut = async () => {
    setAccountBusy(true);
    setAccountNotice(null);
    try {
      await signOut();
      await loadSettings();
      setAccountNotice({
        kind: 'ok',
        message: 'Hesaptan çıkış yapıldı. Misafir olarak uygulamayı kullanmaya devam edebilirsin.',
      });
    } catch {
      setAccountNotice({ kind: 'error', message: 'Çıkış yapılırken bir sorun oluştu.' });
    } finally {
      setAccountBusy(false);
    }
  };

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

  const handleCloudAuthSubmit = async () => {
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      if (cloudTab === 'signup') {
        await cloudSignUp({ fullName: cloudName, email: cloudEmail, password: cloudPassword });
        setCloudNotice({
          kind: 'ok',
          message: 'Bulut hesabın oluşturuldu. E-posta onayı açıksa gelen kutunu kontrol et; verilerin girişte eşitlenir.',
        });
      } else {
        await cloudSignIn({ email: cloudEmail, password: cloudPassword });
        setCloudNotice({ kind: 'ok', message: 'Bulut hesabına giriş yapıldı ve verilerin eşitlendi.' });
      }
      setCloudPassword('');
    } catch (error) {
      setCloudNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Bulut işlemi başarısız oldu.',
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudResetPassword = async () => {
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      await cloudResetPassword(cloudEmail);
      setCloudNotice({ kind: 'ok', message: 'Şifre sıfırlama bağlantısı e-posta adresine gönderildi.' });
    } catch (error) {
      setCloudNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Şifre sıfırlama gönderilemedi.',
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudSync = async () => {
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      await syncNow();
      setCloudNotice({ kind: 'ok', message: 'Tüm verilerin bulutla eşitlendi.' });
    } catch (error) {
      setCloudNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Eşitleme başarısız oldu.',
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudSignOut = async () => {
    setCloudBusy(true);
    setCloudNotice(null);
    setDeleteCloudConfirm(false);
    try {
      await cloudSignOut();
      setCloudNotice({ kind: 'ok', message: 'Bulut oturumu kapatıldı. Yerel verilerin cihazında güvende.' });
    } catch (error) {
      setCloudNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Çıkış yapılamadı.',
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudDeleteAccount = async () => {
    setCloudBusy(true);
    setCloudNotice(null);
    try {
      await cloudDeleteAccount();
      setDeleteCloudConfirm(false);
      setCloudNotice({
        kind: 'ok',
        message: 'Bulut hesabın ve buluttaki tüm verilerin kalıcı olarak silindi. Cihazdaki yerel kayıtların korundu.',
      });
    } catch (error) {
      setCloudNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Bulut hesabı silinemedi. Tekrar dene.',
      });
    } finally {
      setCloudBusy(false);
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
              <Text style={styles.licenseSource}>BULUT · SUPABASE SENKRONİZASYONU VE AI KOÇ</Text>
              <Text style={styles.cardTitle}>
                {cloudUser ? 'Bulut hesabı bağlı' : 'Ücretsiz Bulut Hesabı'}
              </Text>
            </View>
            <View style={[styles.badge, cloudUser ? styles.badgeActive : styles.badgeIdle]}>
              <Text style={[styles.badgeText, cloudUser ? styles.badgeTextActive : styles.badgeTextIdle]}>
                {cloudUser ? (cloudSyncing ? 'Eşitleniyor' : 'Bağlı') : 'Opsiyonel'}
              </Text>
            </View>
          </View>
          {cloudUser ? (
            <>
              <Text style={styles.cardBody}>
                {cloudUser.email} · API anahtarı olmadan günlük 20 AI sohbet ve 3 program hakkı + çoklu cihaz eşitlemesi aktif.
              </Text>
              <View style={styles.statsBar}>
                <Text style={styles.statsText}>
                  Son eşitleme: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('tr-TR') : 'Henüz eşitlenmedi'}
                </Text>
              </View>
              <View style={styles.actionsRow}>
                <Pressable
                  accessibilityRole="button"
                  disabled={cloudBusy || cloudSyncing}
                  onPress={() => void handleCloudSync()}
                  style={[styles.primaryButton, (cloudBusy || cloudSyncing) && styles.disabled]}
                >
                  {cloudBusy || cloudSyncing ? (
                    <ActivityIndicator color={colors.background} size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Şimdi eşitle</Text>
                  )}
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={cloudBusy}
                  onPress={() => void handleCloudSignOut()}
                  style={[styles.secondaryButton, cloudBusy && styles.disabled]}
                >
                  <Text style={styles.secondaryButtonText}>Buluttan çık</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={cloudBusy}
                  onPress={() => {
                    setCloudNotice(null);
                    setDeleteCloudConfirm((prev) => !prev);
                  }}
                  style={[styles.dangerButton, cloudBusy && styles.disabled]}
                >
                  <Text style={styles.dangerButtonText}>Bulut hesabını sil</Text>
                </Pressable>
              </View>
              {deleteCloudConfirm ? (
                <View style={styles.confirmBox}>
                  <Text style={styles.confirmTitle}>Kalıcı hesap silme onayı</Text>
                  <Text style={styles.confirmText}>
                    Bulut hesabın, profilin ve buluttaki tüm program/antrenman kayıtların kalıcı olarak silinir. Bu işlem geri alınamaz.
                  </Text>
                  <View style={styles.actionsRow}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={cloudBusy}
                      onPress={() => void handleCloudDeleteAccount()}
                      style={[styles.dangerButton, cloudBusy && styles.disabled]}
                    >
                      <Text style={styles.dangerButtonText}>Evet, kalıcı olarak sil</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={cloudBusy}
                      onPress={() => setDeleteCloudConfirm(false)}
                      style={[styles.secondaryButton, cloudBusy && styles.disabled]}
                    >
                      <Text style={styles.secondaryButtonText}>Vazgeç</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </>
          ) : (
            <>
              <Text style={styles.cardBody}>
                İsteğe bağlı ücretsiz bulut hesabı açarak programlarını cihazlar arasında eşitleyebilir, şifreni sıfırlayabilir ve kendi API anahtarını eklemeden günlük limitli AI Koç&apos;u hemen kullanabilirsin.
              </Text>
              <View style={styles.actionsRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setCloudTab('signin')}
                  style={[styles.secondaryButton, cloudTab === 'signin' && styles.cloudTabActive]}
                >
                  <Text style={[styles.secondaryButtonText, cloudTab === 'signin' && styles.cloudTabTextActive]}>Giriş yap</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setCloudTab('signup')}
                  style={[styles.secondaryButton, cloudTab === 'signup' && styles.cloudTabActive]}
                >
                  <Text style={[styles.secondaryButtonText, cloudTab === 'signup' && styles.cloudTabTextActive]}>Hesap oluştur</Text>
                </Pressable>
              </View>
              {cloudTab === 'signup' ? (
                <TextInput
                  accessibilityLabel="Bulut ad soyad"
                  editable={!cloudBusy}
                  onChangeText={setCloudName}
                  placeholder="Ad Soyad"
                  placeholderTextColor={colors.muted}
                  style={styles.keyInput}
                  value={cloudName}
                />
              ) : null}
              <TextInput
                accessibilityLabel="Bulut e-posta"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!cloudBusy}
                keyboardType="email-address"
                onChangeText={setCloudEmail}
                placeholder="ornek@posta.com"
                placeholderTextColor={colors.muted}
                style={styles.keyInput}
                value={cloudEmail}
              />
              <TextInput
                accessibilityLabel="Bulut şifre"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!cloudBusy}
                onChangeText={setCloudPassword}
                placeholder="Şifre (en az 6 karakter)"
                placeholderTextColor={colors.muted}
                secureTextEntry
                style={styles.keyInput}
                value={cloudPassword}
              />
              <View style={styles.actionsRow}>
                <Pressable
                  accessibilityRole="button"
                  disabled={cloudBusy}
                  onPress={() => void handleCloudAuthSubmit()}
                  style={[styles.primaryButton, cloudBusy && styles.disabled]}
                >
                  {cloudBusy ? (
                    <ActivityIndicator color={colors.background} size="small" />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {cloudTab === 'signup' ? 'Bulut hesabı oluştur' : 'Buluta giriş yap'}
                    </Text>
                  )}
                </Pressable>
              </View>
              {cloudTab === 'signin' ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={cloudBusy}
                  onPress={() => void handleCloudResetPassword()}
                  style={styles.textLinkButton}
                >
                  <Text style={styles.textLinkText}>Şifremi unuttum</Text>
                </Pressable>
              ) : null}
            </>
          )}
          {cloudNotice ? (
            <View style={[styles.noticeBox, cloudNotice.kind === 'ok' ? styles.noticeOk : styles.noticeError]}>
              <Text style={cloudNotice.kind === 'ok' ? styles.noticeOkText : styles.noticeErrorText}>{cloudNotice.message}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.aiCard}>
          <View style={styles.aiHeader}>
            <View style={styles.accountIdentity}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{account ? initialsOf(account.fullName) : 'M'}</Text>
              </View>
              <View style={styles.aiTitleBlock}>
                <Text style={styles.licenseSource}>HESAP VE YEDEKLEME · YEREL</Text>
                <Text style={styles.cardTitle}>{account ? account.fullName : 'Misafir modu'}</Text>
                <Text style={styles.accountEmail}>
                  {account ? account.email : 'Verilerini korumak ve devam etmek için hesap aç'}
                </Text>
              </View>
            </View>
            <View style={[styles.badge, account ? styles.badgeActive : styles.badgeIdle]}>
              <Text style={[styles.badgeText, account ? styles.badgeTextActive : styles.badgeTextIdle]}>
                {account ? 'Kayıtlı' : 'Misafir'}
              </Text>
            </View>
          </View>

          <View style={styles.statsBar}>
            <Text style={styles.statsText}>
              {counts.programs} program · {counts.sessions} antrenman · {counts.favorites} favori · {counts.notes} not
            </Text>
          </View>

          {account ? (
            <View style={styles.actionsRow}>
              <Pressable
                accessibilityRole="button"
                disabled={accountBusy}
                onPress={() => {
                  setProfileName(account.fullName);
                  setEditProfileOpen((prev) => !prev);
                  setPasswordOpen(false);
                }}
                style={[styles.secondaryButton, accountBusy && styles.disabled]}
              >
                <Text style={styles.secondaryButtonText}>Profili düzenle</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={accountBusy}
                onPress={() => {
                  setPasswordOpen((prev) => !prev);
                  setEditProfileOpen(false);
                }}
                style={[styles.secondaryButton, accountBusy && styles.disabled]}
              >
                <Text style={styles.secondaryButtonText}>Şifre değiştir</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={accountBusy}
                onPress={() => void handleSignOut()}
                style={[styles.dangerButton, accountBusy && styles.disabled]}
              >
                <Text style={styles.dangerButtonText}>Çıkış yap</Text>
              </Pressable>
            </View>
          ) : (
            <Link href={{ pathname: '/auth', params: { intent: 'link' } }} asChild>
              <Pressable accessibilityRole="button" style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>Hesap oluştur veya giriş yap</Text>
              </Pressable>
            </Link>
          )}

          {account && editProfileOpen ? (
            <View style={styles.inlineForm}>
              <Text style={styles.fieldLabel}>Ad Soyad</Text>
              <TextInput
                accessibilityLabel="Yeni Ad Soyad"
                editable={!accountBusy}
                onChangeText={setProfileName}
                placeholder="Ad Soyad"
                placeholderTextColor={colors.muted}
                style={styles.keyInput}
                value={profileName}
              />
              <Pressable
                accessibilityRole="button"
                disabled={accountBusy}
                onPress={() => void handleSaveProfile()}
                style={[styles.primaryButton, accountBusy && styles.disabled]}
              >
                <Text style={styles.primaryButtonText}>Profili kaydet</Text>
              </Pressable>
            </View>
          ) : null}

          {account && passwordOpen ? (
            <View style={styles.inlineForm}>
              <Text style={styles.fieldLabel}>Şifre Değiştir</Text>
              <TextInput
                accessibilityLabel="Mevcut şifre"
                autoCapitalize="none"
                editable={!accountBusy}
                onChangeText={setCurrentPw}
                placeholder="Mevcut şifre"
                placeholderTextColor={colors.muted}
                secureTextEntry
                style={styles.keyInput}
                value={currentPw}
              />
              <TextInput
                accessibilityLabel="Yeni şifre"
                autoCapitalize="none"
                editable={!accountBusy}
                onChangeText={setNewPw}
                placeholder="Yeni şifre (en az 6 karakter)"
                placeholderTextColor={colors.muted}
                secureTextEntry
                style={styles.keyInput}
                value={newPw}
              />
              <TextInput
                accessibilityLabel="Yeni şifre tekrar"
                autoCapitalize="none"
                editable={!accountBusy}
                onChangeText={setConfirmPw}
                placeholder="Yeni şifre tekrar"
                placeholderTextColor={colors.muted}
                secureTextEntry
                style={styles.keyInput}
                value={confirmPw}
              />
              <Pressable
                accessibilityRole="button"
                disabled={accountBusy}
                onPress={() => void handleChangePassword()}
                style={[styles.primaryButton, accountBusy && styles.disabled]}
              >
                <Text style={styles.primaryButtonText}>Şifreyi güncelle</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.backupDivider} />

          <Text style={styles.cardBody}>
            Güncelleme veya cihaz değişikliğinde kaldığın yerden devam etmek için `.json` yedeği alabilir veya geri yükleyebilirsin. Gemini API anahtarın güvenlik nedeniyle yedek dosyasına dahil edilmez.
          </Text>

          <View style={styles.actionsRow}>
            <Pressable
              accessibilityRole="button"
              disabled={accountBusy}
              onPress={() => void handleExportBackup()}
              style={[styles.primaryButton, accountBusy && styles.disabled]}
            >
              {accountBusy ? (
                <ActivityIndicator color={colors.background} size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>JSON yedeğini dışa aktar</Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={accountBusy}
              onPress={() => void handleImportBackupFile()}
              style={[styles.secondaryButton, accountBusy && styles.disabled]}
            >
              <Text style={styles.secondaryButtonText}>Yedekten geri yükle</Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={accountBusy}
            onPress={() => setPasteOpen((prev) => !prev)}
            style={styles.textLinkButton}
          >
            <Text style={styles.textLinkText}>
              {pasteOpen ? 'Metin yapıştırma alanını gizle' : 'Yedek metni yapıştırarak geri yükle'}
            </Text>
          </Pressable>

          {pasteOpen ? (
            <View style={styles.inlineForm}>
              <TextInput
                accessibilityLabel="Yedek JSON metni"
                editable={!accountBusy}
                multiline
                onChangeText={setPasteText}
                placeholder='{"format":"forma-backup",...}'
                placeholderTextColor={colors.muted}
                style={styles.pasteInput}
                value={pasteText}
              />
              <Pressable
                accessibilityRole="button"
                disabled={accountBusy || !pasteText.trim()}
                onPress={() => void handleImportBackupPaste()}
                style={[styles.secondaryButton, (accountBusy || !pasteText.trim()) && styles.disabled]}
              >
                <Text style={styles.secondaryButtonText}>Metinden geri yükle</Text>
              </Pressable>
            </View>
          ) : null}

          {pendingBackup ? (
            <View style={styles.confirmBox}>
              <Text style={styles.confirmTitle}>Mevcut veriler üzerine yazılacak</Text>
              <Text style={styles.confirmText}>
                Bu cihazdaki {counts.programs} program, {counts.sessions} antrenman, {counts.favorites} favori ve {counts.notes} not silinip yedekteki ({pendingBackup.programs} program · {pendingBackup.sessions} antrenman{pendingBackup.email ? ` · ${pendingBackup.email}` : ''}) verilerle değiştirilecek.
              </Text>
              <View style={styles.actionsRow}>
                <Pressable
                  accessibilityRole="button"
                  disabled={accountBusy}
                  onPress={() => void confirmPendingImport()}
                  style={[styles.dangerButton, accountBusy && styles.disabled]}
                >
                  <Text style={styles.dangerButtonText}>Onayla ve geri yükle</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={accountBusy}
                  onPress={cancelPendingImport}
                  style={[styles.secondaryButton, accountBusy && styles.disabled]}
                >
                  <Text style={styles.secondaryButtonText}>Vazgeç</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {accountNotice ? (
            <View style={[styles.noticeBox, accountNotice.kind === 'ok' ? styles.noticeOk : styles.noticeError]}>
              <Text style={accountNotice.kind === 'ok' ? styles.noticeOkText : styles.noticeErrorText}>
                {accountNotice.message}
              </Text>
            </View>
          ) : null}
        </View>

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

        <View style={styles.aiCard}>
          <View style={styles.aiHeader}>
            <View style={styles.aiTitleBlock}>
              <Text style={styles.licenseSource}>MEDYA · CDN VE YEREL ÖNBELLEK</Text>
              <Text style={styles.cardTitle}>Çevrimdışı Video Paketi</Text>
            </View>
            {Platform.OS !== 'web' && videoStats ? (
              <View style={[styles.badge, videoStats.cachedCount >= videoStats.totalCount ? styles.badgeActive : styles.badgeIdle]}>
                <Text style={[styles.badgeText, videoStats.cachedCount >= videoStats.totalCount ? styles.badgeTextActive : styles.badgeTextIdle]}>
                  {videoStats.cachedCount}/{videoStats.totalCount}
                </Text>
              </View>
            ) : null}
          </View>
          {Platform.OS === 'web' ? (
            <Text style={styles.cardBody}>
              Web sürümünde egzersiz videoları CDN üzerinden isteğe bağlı yüklenir ve tarayıcı önbelleğinde saklanır. 2-poz hareket görselleri her zaman hazırdır.
            </Text>
          ) : (
            <>
              <Text style={styles.cardBody}>
                523 hareketin görselleri uygulamayla birlikte gelir. MP4 videolar ilk izlemede otomatik önbelleklenir; istersen tamamını Wi-Fi üzerinden önceden indirip internetsiz spor salonlarında kullanabilirsin.
              </Text>
              <View style={styles.statsBar}>
                <Text style={styles.statsText}>
                  {videoDownloading && videoProgress
                    ? `${videoProgress.done} / ${videoProgress.total} indirildi${videoProgress.failed > 0 ? ` · ${videoProgress.failed} hata` : ''} · ${(videoProgress.cachedBytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
                    : `${videoStats?.cachedCount ?? 0} / ${videoStats?.totalCount ?? 523} video cihazda · ${((videoStats?.cachedBytes ?? 0) / (1024 * 1024)).toFixed(1).replace('.', ',')} MB / ~104 MB`}
                </Text>
              </View>
              <View style={styles.videoProgressTrack}>
                <View
                  style={[
                    styles.videoProgressFill,
                    {
                      width: `${Math.min(
                        100,
                        Math.round(
                          (((videoDownloading && videoProgress ? videoProgress.done : videoStats?.cachedCount ?? 0) /
                            Math.max(1, videoStats?.totalCount ?? 523)) *
                            100),
                        ),
                      )}%`,
                    },
                  ]}
                />
              </View>
              {videoNotice ? (
                <View style={[styles.noticeBox, videoNotice.kind === 'ok' ? styles.noticeOk : styles.noticeError]}>
                  <Text style={videoNotice.kind === 'ok' ? styles.noticeOkText : styles.noticeErrorText}>{videoNotice.message}</Text>
                </View>
              ) : null}
              <View style={styles.actionsRow}>
                {videoDownloading ? (
                  <Pressable accessibilityRole="button" onPress={handleStopOfflineVideos} style={styles.dangerButton}>
                    <Text style={styles.dangerButtonText}>İndirmeyi durdur</Text>
                  </Pressable>
                ) : (
                  <Pressable accessibilityRole="button" onPress={() => void handleDownloadOfflineVideos()} style={styles.primaryButton}>
                    <Text style={styles.primaryButtonText}>Tüm videoları indir (Wi-Fi)</Text>
                  </Pressable>
                )}
                {!videoDownloading && (videoStats?.cachedCount ?? 0) > 0 ? (
                  <Pressable accessibilityRole="button" onPress={() => void handleClearOfflineVideos()} style={styles.secondaryButton}>
                    <Text style={styles.secondaryButtonText}>Önbelleği temizle</Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          )}
        </View>

        <View style={styles.offlineCard}>
          <Text style={styles.offlineIcon}>◉</Text>
          <View style={styles.offlineCopy}>
            <Text style={[styles.cardTitle, styles.offlineCardTitle]}>Verilerin bu cihazda</Text>
            <Text style={styles.cardBody}>Egzersiz kütüphanesi, yerel hesabın, programların ve geçmişin çevrimdışı çalışır. İstersen JSON yedeği alıp başka cihaza veya yeni kuruluma taşıyabilirsin; Koç sekmesini kullandığında mesajların kendi anahtarınla Gemini&apos;ye iletilir.</Text>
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
          <Pressable onPress={() => void Linking.openURL(repdbLicenseUrl)} style={styles.attribution} accessibilityRole="link">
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

        <Text style={styles.sectionTitle}>Gizlilik ve hesap hakları</Text>
        <View style={styles.licenseCard}>
          <Text style={styles.licenseSource}>GİZLİLİK VE VERİ KONTROLÜ</Text>
          <Text style={styles.cardTitle}>Gizlilik politikası ve hesap silme</Text>
          <Text style={styles.cardBody}>
            Forma reklam, izleyici veya veri satışı içermez. İsteğe bağlı bulut hesabını ve tüm bulut verilerini uygulama içinden veya web sayfasından istediğin zaman kalıcı olarak silebilirsin.
          </Text>
          <LicenseLink label="Gizlilik Politikası (Privacy Policy)" url={PRIVACY_POLICY_URL} />
          <LicenseLink label="Hesap ve Veri Silme Sayfası" url={ACCOUNT_DELETION_URL} />
        </View>

        <View style={styles.aboutCard}>
          <Text style={styles.sectionTitle}>Uygulama bilgisi</Text>
          <View style={styles.aboutRow}><Text style={styles.aboutLabel}>Sürüm</Text><Text style={styles.aboutValue}>{Constants.expoConfig?.version ?? '1.1.1'}</Text></View>
          <View style={styles.aboutRow}><Text style={styles.aboutLabel}>Veri saklama</Text><Text style={styles.aboutValue}>Bu cihazda · SQLite</Text></View>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Yapay Zeka</Text>
            <Text style={styles.aboutValue}>
              {isConnected
                ? `Gemini · ${model === 'auto' ? 'Otomatik' : model}`
                : cloudUser
                  ? 'Bulut AI Koçu (Günlük limitli)'
                  : 'İsteğe bağlı · Bulut veya kendi anahtarın'}
            </Text>
          </View>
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
  accountIdentity: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 12 },
  avatar: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: 16, height: 46, justifyContent: 'center', width: 46 },
  avatarText: { color: colors.background, fontSize: 16, fontWeight: '900' },
  accountEmail: { color: colors.muted, fontSize: 12, marginTop: 2 },
  statsBar: { backgroundColor: colors.dark, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 10 },
  statsText: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  inlineForm: { backgroundColor: colors.dark, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, gap: 9, padding: 12 },
  backupDivider: { backgroundColor: colors.line, height: 1, marginVertical: 2 },
  textLinkButton: { alignSelf: 'flex-start', paddingVertical: 4 },
  textLinkText: { color: colors.accentDark, fontSize: 12, fontWeight: '800' },
  pasteInput: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, color: colors.ink, fontSize: 12, minHeight: 92, padding: 12, textAlignVertical: 'top' },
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
  confirmBox: { backgroundColor: 'rgba(197, 78, 68, 0.14)', borderColor: 'rgba(197, 78, 68, 0.45)', borderRadius: radius.control, borderWidth: 1, gap: 9, padding: 12 },
  confirmTitle: { color: '#FFB4AC', fontSize: 12, fontWeight: '900' },
  confirmText: { color: colors.ink, fontSize: 12, lineHeight: 17 },
  videoProgressTrack: { backgroundColor: colors.soft, borderRadius: radius.pill, height: 7, overflow: 'hidden' },
  videoProgressFill: { backgroundColor: colors.accent, height: 7 },
  cloudTabActive: { backgroundColor: colors.accent },
  cloudTabTextActive: { color: colors.background, fontWeight: '900' },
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
