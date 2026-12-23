import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useApp } from '../state/AppContext';
import { RootNav } from '../navigation';
import { colors } from '../theme';
import { deadlineLabel } from '../lib/dates';
import { maxTeamSize } from '../lib/competition';

export default function TeamsScreen() {
  const navigation = useNavigation<RootNav>();
  const { profile, teams, competitions, interest, getPerson } = useApp();
  if (!profile) return null;

  const myTeams = teams.filter((t) => t.memberIds.includes(profile.id));
  const noTeamYet = competitions.filter(
    (c) =>
      (interest[c.id] ?? []).includes(profile.id) && !myTeams.some((t) => t.competitionId === c.id),
  );

  const open = (id: string) => navigation.navigate('Competition', { id });

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <Text style={styles.heading}>Teams</Text>
      {myTeams.length === 0 && (
        <Text style={styles.muted}>You're not on a team yet. Tap "I'm interested" on a competition to get matched.</Text>
      )}
      {myTeams.map((t) => {
        const comp = competitions.find((c) => c.id === t.competitionId);
        if (!comp) return null;
        const names = t.memberIds.map((id) => (id === profile.id ? 'You' : getPerson(id)?.name ?? '?'));
        const spots = maxTeamSize(comp) - t.memberIds.length;
        return (
          <Pressable key={t.id} style={styles.card} onPress={() => open(comp.id)}>
            <Text style={styles.name}>{comp.name}</Text>
            <Text style={styles.body}>{names.join(', ')}</Text>
            <Text style={styles.muted}>
              {deadlineLabel(comp.deadline)} · {spots > 0 ? `${spots} spot(s) open` : 'Team full'}
            </Text>
          </Pressable>
        );
      })}

      <Text style={[styles.heading, { marginTop: 24 }]}>Interested, no team yet</Text>
      {noTeamYet.length === 0 && <Text style={styles.muted}>Nothing here.</Text>}
      {noTeamYet.map((c) => (
        <Pressable key={c.id} style={styles.card} onPress={() => open(c.id)}>
          <Text style={styles.name}>{c.name}</Text>
          <Text style={styles.muted}>
            {deadlineLabel(c.deadline)} · {(interest[c.id] ?? []).length - 1} others interested
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  heading: { fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: 10 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  body: { fontSize: 14, color: colors.text, marginTop: 4 },
  muted: { fontSize: 13, color: colors.muted, marginTop: 4 },
});
