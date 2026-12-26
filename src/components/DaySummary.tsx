import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { stopPhoto } from '../data/visuals';
import { contentLang } from '../i18n/langs';
import type { RouteStop } from '../lib/types';
import { useApp } from '../state/AppState';
import { StopImage } from './StopImage';
import { Button, Heading, colors } from './ui';

/** Gün sonu: dinlenen hikâyeler ve günün durakları. */
export function DaySummary({
  stops,
  heard,
  onDone,
}: {
  stops: RouteStop[];
  /** Yanına varılıp hikâyesi başlayan durakların kimlikleri. */
  heard: string[];
  onDone: () => void;
}) {
  const { t, profile } = useApp();
  const lang = contentLang(profile.lang);
  const insets = useSafeAreaInsets();
  const walked = stops.reduce((sum, s, i) => sum + (i > 0 ? s.walkMin : 0), 0);
  const figures: [number, string][] = [
    [stops.length, t.stopsLabel],
    [heard.length, t.storiesHeard],
    [walked, `${t.minShort} ${t.walk}`],
  ];

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Heading style={styles.title}>{t.dayDone}</Heading>
        <View style={styles.figures}>
          {figures.map(([n, label]) => (
            <View key={label} style={styles.figure}>
              <Heading accessibilityRole="text" style={styles.number}>
                {n}
              </Heading>
              <Text style={styles.label}>{label}</Text>
            </View>
          ))}
        </View>
        {stops.map((s) => (
          <View key={s.poi.id} style={styles.stop}>
            <StopImage source={stopPhoto(s.poi.id)} category={s.poi.category} iconSize={34} style={styles.thumb} />
            <Text style={styles.name}>{s.poi.sofra ? t.sponsoredFood : s.poi.name[lang]}</Text>
          </View>
        ))}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
        <Button label={t.backToToday} onPress={onDone} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 48, paddingBottom: 24, gap: 12 },
  title: { fontSize: 36, lineHeight: 44 },
  figures: { flexDirection: 'row', marginTop: 12, marginBottom: 20 },
  figure: { flex: 1 },
  number: { fontSize: 40, lineHeight: 50 },
  label: { fontSize: 15, color: colors.muted },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  thumb: { width: 60, height: 60, borderRadius: 12 },
  name: { flex: 1, fontSize: 17, fontWeight: '500', color: colors.ink },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
});
