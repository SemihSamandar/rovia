import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { PlanningOverlay } from '../../components/PlanningOverlay';
import { Pressable } from '../../components/Pressable';
import { StepScreen, TRIP_STEPS } from '../../components/StepScreen';
import { Button, colors } from '../../components/ui';
import { READY_ROUTES } from '../../data/readyRoutes';
import { contentLang } from '../../i18n/langs';
import { planReady } from '../../lib/aiRoute';
import { useApp } from '../../state/AppState';

/**
 * Adım 2 — Semtler: her güne bir hazır rota. Önerilenler seçili gelir; gün sayısı kadar seçilir.
 * Kendi rotasını isteyen ilgi alanları ve kalınan yerle devam eder, orada yapay zekâ çizer.
 */
export default function TripDistrictsStep() {
  const { profile, setPlan } = useApp();
  const lang = contentLang(profile.lang);
  const days = Math.min(profile.days, READY_ROUTES.length);
  const [picked, setPicked] = useState<string[]>(() => READY_ROUTES.slice(0, days).map((r) => r.id));
  const [busy, setBusy] = useState(false);

  // Gün sayısı dolunca yeni seçim en son seçilenin yerine geçer. Tarih değişip gün azalırsa fazlası düşer.
  const chosen = picked.slice(0, days);
  const toggle = (id: string) =>
    setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen.slice(0, days - 1), id]);

  const submit = async () => {
    setBusy(true);
    try {
      setPlan(await planReady(profile, chosen));
      router.push('/plan');
    } catch (e) {
      console.warn('Hazır rota kurulamadı:', e);
      Alert.alert(TEXT.failed[lang]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <StepScreen
      step={2}
      total={TRIP_STEPS}
      title={TEXT.title[lang]}
      hint={days > 1 ? TEXT.hintMany[lang].replace('{n}', String(days)) : TEXT.hintOne[lang]}
      nextLabel={TEXT.next[lang]}
      nextDisabled={chosen.length === 0}
      busy={busy}
      onNext={submit}
    >
      <View style={styles.list}>
        {READY_ROUTES.map((r) => {
          const active = chosen.includes(r.id);
          const notes = [
            r.niche ? TEXT.niche[lang] : null,
            r.closedOn !== undefined ? TEXT.closed[lang].replace('{day}', DAYS[lang][r.closedOn]) : null,
          ].filter(Boolean);
          return (
            <Pressable
              key={r.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: active }}
              disabled={busy}
              onPress={() => toggle(r.id)}
              style={({ pressed }) => [styles.card, active && styles.cardActive, pressed && { opacity: 0.8 }]}
            >
              <View style={styles.body}>
                <Text style={styles.name}>{r.name[lang]}</Text>
                <Text style={styles.about}>{r.about[lang]}</Text>
                {notes.length > 0 && <Text style={styles.note}>{notes.join(' · ')}</Text>}
              </View>
              <View style={[styles.check, active && styles.checkActive]}>
                {active && <Text style={styles.checkText}>✓</Text>}
              </View>
            </Pressable>
          );
        })}
        <Button label={TEXT.own[lang]} variant="ghost" arrow disabled={busy} onPress={() => router.push('/trip/interests')} />
      </View>
      <PlanningOverlay visible={busy} />
    </StepScreen>
  );
}

const DAYS = {
  tr: ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

const TEXT = {
  title: { tr: 'Nereleri gezelim?', en: 'Where shall we walk?' },
  hintOne: { tr: 'Bir semt seç. Rotası ve haritası hazır.', en: 'Pick a neighbourhood. Its route and map are ready.' },
  hintMany: {
    tr: 'Her güne bir semt: en çok {n} tane seç. Önerdiklerimiz seçili.',
    en: 'One neighbourhood a day: pick up to {n}. Our suggestions are selected.',
  },
  next: { tr: 'Rotayı hazırla', en: 'Prepare the route' },
  niche: { tr: 'Az bilinen rota', en: 'Off the beaten path' },
  closed: { tr: '{day} günü kapalı', en: 'Closed on {day}s' },
  own: { tr: 'Kendi rotamı kurmak istiyorum', en: 'I want to build my own route' },
  failed: { tr: 'Rota hazırlanamadı. Yeniden dene.', en: 'The route could not be prepared. Try again.' },
};

const styles = StyleSheet.create({
  list: { gap: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: '#fff',
  },
  cardActive: { borderColor: colors.brand, backgroundColor: colors.accentSoft },
  body: { flex: 1, gap: 3 },
  name: { fontSize: 18, fontWeight: '700', color: colors.ink },
  about: { fontSize: 14, lineHeight: 20, color: colors.muted },
  note: { fontSize: 13, fontWeight: '600', color: colors.accent, marginTop: 2 },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkActive: { borderColor: colors.brand, backgroundColor: colors.brand },
  checkText: { fontSize: 15, fontWeight: '800', color: colors.ink },
});
