import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useApp } from '../state/AppContext';
import { RootStackParamList } from '../navigation';
import { KIND_LABELS, MONEY_LABELS } from '../labels';
import { colors } from '../theme';
import { daysLeftLabel, formatDate, timeAgo } from '../lib/dates';
import { assessProgram, moneyLabel, programDates } from '../lib/opportunity';
import { ELIGIBILITY_TONE } from '../components/CompetitionCard';
import EligibilityBadge from '../components/EligibilityBadge';
import { MarkButtons } from '../components/CardMark';

type Props = NativeStackScreenProps<RootStackParamList, 'Opportunity'>;

const FORMAT_LABELS = { virtual: 'Online', in_person: 'In person', hybrid: 'Hybrid' } as const;

export default function OpportunityDetailScreen({ route }: Props) {
  const { programs, marks, toggleMark, addToReminders } = useApp();
  const o = programs.find((p) => p.id === route.params.id);
  if (!o) return null;

  const assessment = assessProgram(o);
  const tone = ELIGIBILITY_TONE[assessment.result];
  const verdict =
    assessment.result === 'eligible'
      ? 'Open to UT students, including internationals'
      : assessment.result === 'not_eligible'
        ? 'UT students can’t apply to this one'
        : assessment.headline;
  const where = [o.format ? FORMAT_LABELS[o.format] : null, o.location].filter(Boolean).join(' · ');

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 48 }}>
      <View style={styles.section}>
        <Text style={styles.category}>{KIND_LABELS[o.category].toUpperCase()}</Text>
        <Text style={styles.title}>{o.name}</Text>
        <Text style={styles.host}>{o.host}</Text>
        <View style={styles.factsRow}>
          <Fact label="Deadline" value={formatDate(o.deadline)} sub={o.deadline ? daysLeftLabel(o.deadline) : undefined} />
          <Fact label="Dates" value={programDates(o)} />
          <Fact label={MONEY_LABELS[o.category]} value={moneyLabel(o)} />
        </View>
        {where || o.cost ? (
          <View style={styles.factsRow}>
            {where ? <Fact label="Where" value={where} /> : null}
            {o.cost ? <Fact label="Cost to you" value={o.cost} /> : null}
          </View>
        ) : null}
        <MarkButtons
          mark={marks[o.id]}
          onToggle={(m) => (m === 'entered' ? addToReminders(o) : toggleMark(o.id, m))}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Who can apply?</Text>
        <View style={[styles.verdict, { backgroundColor: tone.bg }]}>
          <Text style={[styles.verdictText, { color: tone.fg }]}>{verdict}</Text>
        </View>
        {assessment.reasons
          .filter((r) => r !== verdict)
          .map((r) => (
            <Text key={r} style={styles.body}>
              • {r}
            </Text>
          ))}
        {o.eligibilityNote ? <Text style={styles.quote}>“{o.eligibilityNote}”</Text> : null}
        {o.schoolScopeNote ? <Text style={styles.quote}>“{o.schoolScopeNote}”</Text> : null}
        <EligibilityBadge tag={o.eligibility} />

        {o.workAuthNote ? (
          <View style={styles.workAuth}>
            <Text style={styles.workAuthTitle}>Work authorization, from their page</Text>
            <Text style={styles.workAuthQuote}>“{o.workAuthNote}”</Text>
            <Text style={styles.small}>Check with UT's International Student and Scholar Services (ISSS) about CPT before applying.</Text>
          </View>
        ) : null}

        <Text style={styles.small}>
          {o.reviewStatus === 'approved'
            ? 'Checked by a person'
            : o.secondhand
              ? `Found on a third-party list (${o.secondhand}), not the organizer's own page. Who can apply isn't shown because it's secondhand: check the organizer's rules`
              : "Imported automatically from the organizer's page, not yet checked by a person"}
          {' · '}verified {timeAgo(o.lastVerified)}
          {o.alsoListedOn?.length ? ` · also listed on ${o.alsoListedOn.join(', ')}` : ''}
        </Text>
        <View style={styles.linkRow}>
          {o.applyUrl ? (
            <Pressable onPress={() => Linking.openURL(o.applyUrl!)}>
              <Text style={styles.link}>Apply →</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => Linking.openURL(o.sourceUrl)}>
            <Text style={styles.link}>{o.secondhand ? `Listing on ${o.secondhand} →` : 'Official page →'}</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About</Text>
        <Text style={styles.body}>{o.description}</Text>
      </View>
    </ScrollView>
  );
}

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
      {sub ? <Text style={styles.small}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  section: {
    backgroundColor: colors.card,
    marginHorizontal: 16,
    marginTop: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  category: { fontSize: 11, fontWeight: '700', color: colors.muted, letterSpacing: 0.5 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: 4 },
  host: { fontSize: 14, color: colors.muted, marginTop: 2 },
  factsRow: { flexDirection: 'row', marginTop: 14 },
  fact: { flex: 1, paddingRight: 8 },
  factLabel: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  factValue: { fontSize: 14, color: colors.text, fontWeight: '600', marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 6 },
  body: { fontSize: 15, color: colors.text, lineHeight: 21, marginTop: 4 },
  small: { fontSize: 12, color: colors.muted, marginTop: 8, lineHeight: 17 },
  link: { fontSize: 15, color: colors.accent, fontWeight: '600', marginTop: 10, marginRight: 18 },
  linkRow: { flexDirection: 'row', flexWrap: 'wrap' },
  verdict: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 4 },
  verdictText: { fontSize: 15, fontWeight: '700' },
  quote: { fontSize: 14, color: colors.muted, fontStyle: 'italic', marginTop: 8, lineHeight: 20 },
  workAuth: { marginTop: 14, padding: 12, borderRadius: 10, backgroundColor: colors.bg },
  workAuthTitle: { fontSize: 13, fontWeight: '700', color: colors.text },
  workAuthQuote: { fontSize: 14, color: colors.text, fontStyle: 'italic', marginTop: 4, lineHeight: 20 },
});
