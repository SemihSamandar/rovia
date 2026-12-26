import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useReduceMotion } from './useReduceMotion';

/**
 * Damla'nın uygulamadaki tek görünümü: bütün ekranlar cihazı bu bileşenle gösterir.
 *
 * Görüntüler 3B modelden çizildi (design/yenileme/cihaz-3b); ekrandaki resimler kartın kendi
 * çizim kodundan. Zeminleri uygulamanın zemin rengi (colors.bg): başka renkte bir yüzeye konmaz.
 */
export type DeviceScene = 'idle' | 'searching' | 'found' | 'on' | 'off';

const CLIPS = {
  search: require('../../assets/cihaz/cihaz-arama.mp4'),
  found: require('../../assets/cihaz/cihaz-bulundu.mp4'),
  on: require('../../assets/cihaz/cihaz-bagli.mp4'),
} as const;

const OFF = require('../../assets/cihaz/cihaz-kapali.png');

const CLIP_OF: Record<Exclude<DeviceScene, 'off'>, keyof typeof CLIPS> = {
  idle: 'search',
  searching: 'search',
  found: 'found',
  on: 'on',
};
/** Görüntülerin en boy oranı. */
const ASPECT = 760 / 960;
/** "Bulundu" videosunun süresi (ms); hareket azaltılmışsa aynı sürede geçilir. */
const FOUND_MS = 2700;

export function DeviceStage({
  scene,
  height,
  onFoundEnd,
}: {
  scene: DeviceScene;
  height: number;
  /** "Bulundu" sahnesi bitince bir kez çağrılır. */
  onFoundEnd?: () => void;
}) {
  const clip = scene === 'off' ? null : CLIP_OF[scene];
  return (
    <View
      // Süs: durum başlıkta yazıyor. Yerel video görünümü aksi hâlde "Video" diye okunuyor.
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height, width: height * ASPECT }}
    >
      {/* Kapalı cihaz hep altta: sahne değişirken video hazır olana kadar boşluk görünmez. */}
      <Image source={OFF} style={styles.fill} fadeDuration={0} accessible={false} />
      {clip && <Clip key={clip} clip={clip} onEnd={clip === 'found' ? onFoundEnd : undefined} />}
    </View>
  );
}

function Clip({ clip, onEnd }: { clip: keyof typeof CLIPS; onEnd?: () => void }) {
  const reduce = useReduceMotion();
  const player = useVideoPlayer(CLIPS[clip], (p) => {
    p.loop = clip !== 'found';
    p.muted = true;
    // Sessiz görüntü, çalan anlatımı ya da kullanıcının müziğini kesmesin.
    p.audioMixingMode = 'mixWithOthers';
  });

  useEffect(() => {
    if (reduce) player.pause();
    else player.play();
  }, [player, reduce]);

  useEventListener(player, 'playToEnd', () => onEnd?.());
  // Hareket kapalıyken video oynamaz, "bitti" olayı da gelmez: süreyi burada say.
  useEffect(() => {
    if (!reduce || !onEnd) return;
    const id = setTimeout(onEnd, FOUND_MS);
    return () => clearTimeout(id);
  }, [reduce, onEnd]);

  return (
    <VideoView
      player={player}
      style={styles.fill}
      contentFit="cover"
      nativeControls={false}
      accessible={false}
      pointerEvents="none"
    />
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', width: '100%', height: '100%' },
});
