import React from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useApp } from '../state/AppContext';
import { RootStackParamList } from '../navigation';
import { Role } from '../types';
import { CATEGORY_LABELS, COMMITMENT_LABELS, ROLE_LABELS, YEAR_LABELS } from '../labels';
import { colors } from '../theme';
import { assessEligibility, assessListing } from '../lib/eligibility';
import { daysLeftLabel, formatDate, timeAgo } from '../lib/dates';
import { maxTeamSize, prizeLabel } from '../lib/competition';
import { ELIGIBILITY_TONE } from '../components/CompetitionCard';
import { rankTeammates, rankTeams } from '../lib/matching';
import EligibilityBadge from '../components/EligibilityBadge';
import { MarkButtons } from '../components/CardMark';
import { teamSizeLabel } from '../components/CompetitionCard';

type Props = NativeStackScreenProps<RootStackParamList, 'Competition'>;

export default function CompetitionDetailScreen({ route }: Props) {
  const { profile, competitions, marks, toggleMark, addToReminders } = useApp();
  const comp = competitions.find((c) => c.id === route.params.id);
  if (!comp) return null;

  // Without a profile (no sign-in yet) describe the listing's own rules.
  const assessment = profile ? assessEligibility(comp, profile) : assessListing(comp);
  const tone = ELIGIBILITY_TONE[assessment.result];
  const verdict = profile
    ? assessment.result === 'eligible'
      ? 'Yes, based on your profile'
      : assessment.result === 'not_eligible'
        ? 'Probably not, based on your profile'
        : 'Not sure yet: check the official rules'
    : assessment.result === 'eligible'
      ? 'Open to UT students, including internationals'
      : assessment.result === 'not_eligible'
        ? "UT students can't enter this one"
        : assessment.headline; // the specific finding, e.g. "Doesn't say which schools can enter"

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 48 }}>
      {/* Header */}
      <View style={styles.section}>
        <Text style={styles.category}>{CATEGORY_LABELS[comp.category].toUpperCase()}</Text>
        <Text style={styles.title}>{comp.name}</Text>
        <Text style={styles.host}>{comp.host}</Text>
        <View style={styles.factsRow}>
          <Fact label="Deadline" value={formatDate(comp.deadline)} sub={comp.deadline ? daysLeftLabel(comp.deadline) : undefined} />
          <Fact label="Team" value={teamSizeLabel(comp)} />
          <Fact label="Prize" value={prizeLabel(comp)} />
        </View>
        <MarkButtons
          mark={marks[comp.id]}
          onToggle={(m) => (m === 'entered' ? addToReminders(comp) : toggleMark(comp.id, m))}
        />
      </View>

      {/* Eligibility */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{profile ? 'Can you enter?' : 'Who can enter?'}</Text>
        <View style={[styles.verdict, { backgroundColor: tone.bg }]}>
          <Text style={[styles.verdictText, { color: tone.fg }]}>
            {verdict}
          </Text>
        </View>
        {assessment.reasons.filter((r) => r !== verdict).map((r) => (
          <Text key={r} style={styles.body}>
            • {r}
          </Text>
        ))}
        {comp.eligibilityNote ? <Text style={styles.quote}>“{comp.eligibilityNote}”</Text> : null}
        {comp.schoolScopeNote ? <Text style={styles.quote}>“{comp.schoolScopeNote}”</Text> : null}
        <EligibilityBadge tag={comp.eligibility} />
        <Text style={styles.small}>
          {comp.reviewStatus === 'approved'
            ? 'Checked by a person'
            : comp.reviewStatus === 'sample'
              ? 'Sample listing'
              : comp.secondhand
                ? `Found on a third-party list (${comp.secondhand}), not the organizer's own page. Who can enter isn't shown because it's secondhand: check the organizer's rules`
                : 'Imported automatically from the organizer\'s page, not yet checked by a person'}
          {' · '}verified {timeAgo(comp.lastVerified)}
          {comp.alsoListedOn?.length ? ` · also listed on ${comp.alsoListedOn.join(', ')}` : ''}
        </Text>
        <View style={styles.linkRow}>
          {comp.applyUrl ? (
            <Pressable onPress={() => Linking.openURL(comp.applyUrl!)}>
              <Text style={styles.link}>Apply / register →</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => Linking.openURL(comp.sourceUrl)}>
            <Text style={styles.link}>{comp.secondhand ? `Listing on ${comp.secondhand} →` : 'Official page →'}</Text>
          </Pressable>
        </View>
      </View>

      {/* About */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About</Text>
        <Text style={styles.body}>{comp.description}</Text>
      </View>

      {profile ? (
        <TeamPanel compId={comp.id} />
      ) : (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Find teammates</Text>
          <Text style={styles.muted}>
            Coming with sign-in: mark yourself interested and get matched with UT students entering this one.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

/** Interest, your team, open teams and suggested teammates. Needs a signed-in profile. */
function TeamPanel({ compId }: { compId: string }) {
  const {
    profile,
    competitions,
    students,
    interest,
    teams,
    getPerson,
    isInterested,
    toggleInterest,
    createTeam,
    joinTeam,
    leaveTeam,
  } = useApp();
  const comp = competitions.find((c) => c.id === compId);
  if (!profile || !comp) return null;

  const interestedIds = interest[comp.id] ?? [];
  const interested = isInterested(comp.id);

  const compTeams = teams.filter((t) => t.competitionId === comp.id);
  const myTeam = compTeams.find((t) => t.memberIds.includes(profile.id));
  const onATeam = new Set(compTeams.flatMap((t) => t.memberIds));

  // Solo people interested in this competition, ranked by fit with me.
  const soloPool = students.filter((s) => interestedIds.includes(s.id) && !onATeam.has(s.id));
  const teammateMatches = rankTeammates(profile, soloPool);
  const teamMatches = myTeam ? [] : rankTeams(profile, teams, comp, getPerson);

  const othersInterested = interestedIds.filter((id) => id !== profile.id).length;

  const startTeam = () => {
    const allRoles = Object.keys(ROLE_LABELS) as Role[];
    const missing = allRoles.filter((r) => !profile.skills.includes(r));
    createTeam(comp.id, missing);
  };

  const invite = (name: string) =>
    Alert.alert('Invite sent', `${name} will get a notification. (Stub: not wired up yet.)`);

  return (
    <>
      {/* Interest */}
      <View style={styles.section}>
        <Pressable
          onPress={() => toggleInterest(comp.id)}
          style={[styles.button, interested && styles.buttonOutline]}
        >
          <Text style={[styles.buttonText, interested && { color: colors.accent }]}>
            {interested ? '★ Interested' : "I'm interested"}
          </Text>
        </Pressable>
        {!interested && (
          <Text style={styles.muted}>
            {othersInterested} UT {othersInterested === 1 ? 'student is' : 'students are'} interested. Tap to
            see who and get matched.
          </Text>
        )}
      </View>

      {/* Your team */}
      {myTeam && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Your team</Text>
          {myTeam.memberIds.map((id) => {
            const p = getPerson(id);
            return p ? (
              <Text key={id} style={styles.body}>
                • {p.id === profile.id ? 'You' : p.name} · {p.major} · {p.skills.map((s) => ROLE_LABELS[s]).join(', ')}
              </Text>
            ) : null;
          })}
          <Text style={styles.muted}>
            {maxTeamSize(comp) - myTeam.memberIds.length} spot(s) open · Looking for{' '}
            {myTeam.lookingFor.map((r) => ROLE_LABELS[r]).join(', ') || 'anyone'}
          </Text>
          <Pressable onPress={() => leaveTeam(myTeam.id)}>
            <Text style={[styles.link, { color: colors.red }]}>Leave team</Text>
          </Pressable>
        </View>
      )}

      {/* Teams that need people */}
      {interested && !myTeam && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Teams looking for people</Text>
          {teamMatches.length === 0 && <Text style={styles.muted}>No open teams yet.</Text>}
          {teamMatches.map((m) => (
            <View key={m.team.id} style={styles.matchCard}>
              <View style={styles.matchHeader}>
                <Text style={styles.matchName}>{m.members.map((p) => p.name).join(' + ')}</Text>
                <Text style={styles.score}>{m.score}% fit</Text>
              </View>
              <Text style={styles.muted}>
                Has {m.members.length}, needs {m.openSpots} more
              </Text>
              {m.reasons.length > 0 && <Text style={styles.reasons}>{m.reasons.join(' · ')}</Text>}
              <Pressable style={styles.smallButton} onPress={() => joinTeam(m.team.id)}>
                <Text style={styles.smallButtonText}>Ask to join</Text>
              </Pressable>
            </View>
          ))}
          <Pressable onPress={startTeam}>
            <Text style={styles.link}>+ Start my own team</Text>
          </Pressable>
        </View>
      )}

      {/* Suggested teammates */}
      {interested && (!myTeam || maxTeamSize(comp) > myTeam.memberIds.length) && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Suggested teammates</Text>
          {teammateMatches.length === 0 && (
            <Text style={styles.muted}>No solo students yet. We'll notify you when someone joins.</Text>
          )}
          {teammateMatches.map((m) => (
            <View key={m.student.id} style={styles.matchCard}>
              <View style={styles.matchHeader}>
                <Text style={styles.matchName}>{m.student.name}</Text>
                <Text style={styles.score}>{m.score}% fit</Text>
              </View>
              <Text style={styles.muted}>
                {YEAR_LABELS[m.student.year]} · {m.student.major} · {COMMITMENT_LABELS[m.student.commitment]}
              </Text>
              <Text style={styles.reasons}>{m.reasons.join(' · ')}</Text>
              <Pressable style={styles.smallButton} onPress={() => invite(m.student.name)}>
                <Text style={styles.smallButtonText}>Invite</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </>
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
  fact: { flex: 1 },
  factLabel: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  factValue: { fontSize: 14, color: colors.text, fontWeight: '600', marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 6 },
  body: { fontSize: 15, color: colors.text, lineHeight: 21, marginTop: 4 },
  muted: { fontSize: 13, color: colors.muted, marginTop: 6 },
  small: { fontSize: 12, color: colors.muted, marginTop: 8 },
  link: { fontSize: 15, color: colors.accent, fontWeight: '600', marginTop: 10, marginRight: 18 },
  linkRow: { flexDirection: 'row', flexWrap: 'wrap' },
  verdict: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 4 },
  verdictText: { fontSize: 15, fontWeight: '700' },
  quote: { fontSize: 14, color: colors.muted, fontStyle: 'italic', marginTop: 8, lineHeight: 20 },
  button: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  buttonOutline: { backgroundColor: 'transparent', borderWidth: 2, borderColor: colors.accent },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  matchCard: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 12 },
  matchHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  matchName: { fontSize: 15, fontWeight: '700', color: colors.text },
  score: { fontSize: 14, fontWeight: '700', color: colors.accent },
  reasons: { fontSize: 13, color: colors.green, marginTop: 4 },
  smallButton: {
    alignSelf: 'flex-start',
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  smallButtonText: { color: colors.accent, fontWeight: '600', fontSize: 14 },
});
