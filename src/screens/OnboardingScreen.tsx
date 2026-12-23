import React, { ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../state/AppContext';
import { Commitment, Role, Status, Year } from '../types';
import { COMMITMENT_LABELS, ROLE_LABELS, STATUS_LABELS, YEAR_LABELS } from '../labels';
import { colors } from '../theme';
import Chip from '../components/Chip';

const HOURS = [3, 5, 10, 15];

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {children}
    </View>
  );
}

export default function OnboardingScreen() {
  const { setProfile } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [year, setYear] = useState<Year | null>(null);
  const [major, setMajor] = useState('');
  const [skills, setSkills] = useState<Role[]>([]);
  const [commitment, setCommitment] = useState<Commitment>('win');
  const [hours, setHours] = useState(5);

  const emailOk = /^[^@\s]+@utexas\.edu$/i.test(email.trim());
  const canContinue = Boolean(name.trim() && emailOk && status && year && major.trim() && skills.length);

  const toggleSkill = (r: Role) =>
    setSkills((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));

  const submit = () => {
    if (!canContinue || !status || !year) return;
    // TODO real version: send a magic link to the utexas.edu address and wait for it.
    setProfile({
      id: 'me',
      name: name.trim(),
      email: email.trim().toLowerCase(),
      status,
      year,
      major: major.trim(),
      skills,
      commitment,
      hoursPerWeek: hours,
    });
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Find competitions you can actually enter.</Text>
        <Text style={styles.subtitle}>
          Set this up once. We use it to filter the feed and to match you with teammates at UT.
        </Text>

        <Field label="Name">
          <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="First name + last initial" />
        </Field>

        <Field label="UT email" hint="Only @utexas.edu addresses can join.">
          <TextInput
            style={[styles.input, email.length > 0 && !emailOk && styles.inputError]}
            value={email}
            onChangeText={setEmail}
            placeholder="you@utexas.edu"
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </Field>

        <Field label="Status" hint="We use this only to filter eligibility. Other students never see it.">
          <View style={styles.chips}>
            {(Object.keys(STATUS_LABELS) as Status[]).map((s) => (
              <Chip key={s} label={STATUS_LABELS[s]} selected={status === s} onPress={() => setStatus(s)} />
            ))}
          </View>
        </Field>

        <Field label="Year">
          <View style={styles.chips}>
            {(Object.keys(YEAR_LABELS) as Year[]).map((y) => (
              <Chip key={y} label={YEAR_LABELS[y]} selected={year === y} onPress={() => setYear(y)} />
            ))}
          </View>
        </Field>

        <Field label="Major">
          <TextInput style={styles.input} value={major} onChangeText={setMajor} placeholder="e.g. Finance" />
        </Field>

        <Field label="What do you bring to a team?" hint="Pick all that apply.">
          <View style={styles.chips}>
            {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
              <Chip key={r} label={ROLE_LABELS[r]} selected={skills.includes(r)} onPress={() => toggleSkill(r)} />
            ))}
          </View>
        </Field>

        <Field label="How serious are you?">
          <View style={styles.chips}>
            {(Object.keys(COMMITMENT_LABELS) as Commitment[]).map((c) => (
              <Chip key={c} label={COMMITMENT_LABELS[c]} selected={commitment === c} onPress={() => setCommitment(c)} />
            ))}
          </View>
        </Field>

        <Field label="Hours per week you can put in">
          <View style={styles.chips}>
            {HOURS.map((h) => (
              <Chip key={h} label={`${h}${h === 15 ? '+' : ''} hrs`} selected={hours === h} onPress={() => setHours(h)} />
            ))}
          </View>
        </Field>

        <Pressable
          onPress={submit}
          disabled={!canContinue}
          style={[styles.button, !canContinue && styles.buttonDisabled]}
        >
          <Text style={styles.buttonText}>Show me opportunities</Text>
        </Pressable>

        {__DEV__ && (
          <Pressable
            onPress={() =>
              setProfile({
                id: 'me',
                name: 'Demo S.',
                email: 'demo@utexas.edu',
                status: 'international',
                year: 'sophomore',
                major: 'Finance',
                skills: ['modeler'],
                commitment: 'win',
                hoursPerWeek: 10,
              })
            }
          >
            <Text style={styles.devLink}>Skip with a demo profile (development builds only)</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: 20, paddingBottom: 48 },
  title: { fontSize: 28, fontWeight: '800', color: colors.text, marginTop: 12 },
  subtitle: { fontSize: 15, color: colors.muted, marginTop: 8, marginBottom: 16, lineHeight: 21 },
  field: { marginTop: 16 },
  label: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 4 },
  hint: { fontSize: 13, color: colors.muted, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    marginTop: 4,
  },
  inputError: { borderColor: colors.red },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 28,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  devLink: { color: colors.muted, textAlign: 'center', marginTop: 16, textDecorationLine: 'underline' },
});
