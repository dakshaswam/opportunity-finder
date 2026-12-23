import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Competition } from '../types';
import { CATEGORY_LABELS } from '../labels';
import { colors, radius, shadow } from '../theme';
import type { Mark } from '../state/marks';
import { MarkCheckbox, MarkTag, markCardStyle, struck, useRightClick } from './CardMark';
import { daysUntil, deadlineLabel } from '../lib/dates';
import { Assessment } from '../lib/eligibility';
import { prizeLabel, teamSizeLabel } from '../lib/competition';

// Kept for existing imports; the logic lives in lib/competition.
export { teamSizeLabel } from '../lib/competition';

type Props = {
  competition: Competition;
  assessment: Assessment;
  interestedCount: number;
  isInterested: boolean;
  onPress: () => void;
  mark?: Mark;
  /** Checkbox: "doesn't fit me". */
  onToggleDismiss: () => void;
  /** Right-click / long-press: "I've entered". */
  onToggleEntered: () => void;
};

export const ELIGIBILITY_TONE = {
  eligible: { fg: colors.green, bg: colors.greenSoft },
  unclear: { fg: colors.amber, bg: colors.amberSoft },
  not_eligible: { fg: colors.red, bg: colors.redSoft },
} as const;

export default function CompetitionCard({
  competition: c,
  assessment,
  interestedCount,
  isInterested,
  onPress,
  mark,
  onToggleDismiss,
  onToggleEntered,
}: Props) {
  const ref = useRightClick(onToggleEntered);
  const tone = ELIGIBILITY_TONE[assessment.result];
  const urgent = c.deadline !== null && daysUntil(c.deadline) <= 7;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${c.name}, ${deadlineLabel(c.deadline)}, ${assessment.headline}`}
      ref={ref}
      onLongPress={onToggleEntered}
      delayLongPress={450}
      style={({ pressed }) => [styles.card, markCardStyle(mark), pressed && styles.pressed]}
    >
      <View style={[styles.stripe, { backgroundColor: stripe(mark, tone.fg) }]} />
      <View style={styles.side}>
        <MarkCheckbox mark={mark} onPress={onToggleDismiss} />
      </View>
      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text style={[styles.kicker, struck(mark)]} numberOfLines={1}>
            {CATEGORY_LABELS[c.category].toUpperCase()} · {c.host}
          </Text>
          <MarkTag mark={mark} />
          {interestedCount > 0 || isInterested ? (
            <Text style={[styles.interest, isInterested && styles.interestOn]}>
              {isInterested ? '★' : '☆'} {interestedCount}
            </Text>
          ) : null}
        </View>

        <Text style={[styles.name, struck(mark)]} numberOfLines={2}>
          {c.name}
        </Text>

        <View style={[styles.elig, { backgroundColor: tone.bg }]}>
          <View style={[styles.dot, { backgroundColor: tone.fg }]} />
          <Text style={[styles.eligText, { color: tone.fg }, struck(mark)]} numberOfLines={1}>
            {assessment.headline}
          </Text>
        </View>

        <View style={styles.facts}>
          <Fact label="Deadline" value={deadlineLabel(c.deadline)} strong={urgent && !mark} mark={mark} />
          <Fact label="Team" value={teamSizeLabel(c)} mark={mark} />
          <Fact label="Prize" value={prizeLabel(c)} mark={mark} />
        </View>
      </View>
    </Pressable>
  );
}

/** Stripe follows your mark first, eligibility second. */
const stripe = (mark: Mark | undefined, tone: string) =>
  mark === 'entered' ? colors.blue : mark === 'dismissed' ? colors.faint : tone;

function Fact({ label, value, strong, mark }: { label: string; value: string; strong?: boolean; mark?: Mark }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.factValue, strong && styles.urgent, struck(mark)]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    marginHorizontal: 16,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    ...shadow,
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.995 }] },
  stripe: { width: 4 },
  side: { paddingTop: 14, paddingLeft: 12 },
  body: { flex: 1, padding: 14, paddingLeft: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  kicker: { flex: 1, fontSize: 11, fontWeight: '700', color: colors.muted, letterSpacing: 0.4, marginRight: 8 },
  interest: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  interestOn: { color: colors.accent },
  name: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 4, lineHeight: 22 },
  elig: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 8,
  },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  eligText: { fontSize: 12, fontWeight: '600', flexShrink: 1 },
  facts: {
    flexDirection: 'row',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  fact: { flex: 1, paddingRight: 8 },
  factLabel: { fontSize: 10, fontWeight: '700', color: colors.faint, letterSpacing: 0.5, textTransform: 'uppercase' },
  factValue: { fontSize: 13, fontWeight: '600', color: colors.text, marginTop: 2 },
  urgent: { color: colors.red },
});
