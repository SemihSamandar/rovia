import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { StepScreen, TRIP_STEPS } from '../../components/StepScreen';
import { TripCalendar, rangeFromTrip, tripFromRange } from '../../components/TripDatePicker';
import { colors } from '../../components/ui';
import { useApp } from '../../state/AppState';
import { useAuth } from '../../state/Auth';

/** Adım 1 — Seyahat tarihleri (en fazla 5 gün). */
export default function TripDatesStep() {
  const { t, profile, setProfile } = useApp();
  const { signOut } = useAuth();
  const [range, setRange] = useState(() => rangeFromTrip(profile.arrival, profile.days));
  const trip = tripFromRange(range);

  const next = () => {
    if (!trip) return;
    setProfile({ ...profile, ...trip });
    router.push('/trip/interests');
  };

  return (
    <StepScreen
      step={1}
      total={TRIP_STEPS}
      title={t.datesTitle}
      hint={t.datesHint}
      nextDisabled={!trip}
      onNext={next}
      topRight={
        <Pressable accessibilityRole="button" hitSlop={10} onPress={signOut}>
          {({ pressed }) => <Text style={[styles.signOut, pressed && { opacity: 0.6 }]}>{t.signOut}</Text>}
        </Pressable>
      }
    >
      <TripCalendar lang={profile.lang} value={range} onChange={setRange} />
    </StepScreen>
  );
}

const styles = StyleSheet.create({
  signOut: { fontSize: 14, fontWeight: '600', color: colors.muted, textDecorationLine: 'underline' },
});
