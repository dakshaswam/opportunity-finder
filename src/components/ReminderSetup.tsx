import React from 'react';
import { Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../state/AppContext';
import { SHORTCUT_FILE, SHORTCUT_NAME } from '../lib/reminders';
import { colors, radius } from '../theme';

/** One-time card: install the Shortcuts shortcut that turns a click into an Apple reminder. */
export default function ReminderSetup() {
  const { pendingSetup, confirmSetup, cancelSetup } = useApp();
  if (!pendingSetup) return null;
  const fileUrl = Platform.OS === 'web' ? `${window.location.origin}${SHORTCUT_FILE}` : SHORTCUT_FILE;

  return (
    <Modal transparent animationType="fade" onRequestClose={cancelSetup}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>Connect Apple Reminders</Text>
          <Text style={styles.body}>
            One-time setup. Apple only lets websites reach Reminders through the Shortcuts app, so add the
            “{SHORTCUT_NAME}” shortcut once:
          </Text>
          <Text style={styles.step}>1. Download it and open the file.</Text>
          <Text style={styles.step}>2. In Shortcuts, click “Add Shortcut”.</Text>
          <Text style={styles.step}>3. Come back and press “It's installed”.</Text>
          <Text style={styles.small}>
            The first reminder asks once for permission to use Reminders. Reminders syncs to your iPhone through
            iCloud.
          </Text>
          <Pressable style={styles.primary} onPress={() => Linking.openURL(fileUrl)} accessibilityRole="button">
            <Text style={styles.primaryText}>Download the shortcut</Text>
          </Pressable>
          <View style={styles.row}>
            <Pressable style={styles.secondary} onPress={cancelSetup} accessibilityRole="button">
              <Text style={styles.secondaryText}>Not now</Text>
            </Pressable>
            <Pressable style={[styles.secondary, styles.confirm]} onPress={confirmSetup} accessibilityRole="button">
              <Text style={[styles.secondaryText, { color: '#fff' }]}>It's installed: add “{pendingSetup.name.length > 22 ? pendingSetup.name.slice(0, 22) + '…' : pendingSetup.name}”</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, backgroundColor: colors.card, borderRadius: radius.lg, padding: 20 },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  body: { fontSize: 14, color: colors.text, marginTop: 8, lineHeight: 20 },
  step: { fontSize: 14, color: colors.text, marginTop: 6, fontWeight: '600' },
  small: { fontSize: 12, color: colors.muted, marginTop: 10, lineHeight: 17 },
  primary: { backgroundColor: colors.blue, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center', marginTop: 16 },
  primaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  secondary: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  confirm: { flex: 1, backgroundColor: colors.text, borderColor: colors.text },
  secondaryText: { fontSize: 13, fontWeight: '700', color: colors.text, textAlign: 'center' },
});
