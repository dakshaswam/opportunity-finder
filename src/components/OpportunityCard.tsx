import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Opportunity } from '../types';
import { KIND_LABELS, MONEY_LABELS } from '../labels';
import { colors, radius, shadow } from '../theme';
import type { Mark } from '../state/marks';
import { MarkCheckbox, MarkTag, markCardStyle, struck, useRightClick } from './CardMark';
import { daysUntil, deadlineLabel } from '../lib/dates';
import { Assessment } from '../lib/eligibility';
import { moneyLabel, programDates } from '../lib/opportunity';
import { ELIGIBILITY_TONE } from './CompetitionCard';

type Props = {
  opportunity: Opportunity;
  assessment: Assessment;
  onPress: () => void;
  mark?: Mark;
  /** Checkbox: "doesn't fit me". */
  onToggleDismiss: () => void;
  /** Right-click / long-press: "I've entered / applied". */
  onToggleEntered: () => void;
};

/** Same anatomy as CompetitionCard so the two tabs feel like one app. */
export default function OpportunityCard({ opportunity: o, assessment, onPress, mark, onToggleDismiss, onToggleEntered }: Props) {
  const ref = useRightClick(onToggleEntered);
  const tone = ELIGIBILITY_TONE[assessment.result];
  const urgent = o.deadline !== null && daysUntil(o.deadline) <= 7;
  // On cards, lead with what matters most to an international student.
  const pill =
    o.eligibility === 'open_international'
      ? 'Open to international students'
      : o.eligibility === 'unclear'
        ? "Doesn't say whether international students can apply"
        : assessment.headline;
  const pillTone = o.eligibility === 'open_international' ? ELIGIBILITY_TONE.eligible : tone;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${o.name}, ${deadlineLabel(o.deadline)}, ${pill}`}
      ref={ref}
      onLongPress={onToggleEntered}
      delayLongPress={450}
      style={({ pressed }) => [styles.card, markCardStyle(mark), pressed && styles.pressed]}
    >
      <View style={[styles.stripe, { backgroundColor: stripe(mark, pillTone.fg) }]} />
      <View style={styles.side}>
        <MarkCheckbox mark={mark} onPress={onToggleDismiss} />
      </View>
      <View style={styles.body}>
        <View style={styles.topRow}>
          <Text style={[styles.kicker, struck(mark)]} numberOfLines={1}>
            {KIND_LABELS[o.category].toUpperCase()} · {o.host}
          </Text>
          <MarkTag mark={mark} />
        </View>
        <Text style={[styles.name, struck(mark)]} numberOfLines={2}>
          {o.name}
        </Text>

        <View style={[styles.elig, { backgroundColor: pillTone.bg }]}>
          <View style={[styles.dot, { backgroundColor: pillTone.fg }]} />
          <Text style={[styles.eligText, { color: pillTone.fg }, struck(mark)]} numberOfLines={1}>
            {pill}
          </Text>
        </View>

        <View style={styles.facts}>
          <Fact label="Deadline" value={deadlineLabel(o.deadline)} strong={urgent && !mark} mark={mark} />
          <Fact label="Dates" value={programDates(o)} mark={mark} />
          <Fact label={MONEY_LABELS[o.category]} value={moneyLabel(o)} mark={mark} />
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
  body: { flex: 1, padding: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  kicker: { flex: 1, fontSize: 11, fontWeight: '700', color: colors.muted, letterSpacing: 0.4 },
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
