import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DeviceStage } from '../../components/DeviceStage';
import { Icon } from '../../components/Icon';
import { Pressable } from '../../components/Pressable';
import { Button, Heading, IconButton, colors } from '../../components/ui';
import { useApp } from '../../state/AppState';
import { useDevice } from '../../state/Device';

/** Cihazım: Damla'nın durumu, bağlama ve kesme, kart haritası. Pil gösterilmez: kart pil bilgisi yollamıyor. */
export default function DeviceScreen() {
  const { t } = useApp();
  const { status, name, disconnect } = useDevice();
  const insets = useSafeAreaInsets();
  const on = status === 'on';

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom + 8 }]}>
      <View style={styles.topRow}>
        <IconButton name="back" label={t.back} onPress={() => router.back()} />
        <Text style={styles.screenTitle}>{t.myDevice}</Text>
        <View style={styles.side} />
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.stage}>
          <DeviceStage scene={on ? 'on' : 'off'} height={340} />
        </View>
        <Heading style={styles.title}>{on ? t.deviceOn : status === 'lost' ? t.deviceLost : t.deviceOff}</Heading>
        <Text style={styles.about}>{on ? name : t.pairBody}</Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/map-style')}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
        >
          <Icon name="map" color={colors.ink} />
          <Text style={styles.rowText}>{t.cardMap}</Text>
          <Icon name="forward" size={18} color={colors.muted} />
        </Pressable>
      </ScrollView>
      <View style={styles.footer}>
        {on ? (
          <Button variant="outline" label={t.disconnect} onPress={disconnect} />
        ) : (
          <Button label={t.pairStart} onPress={() => router.push('/device/connect')} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topRow: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  side: { width: 44 },
  screenTitle: { fontSize: 17, fontWeight: '600', color: colors.ink },
  body: { paddingHorizontal: 20, paddingBottom: 24 },
  stage: { alignItems: 'center', paddingTop: 8, paddingBottom: 24 },
  title: { fontSize: 28, lineHeight: 36, textAlign: 'center' },
  about: { marginTop: 8, marginHorizontal: 12, fontSize: 16, lineHeight: 23, textAlign: 'center', color: colors.muted },
  row: {
    marginTop: 32,
    minHeight: 60,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
  rowText: { flex: 1, fontSize: 17, fontWeight: '500', color: colors.ink },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
});
