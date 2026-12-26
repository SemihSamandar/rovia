import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlanningOverlay } from '../../components/PlanningOverlay';
import { Pressable } from '../../components/Pressable';
import { StopImage } from '../../components/StopImage';
import { Icon } from '../../components/Icon';
import { Button, Heading, IconButton, colors } from '../../components/ui';
import { POIS } from '../../data/pois';
import { READY_ROUTES } from '../../data/readyRoutes';
import { routePhoto } from '../../data/visuals';
import { contentLang } from '../../i18n/langs';
import { planReady } from '../../lib/aiRoute';
import { useApp } from '../../state/AppState';

/** Hazır semt rotaları: gün başına bir yürüyüş, seçim sırasıyla. Gün sayısı kadar seçilebilir. */
export default function ReadyRoutesScreen() {
  const { t, profile, setPlan } = useApp();
  const lang = contentLang(profile.lang);
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // Dolunca en eski seçim düşer: kullanıcı önce kaldırmak zorunda kalmasın.
  const toggle = (id: string) =>
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-profile.days)));

  const submit = async () => {
    setBusy(true);
    try {
      setPlan(await planReady(profile, picked));
      router.push('/plan');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topRow}>
        <IconButton name="back" label={t.back} onPress={() => router.back()} />
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Heading style={styles.title}>{t.readyTitle}</Heading>
        <Text style={styles.hint}>{t.readyHint}</Text>
        {READY_ROUTES.map((r) => {
          const order = picked.indexOf(r.id);
          const on = order >= 0;
          return (
            <Pressable
              key={r.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={r.name[lang]}
              onPress={() => toggle(r.id)}
              style={({ pressed }) => [styles.card, on && styles.cardOn, pressed && { opacity: 0.8 }]}
            >
              <StopImage
                source={routePhoto(r.id)}
                category={POIS.find((p) => p.id === r.stops[0])?.category ?? 'history'}
                iconSize={52}
                style={styles.cover}
              />
              <View style={styles.info}>
                <Text style={styles.name}>{r.name[lang]}</Text>
                <Text style={styles.about}>{r.about[lang]}</Text>
                <Text style={styles.meta}>
                  {r.stops.length} {t.stopsLabel}
                  {r.niche ? ` · ${t.quiet}` : ''}
                </Text>
              </View>
              {on && (
                <View style={styles.badge}>
                  {profile.days > 1 ? (
                    <Text style={styles.badgeText}>{order + 1}</Text>
                  ) : (
                    <Icon name="check" size={16} color={colors.ink} weight={2.6} />
                  )}
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
        <Button label={t.makePlan} disabled={!picked.length} loading={busy} onPress={submit} />
      </View>
      <PlanningOverlay visible={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topRow: { height: 52, justifyContent: 'center', paddingHorizontal: 12 },
  body: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 12 },
  title: { fontSize: 32, lineHeight: 40 },
  hint: { marginTop: -4, marginBottom: 12, fontSize: 16, lineHeight: 23, color: colors.muted },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 10,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  cardOn: { borderColor: colors.brand, backgroundColor: colors.accentSoft },
  cover: { width: 92, height: 104, borderRadius: 12 },
  info: { flex: 1, gap: 4, paddingRight: 8 },
  name: { fontSize: 17, fontWeight: '600', color: colors.ink },
  about: { fontSize: 14, lineHeight: 20, color: colors.muted },
  meta: { fontSize: 13, fontWeight: '600', color: colors.accent },
  badge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
});
