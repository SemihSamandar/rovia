import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip, Screen, Title, colors } from '../components/ui';
import { POIS } from '../data/pois';
import { INTEREST_LABELS } from '../i18n/strings';
import { planner } from '../lib/planner';
import type { Interest } from '../lib/types';
import { useApp } from '../state/AppState';

const ALL: Interest[] = ['history', 'architecture', 'museum', 'food', 'market', 'nature'];
// Pilot bölge başlangıcı: Sultanahmet Meydanı
const START = { lat: 41.0067, lng: 28.9767 };

/** 01 — Kısa profil: tarih, konaklama, ilgi alanları. */
export default function ProfileScreen() {
  const { t, profile, setProfile, setPlan } = useApp();
  const [form, setForm] = useState(profile);
  const [busy, setBusy] = useState(false);

  const toggle = (i: Interest) =>
    setForm((f) => ({
      ...f,
      interests: f.interests.includes(i) ? f.interests.filter((x) => x !== i) : [...f.interests, i],
    }));

  const submit = async () => {
    setBusy(true);
    setProfile(form);
    const plan = await planner.plan(form, POIS, START);
    setPlan(plan);
    setBusy(false);
    router.push('/plan');
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: 14 }}>
        <Title>{t.profileTitle}</Title>

        <Text style={styles.label}>{t.arrival}</Text>
        <TextInput
          style={styles.input}
          value={form.arrival}
          onChangeText={(arrival) => setForm({ ...form, arrival })}
        />

        <Text style={styles.label}>{t.days}</Text>
        <View style={styles.row}>
          {[1, 2, 3].map((d) => (
            <Chip key={d} label={String(d)} active={form.days === d} onPress={() => setForm({ ...form, days: d })} />
          ))}
        </View>

        <Text style={styles.label}>{t.stay}</Text>
        <TextInput
          style={styles.input}
          value={form.stayArea}
          onChangeText={(stayArea) => setForm({ ...form, stayArea })}
        />

        <Text style={styles.label}>{t.interests}</Text>
        <View style={styles.row}>
          {ALL.map((i) => (
            <Chip
              key={i}
              label={INTEREST_LABELS[form.lang][i]}
              active={form.interests.includes(i)}
              onPress={() => toggle(i)}
            />
          ))}
        </View>

        <Button label={t.makePlan} onPress={submit} disabled={busy || form.interests.length === 0} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 15, fontWeight: '600', color: colors.ink },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
