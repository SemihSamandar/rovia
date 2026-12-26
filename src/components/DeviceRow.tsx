import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../state/AppState';
import { useDevice } from '../state/Device';
import { Icon } from './Icon';
import { Pressable } from './Pressable';
import { colors } from './ui';

/** Damla'nın durumu tek satırda; bağlıysa Cihazım, değilse bağlantı ekranı açılır. */
export function DeviceRow() {
  const { t } = useApp();
  const { status } = useDevice();
  const on = status === 'on';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(on ? '/device' : '/device/connect')}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <Icon name="device" color={on ? colors.ok : colors.ink} />
      <View style={styles.info}>
        <Text style={[styles.label, on && { color: colors.ok }]}>
          {on ? t.deviceOn : status === 'lost' ? t.deviceLost : t.deviceOff}
        </Text>
        {on && <Text style={styles.hint}>{t.pocketHint}</Text>}
      </View>
      {on ? <Icon name="forward" size={18} color={colors.muted} /> : <Text style={styles.action}>{t.pairStart}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  info: { flex: 1, gap: 2 },
  label: { fontSize: 16, fontWeight: '600', color: colors.ink },
  hint: { fontSize: 14, lineHeight: 19, color: colors.muted },
  action: { fontSize: 16, fontWeight: '600', color: colors.accent },
});
