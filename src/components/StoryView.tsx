import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { stopPhoto } from '../data/visuals';
import { contentLang } from '../i18n/langs';
import type { Poi } from '../lib/types';
import { useApp } from '../state/AppState';
import { Icon } from './Icon';
import { Pressable } from './Pressable';
import { StopImage } from './StopImage';
import { Button, Heading, IconButton, colors } from './ui';

/** Varış ve hikâye: durağın fotoğrafı, ses denetimi ve okunabilir metin. Yürüyüşün üstünü kaplar. */
export function StoryView({
  poi,
  text,
  playing,
  last,
  onToggle,
  onNext,
  onClose,
  onSofra,
}: {
  poi: Poi;
  text: string;
  playing: boolean;
  /** Günün son durağı. */
  last: boolean;
  onToggle: () => void;
  onNext: () => void;
  onClose: () => void;
  onSofra: () => void;
}) {
  const { t, profile } = useApp();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const lang = contentLang(profile.lang);

  return (
    <View style={styles.root} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <StopImage
          source={stopPhoto(poi.id)}
          category={poi.category}
          iconSize={140}
          style={[styles.photo, { height: height * 0.46 }]}
        />
        <View style={styles.sheet}>
          <View style={styles.head}>
            <View style={styles.names}>
              <Text style={styles.arrived}>{t.arrived}</Text>
              <Heading style={styles.name}>{poi.sofra ? t.sponsoredFood : poi.name[lang]}</Heading>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={playing ? t.pause : t.resume}
              onPress={onToggle}
              style={({ pressed }) => [styles.play, pressed && { opacity: 0.8 }]}
            >
              <Icon name={playing ? 'pause' : 'play'} size={28} color="#fff" weight={3} />
            </Pressable>
          </View>
          <Text style={styles.text}>{text}</Text>
          {poi.sofra && (
            <Button variant="outline" label={t.sofra} icon={<Icon name="table" color={colors.ink} />} onPress={onSofra} />
          )}
        </View>
      </ScrollView>

      <IconButton name="map" label={t.backToMap} floating onPress={onClose} style={[styles.close, { top: insets.top + 8 }]} />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 8 }]}>
        <Button label={last ? t.finishDay : t.nextStop} onPress={onNext} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg },
  scroll: { paddingBottom: 24 },
  photo: { width: '100%' },
  close: { position: 'absolute', left: 16 },
  sheet: {
    marginTop: -28,
    paddingHorizontal: 24,
    paddingTop: 28,
    gap: 20,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  names: { flex: 1, gap: 2 },
  arrived: { fontSize: 15, fontWeight: '600', color: colors.ok },
  name: { fontSize: 30, lineHeight: 38 },
  play: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontSize: 18, lineHeight: 29, color: colors.ink },
  footer: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: colors.bg },
});
