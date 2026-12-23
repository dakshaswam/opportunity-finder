import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../state/AppContext';
import { colors, radius } from '../theme';

/**
 * Shown for a few seconds after a card is handed to Shortcuts, so a click is never silent.
 * Browsers ask before opening another app ("Open Shortcuts?"); if that prompt was missed,
 * "Try again" re-sends it from a normal click.
 */
export default function ReminderToast() {
  const { lastSent, resend, dismissSent } = useApp();
  if (!lastSent) return null;
  const isWeb = Platform.OS === 'web';

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="alert">
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            Sent to Reminders: {lastSent.title.replace(/^Fill out /, '')}
          </Text>
          <Text style={styles.small}>
            {isWeb
              ? 'If your browser asks “Open Shortcuts?”, tick “Always allow” and click Open. Already open in Reminders? It won’t be added twice.'
              : 'Already open in Reminders? It won’t be added twice.'}
          </Text>
        </View>
        <Pressable onPress={() => resend(lastSent)} style={styles.action} accessibilityRole="button">
          <Text style={styles.actionText}>Try again</Text>
        </Pressable>
        <Pressable onPress={dismissSent} style={styles.close} accessibilityRole="button" accessibilityLabel="Dismiss">
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 76, alignItems: 'center', paddingHorizontal: 12 },
  bar: {
    width: '100%',
    maxWidth: 560,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.text,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  title: { color: '#fff', fontSize: 14, fontWeight: '700' },
  small: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2, lineHeight: 16 },
  action: { backgroundColor: colors.blue, borderRadius: radius.sm, paddingVertical: 7, paddingHorizontal: 10 },
  actionText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  close: { padding: 6 },
  closeText: { color: 'rgba(255,255,255,0.7)', fontSize: 14 },
});
