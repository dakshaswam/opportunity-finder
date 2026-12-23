import React, { type ComponentRef, useEffect, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Mark } from '../state/marks';
import { colors, radius } from '../theme';

/** Checkbox on the side of a card: checked = "doesn't fit me". */
export function MarkCheckbox({ mark, onPress }: { mark?: Mark; onPress: () => void }) {
  const dismissed = mark === 'dismissed';
  const entered = mark === 'entered';
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: dismissed }}
      accessibilityLabel={dismissed ? "Marked doesn't fit me. Tap to undo" : "Mark as doesn't fit me"}
      style={[styles.box, dismissed && styles.boxDismissed, entered && styles.boxEntered]}
    >
      {dismissed ? <Text style={styles.tickDismissed}>✕</Text> : entered ? <Text style={styles.tickEntered}>✓</Text> : null}
    </Pressable>
  );
}

/** Detail page: the same two marks as buttons. */
export function MarkButtons({ mark, onToggle }: { mark?: Mark; onToggle: (m: Mark) => void }) {
  return (
    <View style={styles.buttons}>
      <Pressable
        onPress={() => onToggle('dismissed')}
        accessibilityRole="button"
        accessibilityState={{ selected: mark === 'dismissed' }}
        style={[styles.button, mark === 'dismissed' && styles.buttonDismissed]}
      >
        <Text style={[styles.buttonText, mark === 'dismissed' && styles.buttonTextOn]}>
          {mark === 'dismissed' ? '✕ Not for me' : "Doesn't fit me"}
        </Text>
      </Pressable>
      <Pressable
        onPress={() => onToggle('entered')}
        accessibilityRole="button"
        accessibilityState={{ selected: mark === 'entered' }}
        style={[styles.button, mark === 'entered' && styles.buttonEntered]}
      >
        <Text style={[styles.buttonText, mark === 'entered' && styles.buttonTextOn]}>
          {mark === 'entered' ? '✓ In Reminders' : 'Add to Reminders'}
        </Text>
      </Pressable>
    </View>
  );
}

/** One line under the page title explaining the two gestures. */
export function MarkHint() {
  const enter = Platform.OS === 'web' ? 'right-click' : 'press and hold';
  return (
    <Text style={styles.hint}>
      Tick the box if it doesn't fit you · {enter} a card to add it to Reminders
    </Text>
  );
}

/** Small label so the state isn't shown by color alone. */
export function MarkTag({ mark }: { mark?: Mark }) {
  if (!mark) return null;
  const entered = mark === 'entered';
  return (
    <View style={[styles.tag, { backgroundColor: entered ? colors.blue : colors.faint }]}>
      <Text style={styles.tagText}>{entered ? '✓ In Reminders' : 'Not for me'}</Text>
    </View>
  );
}

/**
 * Right-click on web. React Native has no onContextMenu, so attach it to the card's DOM node.
 * On phones the card's onLongPress does the same job.
 */
export function useRightClick(handler: () => void) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = ref.current as unknown as HTMLElement | null;
    if (!node?.addEventListener) return;
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      latest.current();
    };
    node.addEventListener('contextmenu', onContext);
    return () => node.removeEventListener('contextmenu', onContext);
  }, []);
  return ref;
}

/** Card container + text styles for each state. */
export function markCardStyle(mark?: Mark) {
  if (mark === 'dismissed') return styles.cardDismissed;
  if (mark === 'entered') return styles.cardEntered;
  return null;
}
export const struck = (mark?: Mark) => (mark === 'dismissed' ? styles.struck : null);

const styles = StyleSheet.create({
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.faint,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxDismissed: { backgroundColor: colors.faint, borderColor: colors.faint },
  boxEntered: { backgroundColor: colors.blue, borderColor: colors.blue },
  tickDismissed: { color: '#fff', fontSize: 13, fontWeight: '800', lineHeight: 15 },
  tickEntered: { color: '#fff', fontSize: 14, fontWeight: '800', lineHeight: 16 },
  tag: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, marginLeft: 8 },
  tagText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  cardDismissed: { opacity: 0.45, backgroundColor: colors.bg },
  cardEntered: { backgroundColor: colors.blueSoft, borderColor: colors.blue, borderWidth: 1.5 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 14 },
  button: {
    flex: 1,
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
  },
  buttonDismissed: { backgroundColor: colors.faint, borderColor: colors.faint },
  buttonEntered: { backgroundColor: colors.blue, borderColor: colors.blue },
  buttonText: { fontSize: 14, fontWeight: '700', color: colors.text },
  buttonTextOn: { color: '#fff' },
  hint: { fontSize: 12, color: colors.faint, marginTop: -8, marginBottom: 12 },
  struck: { textDecorationLine: 'line-through', textDecorationColor: colors.muted },
});
