import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../state/AppContext';
import { Commitment, Status } from '../types';
import { COMMITMENT_LABELS, ROLE_LABELS, STATUS_LABELS, YEAR_LABELS } from '../labels';
import { colors } from '../theme';
import Chip from '../components/Chip';

export default function ProfileScreen() {
  const { profile, setProfile } = useApp();
  if (!profile) return null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
      <View style={styles.card}>
        <Text style={styles.name}>{profile.name}</Text>
        <Text style={styles.muted}>{profile.email} · verified UT</Text>
        <Text style={styles.body}>
          {YEAR_LABELS[profile.year]} · {profile.major}
        </Text>
        <Text style={styles.body}>{profile.skills.map((s) => ROLE_LABELS[s]).join(', ')}</Text>
        <Text style={styles.muted}>{profile.hoursPerWeek} hrs/week</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Status (private, only used to filter)</Text>
        <View style={styles.chips}>
          {(Object.keys(STATUS_LABELS) as Status[]).map((s) => (
            <Chip
              key={s}
              label={STATUS_LABELS[s]}
              selected={profile.status === s}
              onPress={() => setProfile({ ...profile, status: s })}
            />
          ))}
        </View>

        <Text style={[styles.label, { marginTop: 12 }]}>Goal</Text>
        <View style={styles.chips}>
          {(Object.keys(COMMITMENT_LABELS) as Commitment[]).map((c) => (
            <Chip
              key={c}
              label={COMMITMENT_LABELS[c]}
              selected={profile.commitment === c}
              onPress={() => setProfile({ ...profile, commitment: c })}
            />
          ))}
        </View>
      </View>

      <Pressable onPress={() => setProfile(null)}>
        <Text style={styles.signOut}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  name: { fontSize: 22, fontWeight: '800', color: colors.text },
  body: { fontSize: 15, color: colors.text, marginTop: 6 },
  muted: { fontSize: 13, color: colors.muted, marginTop: 4 },
  label: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  signOut: { color: colors.red, fontSize: 15, fontWeight: '600', textAlign: 'center', marginTop: 12 },
});
