import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius } from '@/theme';

const repdbLicenseUrl = 'https://github.com/RepDB/exercise-dataset/blob/main/LICENSE-DATA.md';
const wgerLicenseUrls = [
  { label: 'Creative Commons BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/' },
  { label: 'Creative Commons BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  { label: 'CC0 1.0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' },
];
const freeLicenseUrl = 'https://github.com/yuhonas/free-exercise-db/blob/main/LICENSE';

function LicenseLink({ label, url }: { label: string; url: string }) {
  return (
    <Pressable onPress={() => void Linking.openURL(url)} style={styles.licenseLink} accessibilityRole="link">
      <Text style={styles.licenseLinkText}>{label}</Text>
      <Text style={styles.external}>↗</Text>
    </Pressable>
  );
}

export default function SettingsScreen() {
  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.brandRow}>
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>F</Text></View>
          <Text style={styles.brand}>FORMA</Text>
        </View>
        <Text style={styles.eyebrow}>UYGULAMA</Text>
        <Text style={styles.title}>Ayarlar</Text>

        <View style={styles.offlineCard}>
          <Text style={styles.offlineIcon}>◉</Text>
          <View style={styles.offlineCopy}>
            <Text style={[styles.cardTitle, styles.offlineCardTitle]}>Verilerin bu cihazda</Text>
            <Text style={styles.cardBody}>Egzersiz kütüphanesi çevrimdışı kullanılabilir. Bu ilk sürümde hesap veya sunucu yok.</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Hakkında ve lisanslar</Text>
        <View style={styles.licenseCard}>
          <Text style={styles.licenseSource}>REPDB · EGZERSİZ VERİSİ VE GÖRSELLER</Text>
          <Text style={styles.cardTitle}>RepDB Free Tier License v1.0</Text>
          <Text style={styles.cardBody}>RepDB verisi ve eşleştirilmiş başlangıç/tepe görselleri uygulama içinde, ticari kullanım dahil kullanılabilir. Görünür atıf gerekir. Veri seti veya türetilmiş veri seti olarak yeniden dağıtılamaz.</Text>
          <Pressable onPress={() => void Linking.openURL(repdbLicenseUrl)} style={styles.attribution}>
            <Text style={styles.attributionText}>Exercise data by RepDB (repdb.co)</Text>
            <Text style={styles.external}>↗</Text>
          </Pressable>
          <LicenseLink label="RepDB lisansının tam metni" url={repdbLicenseUrl} />
        </View>

        <View style={styles.licenseCard}>
          <Text style={styles.licenseSource}>WGER · KAS, EKİPMAN VE KATEGORİ</Text>
          <Text style={styles.cardTitle}>Eşleşen kaydın lisansını kontrol et</Text>
          <Text style={styles.cardBody}>Yalnızca metaveri kullanılır; wger görselleri uygulamaya alınmaz. Eşleşen kaydın yazarı, kaynakları ve lisansı egzersiz detayında gösterilir. Lisans koşulları kayda göre değişebilir; ayrıntı için hareket detayındaki bağlantıyı ve lisans metnini incele.</Text>
          {wgerLicenseUrls.map((license) => <LicenseLink key={license.label} label={license.label} url={license.url} />)}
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
          <View style={styles.aboutRow}><Text style={styles.aboutLabel}>İnternet bağlantısı</Text><Text style={styles.aboutValue}>Gerekmez</Text></View>
          <Text style={styles.aboutNote}>Egzersiz kataloğu ve görseller uygulamayla birlikte gelir. Programlar ve antrenman kayıtları cihazındaki yerel veritabanında tutulur.</Text>
        </View>

        <View style={styles.note}>
          <Text style={styles.noteTitle}>Egzersiz bilgisi</Text>
          <Text style={styles.noteText}>Hareket açıklamaları genel bilgilendirme içindir. Yeni bir programa başlamadan önce sağlık uzmanına danış.</Text>
        </View>
        <Text style={styles.version}>FORMA · TÜM HAKLARI SAKLIDIR · KAYNAKLAR KENDİ LİSANS KOŞULLARINA TABİDİR</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: { alignSelf: 'center', gap: 14, maxWidth: 720, paddingBottom: 32, paddingHorizontal: 20, paddingTop: 12, width: '100%' },
  brandRow: { alignItems: 'center', flexDirection: 'row', gap: 9, marginBottom: 16 },
  brandMark: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: 10, height: 30, justifyContent: 'center', width: 30 },
  brandMarkText: { color: colors.ink, fontSize: 18, fontWeight: '900' },
  brand: { color: colors.ink, fontSize: 13, fontWeight: '900', letterSpacing: 2 },
  eyebrow: { color: colors.muted, fontSize: 10, fontWeight: '900', letterSpacing: 1.5 },
  title: { color: colors.ink, fontSize: 32, fontWeight: '900', letterSpacing: -1, marginTop: -10 },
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
  note: { backgroundColor: '#F8EBD8', borderRadius: radius.control, padding: 16 },
  noteTitle: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  noteText: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  version: { color: colors.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1, marginTop: 8, textAlign: 'center' },
});
