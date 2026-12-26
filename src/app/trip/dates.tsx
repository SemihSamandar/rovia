import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AccountMenu } from '../../components/AccountMenu';
import { StepScreen, TRIP_STEPS } from '../../components/StepScreen';
import { TripCalendar, rangeFromTrip, shortcutRange, tripFromRange } from '../../components/TripDatePicker';
import { Chip } from '../../components/ui';
import { useApp } from '../../state/AppState';

const SHORTCUTS = ['today', 'tomorrow', 'weekend'] as const;

/** Adım 1 — Seyahat tarihleri (en fazla 5 gün). */
export default function TripDatesStep() {
  const { t, profile, setProfile } = useApp();
  const [range, setRange] = useState(() => rangeFromTrip(profile.arrival, profile.days));
  // Kısa yol başka aya düşebilir: takvim o ayda yeniden açılsın.
  const [jumps, setJumps] = useState(0);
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
      topRight={<AccountMenu />}
    >
      <View style={styles.shortcuts}>
        {SHORTCUTS.map((k) => {
          const s = tripFromRange(shortcutRange(k));
          return (
            <Chip
              key={k}
              label={t[k]}
              active={!!trip && !!range.end && s?.arrival === trip.arrival && s.days === trip.days}
              onPress={() => {
                setRange(shortcutRange(k));
                setJumps((n) => n + 1);
              }}
            />
          );
        })}
      </View>
      <TripCalendar key={jumps} lang={profile.lang} value={range} onChange={setRange} />
    </StepScreen>
  );
}

const styles = StyleSheet.create({
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
});
