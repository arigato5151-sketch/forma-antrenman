import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSQLiteContext } from 'expo-sqlite';

import { ExerciseCard } from '@/components/ExerciseCard';
import catalogOptions from '../../../assets/catalog/catalog-options.json';
import { getExercises, setExerciseFavorite } from '@/db/database';
import type { Exercise } from '@/data/types';
import { equipmentLabel, muscleLabel } from '@/data/labels';
import type { ExerciseFilters } from '@/db/database';
import { colors, radius } from '@/theme';

type CatalogOptions = {
  muscles: string[];
  equipment: string[];
};

const options = catalogOptions as CatalogOptions;
const visibleMuscles = options.muscles.filter((muscle, index) =>
  options.muscles.findIndex((candidate) => muscleLabel(candidate) === muscleLabel(muscle)) === index,
);

export default function LibraryScreen() {
  const db = useSQLiteContext();
  const [search, setSearch] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<string | null>(null);
  const [selectedEquipment, setSelectedEquipment] = useState<string | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);

  const filters = useMemo<ExerciseFilters>(() => ({
    search,
    muscle: selectedMuscle,
    equipment: selectedEquipment,
    favoritesOnly,
  }), [favoritesOnly, search, selectedEquipment, selectedMuscle]);

  const refresh = useCallback(async () => {
    try {
      setExercises(await getExercises(db, filters));
    } finally {
      setLoading(false);
    }
  }, [db, filters]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const toggleFavorite = useCallback(async (exercise: Exercise) => {
    await setExerciseFavorite(db, exercise.id, !exercise.isFavorite);
    await refresh();
  }, [db, refresh]);

  const listHeader = (
    <View style={styles.headerContent}>
      <View style={styles.topline}>
        <View style={styles.brandMark}><Text style={styles.brandMarkText}>F</Text></View>
        <Text style={styles.brand}>FORMA</Text>
        <Text style={styles.offline}>ÇEVRİMDIŞI</Text>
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

      <View style={styles.sectionHeading}>
        <Text style={styles.sectionTitle}>Egzersizler</Text>
        <Pressable
          onPress={() => setFavoritesOnly((current) => !current)}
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
          onChangeText={setSearch}
          placeholder="Hareket ara"
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
          returnKeyType="search"
          accessibilityLabel="Egzersiz ara"
        />
        {search.length > 0 ? (
          <Pressable onPress={() => setSearch('')} accessibilityLabel="Aramayı temizle">
            <Text style={styles.clearSearch}>×</Text>
          </Pressable>
        ) : null}
      </View>

      <Text style={styles.filterLabel}>KAS GRUBU</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <FilterChip label="Tümü" selected={selectedMuscle === null} onPress={() => setSelectedMuscle(null)} />
        {visibleMuscles.map((muscle) => (
          <FilterChip
            key={muscle}
            label={muscleLabel(muscle)}
            selected={selectedMuscle === muscle}
            onPress={() => setSelectedMuscle((current) => current === muscle ? null : muscle)}
          />
        ))}
      </ScrollView>
      <Text style={[styles.filterLabel, styles.equipmentLabel]}>EKİPMAN</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <FilterChip label="Tümü" selected={selectedEquipment === null} onPress={() => setSelectedEquipment(null)} />
        {options.equipment.map((equipment) => (
          <FilterChip
            key={equipment}
            label={equipmentLabel(equipment)}
            selected={selectedEquipment === equipment}
            onPress={() => setSelectedEquipment((current) => current === equipment ? null : equipment)}
          />
        ))}
      </ScrollView>
      <View style={styles.resultsHeading}>
        <Text style={styles.resultsTitle}>{favoritesOnly ? 'Kaydedilenler' : 'Tüm hareketler'}</Text>
        <Text style={styles.resultsCount}>{exercises.length} sonuç</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={exercises}
        keyExtractor={(exercise) => exercise.id}
        renderItem={({ item }) => <ExerciseCard exercise={item} onToggleFavorite={toggleFavorite} />}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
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
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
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
  brandMarkText: { color: colors.ink, fontSize: 18, fontWeight: '900' },
  brand: { color: colors.ink, fontSize: 13, fontWeight: '900', letterSpacing: 2 },
  offline: { backgroundColor: colors.soft, borderRadius: radius.pill, color: colors.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1, marginLeft: 'auto', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 6 },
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
  favoriteFilterTextActive: { color: '#FFFFFF' },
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
  chipTextSelected: { color: colors.ink, fontWeight: '900' },
  resultsHeading: { alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10, marginTop: 22 },
  resultsTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  resultsCount: { color: colors.muted, fontSize: 11 },
  empty: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 44 },
  emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
  emptyText: { color: colors.muted, fontSize: 12, marginTop: 7, textAlign: 'center' },
});
