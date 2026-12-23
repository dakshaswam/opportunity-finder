import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EligibilityTag } from '../types';
import { colors } from '../theme';

const CONFIG: Record<EligibilityTag, { label: string; color: string }> = {
  open_international: { label: 'Open to internationals', color: colors.green },
  us_only: { label: 'U.S. citizens/residents only', color: colors.red },
  unclear: { label: 'Not stated on the page', color: colors.amber },
};

export default function EligibilityBadge({ tag }: { tag: EligibilityTag }) {
  const c = CONFIG[tag];
  return (
    <View style={[styles.badge, { borderColor: c.color }]}>
      <Text style={[styles.text, { color: c.color }]}>{c.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginVertical: 6,
  },
  text: { fontSize: 12, fontWeight: '600' },
});
