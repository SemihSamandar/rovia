import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ART_GRID } from '../../components/ArtTile';
import { InterestTile } from '../../components/InterestTile';
import { StepScreen, OWN_TRIP_STEPS } from '../../components/StepScreen';
import { INTEREST_TEXT } from '../../i18n/interests';
import { INTERESTS, type Interest } from '../../lib/types';
import { useApp } from '../../state/AppState';

/**
 * Kendi rotasını kuranlar, adım 3 — İlgi alanları; ardından kalınan semt seçilir.
 * On iki kategori iki sütunlu ızgarada kare kutular: büyük ikon ve ad;
 * seçilen kutu bordoya döner.
 */
export default function TripInterestsStep() {
  const { t, profile, setProfile } = useApp();
  const [interests, setInterests] = useState<Interest[]>(profile.interests);
  const text = INTEREST_TEXT[profile.lang];

  const toggle = (i: Interest) => setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  const submit = () => {
    setProfile({ ...profile, interests });
    router.push('/trip/area');
  };

  return (
    <StepScreen
      step={3}
      total={OWN_TRIP_STEPS}
      title={t.interestsTitle}
      hint={t.interestsHint}
      nextDisabled={interests.length === 0}
      onNext={submit}
    >
      <View style={ART_GRID}>
        {INTERESTS.map((id) => (
          <InterestTile
            key={id}
            id={id}
            label={text.label[id]}
            active={interests.includes(id)}
            onPress={() => toggle(id)}
          />
        ))}
      </View>
    </StepScreen>
  );
}
