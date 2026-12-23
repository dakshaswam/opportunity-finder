import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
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
import { Competition } from '../types';
import { colors, radius } from '../theme';
import { Assessment, assessEligibility, assessListing } from '../lib/eligibility';
import { DeadlineBucket, deadlineBucket, isOpen } from '../lib/dates';
import CompetitionCard from '../components/CompetitionCard';
import SourceBadge from '../components/SourceBadge';
import { MarkHint } from '../components/CardMark';

type Item = { c: Competition; a: Assessment };
type Bucket = DeadlineBucket | 'closed';

const BUCKET_TITLES: Record<Bucket, string> = {
  week: 'Closing this week',
  month: 'Closing this month',
  later: 'Later',
  tba: 'Deadline not announced yet',
  closed: 'Already closed',
};
const BUCKET_ORDER: Bucket[] = ['week', 'month', 'later', 'tba', 'closed'];

/**
 * Shows every listing we have. Filters (eligibility, category) are parked until there's a
 * signed-in profile to filter against; the logic for them is still in lib/eligibility.ts.
 */
export default function FeedScreen() {
  const navigation = useNavigation<RootNav>();
  const { profile, competitions, interest, isInterested, listings, refreshListings, lastCheck, marks, toggleMark, addToReminders } = useApp();
  const [query, setQuery] = useState('');

  const { sections, shown } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items: Item[] = competitions
      .filter((c) => !q || `${c.name} ${c.host} ${c.description}`.toLowerCase().includes(q))
      .map((c) => ({ c, a: profile ? assessEligibility(c, profile) : assessListing(c) }));

    const byBucket = new Map<Bucket, Item[]>();
    for (const i of items) {
      const b: Bucket = isOpen(i.c.deadline) ? deadlineBucket(i.c.deadline) : 'closed';
      byBucket.set(b, [...(byBucket.get(b) ?? []), i]);
    }
    const sections = BUCKET_ORDER.filter((b) => byBucket.has(b)).map((b) => ({
      key: b,
      title: BUCKET_TITLES[b],
      data: byBucket
        .get(b)!
        .sort((x, y) => (x.c.deadline ?? '9999').localeCompare(y.c.deadline ?? '9999') || x.c.name.localeCompare(y.c.name)),
    }));
    return { sections, shown: items.length };
  }, [profile, competitions, query]);

  // Freshness = when the scraper last confirmed a listing, not when the app loaded.
  const newestVerified = competitions.reduce<string | null>(
    (max, c) => (!max || c.lastVerified > max ? c.lastVerified : max),
    null,
  );

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Competitions</Text>
        <SourceBadge source={listings.source} verifiedAt={lastCheck ?? newestVerified} />
      </View>
      <Text style={styles.forYou}>Stock pitches, case comps and investing challenges</Text>
      <MarkHint />

      {listings.source === 'sample' && (
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>You're looking at sample listings</Text>
          <Text style={styles.bannerBody}>
            Real competitions appear here once the scraper runs (see scraper/README).
          </Text>
        </View>
      )}
      {listings.error && (
        <View style={[styles.banner, styles.bannerError]}>
          <Text style={[styles.bannerTitle, { color: colors.red }]}>Couldn't refresh</Text>
          <Text style={styles.bannerBody}>{listings.error}</Text>
        </View>
      )}

      <View style={styles.searchWrap}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          style={styles.search}
          value={query}
          onChangeText={setQuery}
          placeholder="Search name, host or topic"
          placeholderTextColor={colors.faint}
          clearButtonMode="while-editing"
          returnKeyType="search"
        />
      </View>

      <Text style={styles.count}>
        {shown} {shown === 1 ? 'listing' : 'listings'}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <SectionList
        sections={sections}
        keyExtractor={(i) => i.c.id}
        ListHeaderComponent={header}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={listings.loading && listings.source !== null}
            onRefresh={refreshListings}
            tintColor={colors.accent}
          />
        }
        renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{section.title}</Text>}
        renderItem={({ item }) => (
          <CompetitionCard
            competition={item.c}
            assessment={item.a}
            interestedCount={(interest[item.c.id] ?? []).length}
            isInterested={isInterested(item.c.id)}
            onPress={() => navigation.navigate('Competition', { id: item.c.id })}
            mark={marks[item.c.id]}
            onToggleDismiss={() => toggleMark(item.c.id, 'dismissed')}
            onToggleEntered={() => addToReminders(item.c)}
          />
        )}
        ListEmptyComponent={
          listings.loading && listings.source === null ? (
            <ActivityIndicator style={{ marginTop: 40 }} color={colors.accent} />
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{query ? 'No matches' : 'No listings yet'}</Text>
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
  forYou: { fontSize: 14, color: colors.muted, marginTop: 2, marginBottom: 14 },
  banner: {
    backgroundColor: colors.amberSoft,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 14,
  },
  bannerError: { backgroundColor: colors.redSoft },
  bannerTitle: { fontSize: 14, fontWeight: '700', color: colors.amber },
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
  count: { fontSize: 13, color: colors.muted, marginTop: 4 },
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
  empty: { alignItems: 'center', marginTop: 48, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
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
