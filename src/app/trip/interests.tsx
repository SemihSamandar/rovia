import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ART_GRID, ArtTile } from '../../components/ArtTile';
import { CATEGORY_ART } from '../../components/categoryArt';
import { StepScreen, TRIP_STEPS } from '../../components/StepScreen';
import { INTEREST_LABELS } from '../../i18n/strings';
import type { Interest } from '../../lib/types';
import { useApp } from '../../state/AppState';

const ALL: Interest[] = ['history', 'architecture', 'museum', 'food', 'market', 'nature'];

/**
 * Adım 2 — İlgi alanları; ardından kalınan semt seçilir.
 * Airbnb Deneyimler'deki gibi yalnızca renkli izometrik çizim ve ad; seçim tik yerine çerçeveyle gösterilir.
 * Çizimler belirli bir yeri değil, kategorinin genel simgesini gösterir.
 */
export default function TripInterestsStep() {
  const { t, profile, setProfile } = useApp();
  const [interests, setInterests] = useState<Interest[]>(profile.interests);

  const toggle = (i: Interest) => setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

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
        {ALL.map((id) => (
          <ArtTile
            key={id}
            role="checkbox"
            art={CATEGORY_ART[id]}
            label={INTEREST_LABELS[profile.lang][id]}
            active={interests.includes(id)}
            onPress={() => toggle(id)}
          />
        ))}
      </View>
    </StepScreen>
  );
}
