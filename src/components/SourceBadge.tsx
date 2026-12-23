import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../theme';
import { timeAgo } from '../lib/dates';

/** "Live · checked 7m ago": where the listings came from and when the scraper last confirmed them. */
export default function SourceBadge({ source, verifiedAt }: { source: string | null; verifiedAt: string | null }) {
  if (!source) return null;
  const live = source === 'live' || source === 'scraped';
  const label = source === 'live' ? 'Live' : source === 'scraped' ? 'Local scrape' : 'Sample data';
  return (
    <View style={[styles.badge, { backgroundColor: live ? colors.greenSoft : colors.amberSoft }]}>
      <View style={[styles.badgeDot, { backgroundColor: live ? colors.green : colors.amber }]} />
      <Text style={[styles.badgeText, { color: live ? colors.green : colors.amber }]}>
        {label}
        {live && verifiedAt ? ` · checked ${timeAgo(verifiedAt)}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  badgeText: { fontSize: 12, fontWeight: '700' },
});
