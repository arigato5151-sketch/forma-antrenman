import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useFocusEffect } from 'expo-router';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/provider';
import { ResumeBanner } from '@/components/ResumeBanner';
import { useSQLiteContext } from '@/db/provider';

import { ExerciseCard } from '@/components/ExerciseCard';
import catalogOptions from '../../../assets/catalog/catalog-options.json';
import { getExercises, setExerciseFavorite } from '@/db/database';
import type { Exercise } from '@/data/types';
import { equipmentFilters, filterLabel, matchesEquipment, muscleLabel } from '@/data/labels';
import { exerciseName } from '@/data/localization';
import type { ExerciseFilters } from '@/db/database';
import { colors, radius } from '@/theme';

type CatalogOptions = {
  muscles: string[];
  equipment: string[];
};

const options = catalogOptions as CatalogOptions;
const visibleMuscles = [...new Set(['calves', ...options.muscles.filter((muscle, index) =>
  options.muscles.findIndex((candidate) => muscleLabel(candidate) === muscleLabel(muscle)) === index,
)])];

export default function LibraryScreen() {
  const db = useSQLiteContext();
  const { account } = useAuth();
  const firstName = account?.fullName.trim().split(/\s+/)[0] ?? '';
  const [filters, setFilters] = useState<ExerciseFilters>({});
  const { search = '', muscle: selectedMuscle = null, equipment: selectedEquipment = null, favoritesOnly = false } = filters;
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const update = useCallback((patch: ExerciseFilters) => setFilters(previous => ({ ...previous, ...patch })), []);
  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState('');
  const filtered = Boolean(search || selectedEquipment || selectedMuscle || favoritesOnly);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 150);
    return () => clearTimeout(timer);
  }, [search]);

  const loadExercises = useCallback(async () => {
    setError('');
    try {
      const rows = await getExercises(db);
      setAllExercises(rows);
    } catch {
      setAllExercises([]);
      setError('Hareketler yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(useCallback(() => {
    void loadExercises();
  }, [loadExercises]));

  const exercises = useMemo(() => {
    const trimmed = debouncedSearch.trim();
    const english = trimmed.toLowerCase();
    const turkish = trimmed.toLocaleLowerCase('tr-TR');
    return allExercises.filter((e) => {
      if (favoritesOnly && !e.isFavorite) return false;
      if (selectedEquipment && !matchesEquipment(e, selectedEquipment)) return false;
      if (selectedMuscle) {
        const muscles = [...e.primaryMuscles, ...e.secondaryMuscles];
        const match = selectedMuscle === 'calves'
          ? muscles.some((m) => ['calves', 'gastrocnemius', 'soleus'].includes(m))
          : muscles.includes(selectedMuscle);
        if (!match) return false;
      }
      if (!trimmed) return true;
      return (
        e.name.toLowerCase().includes(english) ||
        e.description.toLowerCase().includes(english) ||
        exerciseName(e).toLocaleLowerCase('tr-TR').includes(turkish)
      );
    });
  }, [allExercises, debouncedSearch, favoritesOnly, selectedEquipment, selectedMuscle]);

  const toggleFavorite = useCallback(async (exercise: Exercise) => {
    const nextFav = !exercise.isFavorite;
    setAllExercises((prev) =>
      prev.map((item) => (item.id === exercise.id ? { ...item, isFavorite: nextFav } : item)),
    );
    try {
      await setExerciseFavorite(db, exercise.id, nextFav);
    } catch {
      setAllExercises((prev) =>
        prev.map((item) => (item.id === exercise.id ? { ...item, isFavorite: exercise.isFavorite } : item)),
      );
      setError('Favoriler güncellenemedi.');
    }
  }, [db]);

  const resetFilters = useCallback(() => {
    setFilters({});
    setDebouncedSearch('');
  }, []);

  const renderExerciseItem = useCallback(
    ({ item }: { item: Exercise }) => <ExerciseCard exercise={item} onToggleFavorite={toggleFavorite} />,
    [toggleFavorite],
  );

  const listHeader = useMemo(() => (
    <View style={styles.headerContent}>
      <View style={styles.topline}>
        <View style={styles.brandMark}><Text style={styles.brandMarkText}>F</Text></View>
        <Text style={styles.brand}>FORMA</Text>
        <Link
          href={account ? '/(tabs)/settings' : { pathname: '/auth', params: { intent: 'link' } }}
          asChild
        >
          <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.accountPill, account && styles.accountPillActive])}>
            <Text style={[styles.accountPillText, account && styles.accountPillTextActive]} numberOfLines={1}>
              {account ? `● ${firstName || 'Hesabım'}` : 'Misafir · Hesap aç'}
            </Text>
          </Pressable>
        </Link>
      </View>
      <View style={styles.hero}>
        <View style={styles.heroBadge}><View style={styles.heroDot} /><Text style={styles.heroBadgeText}>HAREKET KÜTÜPHANESİ</Text></View>
        <Text style={styles.heroTitle}>Gücünü{ '\n' }harekete dönüştür.</Text>
        <Text style={styles.heroText}>Antrenmanına uygun hareketi bul, doğru formu öğren.</Text>
        <View style={styles.heroFooter}>
          <View>
            <Text style={styles.heroCount}>{exercises.length}</Text>
            <Text style={styles.heroCaption}>hareket listelendi</Text>
          </View>
          <Text style={styles.heroArrow}>↗</Text>
        </View>
      </View>
      <View style={styles.resumeWrap}>
        <ResumeBanner />
      </View>

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Egzersizler</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Favoriler"
          accessibilityState={{ selected: favoritesOnly }}
          onPress={() => update({ favoritesOnly: !favoritesOnly })}
          style={[styles.favoriteFilter, favoritesOnly && styles.favoriteFilterActive]}
        >
          <Text style={[styles.favoriteFilterText, favoritesOnly && styles.favoriteFilterTextActive]}>
            {favoritesOnly ? '★ Favoriler' : '☆ Favoriler'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.searchBox}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          value={search}
          onChangeText={value => update({ search: value })}
          placeholder="Hareket ara"
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
          returnKeyType="search"
          accessibilityLabel="Egzersiz ara"
        />
        {search.length > 0 ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => update({ search: '' })} accessibilityLabel="Aramayı temizle">
            <Text style={styles.clearSearch}>×</Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={styles.filterLabel}>KAS GRUBU</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <FilterChip label="Tümü" selected={selectedMuscle === null} onPress={() => update({ muscle: null })} />
        {visibleMuscles.map((muscle) => (
          <FilterChip
            key={muscle}
            label={muscleLabel(muscle)}
            selected={selectedMuscle === muscle}
            onPress={() => update({ muscle: selectedMuscle === muscle ? null : muscle })}
          />
        ))}
      </ScrollView>
      <Text style={[styles.filterLabel, styles.equipmentLabel]}>EKİPMAN</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <FilterChip label="Tümü" selected={selectedEquipment === null} onPress={() => update({ equipment: null })} />
        {equipmentFilters.map((equipment) => (
          <FilterChip
            key={equipment}
            label={filterLabel(equipment)}
            selected={selectedEquipment === equipment}
            onPress={() => update({ equipment: selectedEquipment === equipment ? null : equipment })}
          />
        ))}
      </ScrollView>
      <View style={styles.resultsHeading}>
        <Text style={styles.resultsTitle}>{favoritesOnly ? 'Kaydedilenler' : filtered ? 'Sonuçlar' : 'Tüm hareketler'}</Text>
        <Text accessibilityLiveRegion="polite" style={styles.resultsCount}>{loading ? 'Aranıyor…' : exercises.length + ' sonuç'}</Text>
      </View>
      {error ? (
        <Pressable accessibilityRole="button" onPress={() => void loadExercises()}>
          <Text accessibilityRole="alert" style={styles.reset}>{error} Yeniden yükle</Text>
        </Pressable>
      ) : null}
      {filtered ? (
        <Pressable accessibilityRole="button" onPress={resetFilters}>
          <Text style={styles.reset}>Aramayı ve filtreleri temizle</Text>
        </Pressable>
      ) : null}
    </View>
  ), [account, error, exercises.length, favoritesOnly, filtered, firstName, loadExercises, loading, resetFilters, search, selectedEquipment, selectedMuscle, update]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={exercises}
        keyExtractor={(exercise) => exercise.id}
        renderItem={renderExerciseItem}
        ListHeaderComponent={listHeader}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={error ? undefined :
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{loading ? 'Kütüphane yükleniyor…' : 'Hareket bulunamadı'}</Text>
            {!loading ? <Text style={styles.emptyText}>Aramayı veya filtreleri değiştirmeyi dene.</Text> : null}
          </View>
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        windowSize={8}
      />
    </SafeAreaView>
  );
}

type FilterChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
};

function FilterChip({ label, selected, onPress }: FilterChipProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  listContent: { alignSelf: 'center', maxWidth: 820, paddingBottom: 24, paddingHorizontal: 18, width: '100%' },
  headerContent: { paddingBottom: 8 },
  topline: { alignItems: 'center', flexDirection: 'row', gap: 9, paddingBottom: 18, paddingTop: 8 },
  brandMark: { alignItems: 'center', backgroundColor: colors.accent, borderRadius: 10, height: 30, justifyContent: 'center', width: 30 },
  brandMarkText: { color: colors.background, fontSize: 18, fontWeight: '900' },
  brand: { color: colors.ink, fontSize: 13, fontWeight: '900', letterSpacing: 2 },
  accountPill: { backgroundColor: colors.soft, borderColor: colors.line, borderRadius: radius.pill, borderWidth: 1, marginLeft: 'auto', maxWidth: 170, paddingHorizontal: 11, paddingVertical: 6 },
  accountPillActive: { backgroundColor: 'rgba(198, 243, 107, 0.14)', borderColor: 'rgba(198, 243, 107, 0.4)' },
  accountPillText: { color: colors.ink, fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  accountPillTextActive: { color: colors.accent },
  resumeWrap: { marginBottom: 20, marginTop: -8 },
  hero: { backgroundColor: colors.dark, borderRadius: 28, marginBottom: 24, overflow: 'hidden', padding: 22 },
  heroBadge: { alignItems: 'center', alignSelf: 'flex-start', backgroundColor: '#FFFFFF1C', borderRadius: radius.pill, flexDirection: 'row', gap: 7, paddingHorizontal: 10, paddingVertical: 7 },
  heroDot: { backgroundColor: colors.accent, borderRadius: radius.pill, height: 7, width: 7 },
  heroBadgeText: { color: colors.accent, fontSize: 9, fontWeight: '900', letterSpacing: 1.3 },
  heroTitle: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', letterSpacing: -1, lineHeight: 38, marginTop: 19 },
  heroText: { color: '#D4DAD5', fontSize: 14, lineHeight: 21, marginTop: 9, maxWidth: 290 },
  heroFooter: { alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between', marginTop: 21 },
  heroCount: { color: colors.accent, fontSize: 27, fontWeight: '900' },
  heroCaption: { color: '#D4DAD5', fontSize: 11 },
  heroArrow: { color: colors.accent, fontSize: 28, fontWeight: '700' },
  sectionHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { color: colors.ink, fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  favoriteFilter: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 8 },
  favoriteFilterActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  favoriteFilterText: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  favoriteFilterTextActive: { color: colors.background },
  searchBox: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.control, borderWidth: 1, flexDirection: 'row', height: 54, marginBottom: 18, paddingHorizontal: 14 },
  searchIcon: { color: colors.muted, fontSize: 26, marginRight: 9 },
  searchInput: { color: colors.ink, flex: 1, fontSize: 14, height: '100%' },
  clearSearch: { color: colors.muted, fontSize: 24, paddingHorizontal: 4 },
  filterLabel: { color: colors.muted, fontSize: 9, fontWeight: '900', letterSpacing: 1.3, marginBottom: 8 },
  equipmentLabel: { marginTop: 13 },
  chips: { gap: 8, paddingBottom: 2 },
  chip: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: radius.pill, borderWidth: 1, paddingHorizontal: 13, paddingVertical: 9 },
  chipSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.ink, fontSize: 11, fontWeight: '700' },
  chipTextSelected: { color: colors.background, fontWeight: '900' },
  reset: { color: colors.accent, fontWeight: '700', fontSize: 14, paddingVertical: 14 },
  resultsHeading: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10, marginTop: 22 },
  resultsTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  resultsCount: { color: colors.muted, fontSize: 11 },
  empty: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 44 },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  emptyText: { color: colors.muted, fontSize: 12, marginTop: 7, textAlign: 'center' },
});
