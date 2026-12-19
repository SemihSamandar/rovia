import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AREA_ART } from '../../components/areaArt';
import { ART_GRID, ArtTile } from '../../components/ArtTile';
import { PlanningOverlay } from '../../components/PlanningOverlay';
import { StepScreen, TRIP_STEPS } from '../../components/StepScreen';
import { AREAS, findArea } from '../../data/areas';
import { planTrip } from '../../lib/aiRoute';
import { useApp } from '../../state/AppState';

/**
 * Adım 3 — Kalınan semt (her günün başlangıcı); ardından yapay zekâ rotayı çizer.
 * İlgi alanı ekranıyla aynı kartlar: semtin simge yapısının minyatürü (yoksa izometrik sahne) ve ad.
 */
export default function TripAreaStep() {
  const { t, profile, setProfile, setPlan } = useApp();
  const [areaId, setAreaId] = useState(() => findArea(profile.stayArea).id);
  const [busy, setBusy] = useState(false);

  const pick = (id: string) => {
    if (busy) return;
    setAreaId(id);
  };

  const submit = async () => {
    setBusy(true);
    const next = { ...profile, stayArea: areaId };
    setProfile(next);
    try {
      const { plan } = await planTrip(next);
      setPlan(plan);
      router.push('/plan');
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepScreen
      step={3}
      total={TRIP_STEPS}
      title={t.areaTitle}
      hint={t.areaHint}
      nextLabel={t.makePlan}
      busy={busy}
      onNext={submit}
    >
      <View style={ART_GRID}>
        {AREAS.map((a) => (
          <ArtTile
            key={a.id}
            role="radio"
            art={AREA_ART[a.id]}
            label={a.name}
            active={a.id === areaId}
            disabled={busy}
            onPress={() => pick(a.id)}
          />
        ))}
      </View>
      <PlanningOverlay visible={busy} />
    </StepScreen>
  );
}
