import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountMenu } from '../components/AccountMenu';
import { DeviceRow } from '../components/DeviceRow';
import { Pressable } from '../components/Pressable';
import { StopImage } from '../components/StopImage';
import { daysUntil } from '../components/TripDatePicker';
import { Button, Heading, colors } from '../components/ui';
import { stopPhoto } from '../data/visuals';
import { contentLang } from '../i18n/langs';
import { withCount } from '../i18n/screens';
import { formatClock } from '../lib/geo';
import { useApp } from '../state/AppState';

/** Bugün: rota onaylandıktan sonraki ana ekran. Günün durakları, Damla'nın durumu ve yürüyüşe başlama. */
export default function TodayScreen() {
  const { t, plan, profile } = useApp();
  const lang = contentLang(profile.lang);
  const insets = useSafeAreaInsets();
  const left = daysUntil(profile.arrival);
  const day = plan[Math.min(plan.length - 1, Math.max(0, -left))];
  if (!day) return null;

  const cover = day.stops.find((s) => stopPhoto(s.poi.id));
  const walkTotal = day.stops.reduce((sum, s, i) => sum + (i > 0 ? s.walkMin : 0), 0);
  const date = new Date().toLocaleDateString(profile.lang, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topRow}>
        <Text style={styles.date}>{left > 0 ? withCount(t.startsIn, left) : date}</Text>
        <AccountMenu
          items={[
            { icon: 'route', label: t.newRoute, onPress: () => router.push('/trip/dates') },
            { icon: 'device', label: t.myDevice, onPress: () => router.push('/device') },
          ]}
        />
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Heading style={styles.title}>{day.title ?? `${t.day} ${day.day}`}</Heading>
        <Text style={styles.stats}>
          {day.stops.length} {t.stopsLabel}, {walkTotal} {t.minShort} {t.walk}
        </Text>

        {cover && (
          <StopImage source={stopPhoto(cover.poi.id)} category={cover.poi.category} iconSize={0} style={styles.cover} />
        )}

        <View style={styles.device}>
          <DeviceRow />
        </View>

        <View>
          {day.stops.map((s, i) => (
            <View key={s.poi.id} style={[styles.stop, i > 0 && styles.stopLine]}>
              <Text style={styles.time}>{formatClock(s.arriveAt)}</Text>
              <Text style={styles.name} numberOfLines={2}>
                {s.poi.sofra ? t.sponsoredFood : s.poi.name[lang]}
              </Text>
            </View>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/plan')}
          style={({ pressed }) => [styles.more, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.moreText}>{t.seeRoute}</Text>
        </Pressable>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
        {day.approved ? (
          <Button label={t.startWalk} onPress={() => router.push({ pathname: '/walk', params: { day: day.day } })} />
        ) : (
          // Yeni çizilen rota onaylanmadan buraya dönüldü: önce onay.
          <Button label={t.seeRoute} onPress={() => router.push('/plan')} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topRow: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 12,
  },
  date: { fontSize: 16, color: colors.muted },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  title: { fontSize: 36, lineHeight: 44 },
  stats: { marginTop: 6, fontSize: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  cover: { marginTop: 20, width: '100%', height: 220, borderRadius: 20 },
  device: { marginTop: 16, marginBottom: 12 },
  stop: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12 },
  stopLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  time: { width: 48, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] },
  name: { flex: 1, fontSize: 17, lineHeight: 23, fontWeight: '500', color: colors.ink },
  more: { minHeight: 48, justifyContent: 'center' },
  moreText: { fontSize: 16, fontWeight: '600', color: colors.accent },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
});
