import { useCallback, useState } from 'react';
import { Link, useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/provider';
import { getResumeSummary, type ResumeSummary } from '@/db/database';
import { useSQLiteContext } from '@/db/provider';
import { colors, radius } from '@/theme';

type Props = {
  compact?: boolean;
};

function firstName(fullName?: string | null): string {
  const trimmed = fullName?.trim();
  if (!trimmed) return '';
  return trimmed.split(/\s+/)[0] ?? trimmed;
}

export function ResumeBanner({ compact = false }: Props) {
  const db = useSQLiteContext();
  const { account } = useAuth();
  const [summary, setSummary] = useState<ResumeSummary | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getResumeSummary(db)
        .then((data) => {
          if (active) setSummary(data);
        })
        .catch(() => {
          if (active) setSummary(null);
        });
      return () => {
        active = false;
      };
    }, [db]),
  );

  if (!summary) return null;

  const { activeSession, latestProgram } = summary;
  const greetingName = firstName(account?.fullName);

  if (activeSession) {
    const totalSets = Math.max(1, activeSession.totalSets);
    const done = Math.min(totalSets, activeSession.completedSets);
    const percent = Math.round((done / totalSets) * 100);
    return (
      <Link href={{ pathname: '/workout/[id]', params: { id: activeSession.sessionId } }} asChild>
        <Pressable accessibilityRole="button" style={styles.activeCard}>
          <View style={styles.topRow}>
            <Text style={styles.eyebrow}>
              {greetingName ? `${greetingName} · ` : ''}YARIM KALAN ANTRENMAN
            </Text>
            <Text style={styles.badge}>
              {done}/{activeSession.totalSets} set
            </Text>
          </View>
          <Text style={styles.title} numberOfLines={1}>
            {activeSession.programName} · {activeSession.dayName}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${percent}%` }]} />
          </View>
          <View style={styles.footerRow}>
            <Text style={styles.hint}>Kaldığın yerden kesintisiz devam et</Text>
            <Text style={styles.cta}>Antrenmana devam et →</Text>
          </View>
        </Pressable>
      </Link>
    );
  }

  if (compact || !latestProgram) return null;

  return (
    <Link href={{ pathname: '/program/[id]', params: { id: latestProgram.id } }} asChild>
      <Pressable accessibilityRole="button" style={styles.programCard}>
        <View style={styles.programCopy}>
          <Text style={styles.eyebrow}>
            {greetingName ? `HOŞ GELDİN, ${greetingName.toLocaleUpperCase('tr-TR')}` : 'KALDIĞIN YERDEN'}
          </Text>
          <Text style={styles.programTitle} numberOfLines={1}>
            Son programın: {latestProgram.name}
          </Text>
        </View>
        <Text style={styles.arrow}>›</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  activeCard: {
    backgroundColor: 'rgba(198, 243, 107, 0.12)',
    borderColor: colors.accent,
    borderRadius: radius.card,
    borderWidth: 1,
    gap: 9,
    padding: 16,
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  eyebrow: {
    color: colors.accentDark,
    flex: 1,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  badge: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    color: colors.background,
    fontSize: 11,
    fontWeight: '900',
    overflow: 'hidden',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  title: {
    color: colors.ink,
    fontSize: 17,
    fontWeight: '900',
  },
  progressTrack: {
    backgroundColor: colors.soft,
    borderRadius: radius.pill,
    height: 6,
    overflow: 'hidden',
  },
  progressFill: {
    backgroundColor: colors.accent,
    height: 6,
  },
  footerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  hint: {
    color: colors.muted,
    fontSize: 11,
  },
  cta: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '900',
  },
  programCard: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: radius.card,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    padding: 15,
  },
  programCopy: {
    flex: 1,
    gap: 4,
  },
  programTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '800',
  },
  arrow: {
    color: colors.accentDark,
    fontSize: 26,
    fontWeight: '700',
  },
});
