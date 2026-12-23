import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ART_GRID } from '../../components/ArtTile';
import { InterestTile } from '../../components/InterestTile';
import { StepScreen, TRIP_STEPS } from '../../components/StepScreen';
import { INTEREST_GROUPS, groupLabel } from '../../i18n/interests';
import type { Interest } from '../../lib/types';
import { useApp } from '../../state/AppState';

/**
 * Adım 2 — İlgi alanları; ardından kalınan yer haritadan seçilir.
 * On iki ilgi alanı altı kutuda (yakın olanlar birleşik), iki sütunlu ızgarada kare kutular:
 * büyük ikon ve ad. Kutu seçilince içindeki bütün alanlar seçilir.
 */
export default function TripInterestsStep() {
  const { t, profile, setProfile } = useApp();
  const [interests, setInterests] = useState<Interest[]>(profile.interests);
  // Kutu, içindeki alanlardan biri seçiliyse seçili görünür (eski profillerde tek alan seçili olabilir).
  const isOn = (g: readonly Interest[]) => g.some((i) => interests.includes(i));
  const toggle = (g: readonly Interest[]) =>
    setInterests((cur) => (g.some((i) => cur.includes(i)) ? cur.filter((x) => !g.includes(x)) : [...cur, ...g]));

  const submit = () => {
    setProfile({ ...profile, interests });
    router.push('/trip/area');
  };

  return (
    <StepScreen
      step={2}
      total={TRIP_STEPS}
      title={t.interestsTitle}
      hint={t.interestsHint}
      nextDisabled={interests.length === 0}
      onNext={submit}
    >
      <View style={ART_GRID}>
        {INTEREST_GROUPS.map((g) => (
          <InterestTile
            key={g[0]}
            id={g[0]}
            label={groupLabel(profile.lang, g)}
            active={isOn(g)}
            onPress={() => toggle(g)}
          />
        ))}
      </View>
    </StepScreen>
  );
}
