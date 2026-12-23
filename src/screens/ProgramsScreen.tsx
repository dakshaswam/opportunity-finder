import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../state/AppContext';
import { RootNav } from '../navigation';
import { Opportunity, OpportunityKind } from '../types';
import { colors, radius } from '../theme';
import { Assessment } from '../lib/eligibility';
import { assessProgram, hiddenReason } from '../lib/opportunity';
import { DeadlineBucket, deadlineBucket, isOpen } from '../lib/dates';
import OpportunityCard from '../components/OpportunityCard';
import SourceBadge from '../components/SourceBadge';
import { MarkHint } from '../components/CardMark';

type Item = { o: Opportunity; a: Assessment };
type Bucket = DeadlineBucket | 'closed';
type Filter = 'all' | OpportunityKind;

const BUCKET_TITLES: Record<Bucket, string> = {
  week: 'Closing this week',
  month: 'Closing this month',
  later: 'Later',
  tba: 'Deadline not announced yet',
  closed: 'Already closed',
};
const BUCKET_ORDER: Bucket[] = ['week', 'month', 'later', 'tba', 'closed'];

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'internship', label: 'Internships' },
  { key: 'summer_program', label: 'Summer' },
  { key: 'startup', label: 'Startups' },
  { key: 'fellowship', label: 'Fellowships' },
  { key: 'other', label: 'Other' },
];

/**
 * Internships, summer programs, startup programs and fellowships. Programs that are explicitly
 * closed to UT students on a visa (U.S. citizens only, or another school's students only) are
 * tucked away behind a "show" link instead of mixed in.
 */
export default function ProgramsScreen() {
  const navigation = useNavigation<RootNav>();
  const { programs, programListings: listings, refreshPrograms, lastCheck, marks, toggleMark, addToReminders } = useApp();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [showHidden, setShowHidden] = useState(false);

  const { sections, shown, hidden, counts } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matching = programs.filter((o) => !q || `${o.name} ${o.host} ${o.description}`.toLowerCase().includes(q));
    const usable = matching.filter((o) => showHidden || !hiddenReason(o));
    const hidden = matching.length - matching.filter((o) => !hiddenReason(o)).length;

    const counts = new Map<Filter, number>([['all', usable.length]]);
    for (const o of usable) counts.set(o.category, (counts.get(o.category) ?? 0) + 1);

    const items: Item[] = usable
      .filter((o) => filter === 'all' || o.category === filter)
      .map((o) => ({ o, a: assessProgram(o) }));

    const byBucket = new Map<Bucket, Item[]>();
    for (const i of items) {
      const b: Bucket = isOpen(i.o.deadline) ? deadlineBucket(i.o.deadline) : 'closed';
      byBucket.set(b, [...(byBucket.get(b) ?? []), i]);
    }
    const sections = BUCKET_ORDER.filter((b) => byBucket.has(b)).map((b) => ({
      key: b,
      title: BUCKET_TITLES[b],
      data: byBucket
        .get(b)!
        // International-friendly first within each deadline group, then by deadline.
        .sort(
          (x, y) =>
            Number(y.o.eligibility === 'open_international') - Number(x.o.eligibility === 'open_international') ||
            (x.o.deadline ?? '9999').localeCompare(y.o.deadline ?? '9999') ||
            x.o.name.localeCompare(y.o.name),
        ),
    }));
    return { sections, shown: items.length, hidden, counts };
  }, [programs, query, filter, showHidden]);

  const newestVerified = programs.reduce<string | null>(
    (max, o) => (!max || o.lastVerified > max ? o.lastVerified : max),
    null,
  );

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Programs</Text>
        <SourceBadge source={listings.source} verifiedAt={lastCheck ?? newestVerified} />
      </View>
      <Text style={styles.subtitle}>Internships, summer programs, startup programs and fellowships</Text>
      <MarkHint />

      {listings.error && (
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>Couldn't refresh</Text>
          <Text style={styles.bannerBody}>{listings.error}</Text>
        </View>
      )}

      <View style={styles.searchWrap}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder="Search programs, companies, topics"
          placeholderTextColor={colors.faint}
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {FILTERS.filter((f) => f.key === 'all' || counts.get(f.key)).map((f) => {
          const on = filter === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => setFilter(f.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>
                {f.label} <Text style={[styles.chipCount, on && styles.chipTextOn]}>{counts.get(f.key) ?? 0}</Text>
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={styles.count}>
        {shown} {shown === 1 ? 'program' : 'programs'}
      </Text>
    </View>
  );

  const footer =
    hidden > 0 ? (
      <Pressable onPress={() => setShowHidden((v) => !v)} style={styles.hiddenNote} accessibilityRole="button">
        <Text style={styles.hiddenText}>
          {showHidden
            ? `Showing ${hidden} that say U.S. citizens only or another school's students only.`
            : `${hidden} hidden: they say U.S. citizens only or another school's students only.`}{' '}
          <Text style={styles.hiddenLink}>{showHidden ? 'Hide them' : 'Show them'}</Text>
        </Text>
      </Pressable>
    ) : undefined;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <SectionList
        sections={sections}
        keyExtractor={(i) => i.o.id}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={listings.loading && listings.source !== null}
            onRefresh={refreshPrograms}
            tintColor={colors.accent}
          />
        }
        renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{section.title}</Text>}
        renderItem={({ item }) => (
          <OpportunityCard
            opportunity={item.o}
            assessment={item.a}
            onPress={() => navigation.navigate('Opportunity', { id: item.o.id })}
            mark={marks[item.o.id]}
            onToggleDismiss={() => toggleMark(item.o.id, 'dismissed')}
            onToggleEntered={() => addToReminders(item.o)}
          />
        )}
        ListEmptyComponent={
          listings.loading && listings.source === null ? (
            <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{query ? 'No matches' : 'No programs yet'}</Text>
              <Text style={styles.emptyBody}>
                {query
                  ? 'Try a company name or a word like "summer" or "startup".'
                  : 'The scraper adds internships, summer programs and startup programs here as it finds them.'}
              </Text>
              {query ? (
                <Pressable style={styles.emptyButton} onPress={() => setQuery('')}>
                  <Text style={styles.emptyButtonText}>Clear search</Text>
                </Pressable>
              ) : null}
            </View>
          )
        }
        contentContainerStyle={{ paddingBottom: 32 }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 30, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  subtitle: { fontSize: 14, color: colors.muted, marginTop: 2, marginBottom: 14 },
  banner: { backgroundColor: colors.redSoft, borderRadius: radius.md, padding: 12, marginBottom: 14 },
  bannerTitle: { fontSize: 14, fontWeight: '700', color: colors.red },
  bannerBody: { fontSize: 13, color: colors.text, marginTop: 2, lineHeight: 18 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  searchIcon: { fontSize: 18, color: colors.faint, marginRight: 6 },
  search: { flex: 1, paddingVertical: 11, fontSize: 15, color: colors.text },
  chips: { paddingBottom: 4, gap: 8 },
  chip: {
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.text },
  chipCount: { fontWeight: '600', color: colors.muted },
  chipTextOn: { color: '#fff' },
  count: { fontSize: 13, color: colors.muted, marginTop: 10 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginHorizontal: 16,
    marginTop: 18,
    marginBottom: 8,
  },
  hiddenNote: { marginHorizontal: 16, marginTop: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.card },
  hiddenText: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  hiddenLink: { color: colors.accent, fontWeight: '700' },
  empty: { alignItems: 'center', marginTop: 48, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  emptyBody: { fontSize: 14, color: colors.muted, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  emptyButton: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  emptyButtonText: { color: colors.accent, fontWeight: '700' },
});
