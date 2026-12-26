import { useRef, type ReactNode } from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../state/AppState';
import { Icon, type IconName } from './Icon';
import { Pressable } from './Pressable';
import { colors } from './ui';

/** Alttan açılan sayfa; dışına dokununca kapanır. */
export function BottomSheet({
  visible,
  onClose,
  onDismiss,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  /** Kapanma hareketi bitince (yalnız iOS). */
  onDismiss?: () => void;
  children: ReactNode;
}) {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onDismiss={onDismiss}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={t.close} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>{children}</View>
    </Modal>
  );
}

export interface MenuItem {
  icon: IconName;
  label: string;
  onPress: () => void;
}

/**
 * Eylem listesi olarak alt sayfa. Eylem, sayfa tamamen kapanınca çalışır: iOS kapanan pencerenin
 * üstüne yenisini (Sofra, dil listesi) açamıyor, menü ekranda takılı kalıyor.
 */
export function MenuSheet({ visible, onClose, items }: { visible: boolean; onClose: () => void; items: MenuItem[] }) {
  const chosen = useRef<(() => void) | null>(null);
  const run = () => {
    const action = chosen.current;
    chosen.current = null;
    action?.();
  };
  return (
    <BottomSheet visible={visible} onClose={onClose} onDismiss={run}>
      {items.map((item) => (
        <Pressable
          key={item.label}
          accessibilityRole="button"
          onPress={() => {
            chosen.current = item.onPress;
            onClose();
            if (Platform.OS !== 'ios') run();
          }}
          style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}
        >
          <Icon name={item.icon} color={colors.ink} />
          <Text style={styles.itemText}>{item.label}</Text>
        </Pressable>
      ))}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // Sayfanın altına da uzanır: yuvarlak köşelerin arkası da kararsın.
  backdrop: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(42,20,24,0.4)' },
  sheet: {
    marginTop: 'auto',
    backgroundColor: colors.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  item: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 16 },
  itemText: { flex: 1, fontSize: 17, fontWeight: '500', color: colors.ink },
});
