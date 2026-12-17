import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { TripDateField } from '../components/TripDatePicker';
import { Button, Chip, Screen, Title, colors } from '../components/ui';
import { POIS } from '../data/pois';
import { INTEREST_LABELS } from '../i18n/strings';
import { planner } from '../lib/planner';
import type { Interest } from '../lib/types';
import { useApp } from '../state/AppState';

const ALL: Interest[] = ['history', 'architecture', 'museum', 'food', 'market', 'nature'];
// Pilot bölge başlangıcı: Sultanahmet Meydanı
const START = { lat: 41.0067, lng: 28.9767 };

/** 01 — Kısa profil: seyahat tarihleri (en fazla 5 gün) ve ilgi alanları. */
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
        <TripDateField
          arrival={form.arrival}
          days={form.days}
          lang={form.lang}
          onChange={({ arrival, days }) => setForm({ ...form, arrival, days })}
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
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
