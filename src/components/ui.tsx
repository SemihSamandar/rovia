import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Pressable } from './Pressable';

/** Renkler jüri sunumunun paletinden: krem zemin, koyu bordo yazı, sofra sarısı. */
export const colors = {
  bg: '#F6EEE3', // krem
  ink: '#2A1418', // koyu bordo
  muted: '#6E5B57',
  brand: '#F2C046', // sofra sarısı: dolgular, seçim, büyük başlıklar
  accent: '#8B5A00', // altın kahve: krem üzerinde okunması gereken vurgu yazıları
  accentSoft: '#F7E5B8',
  line: '#E5D8C7',
  ok: '#2F7D5B',
};

/** Marka yazı tipi (logo ve slogan): sistemde hazır gelen serif. */
export const BRAND_FONT = Platform.select({ ios: 'Georgia', default: 'serif' });

/** Başlık yazı tipi: sunumdaki dar, kalın Anton. Kök düzende yüklenir. */
export const DISPLAY_FONT = 'Anton_400Regular';

export const BUTTON_HEIGHT = 58;

export function Screen({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.screen, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

type ButtonVariant = 'primary' | 'ghost' | 'dark' | 'light';

/**
 * Hap (pill) biçimli buton. primary: sofra kırmızısı, gölgeli; ghost: yumuşak
 * dolgu; dark/light: giriş sağlayıcıları için. Basınca hafifçe küçülür.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  arrow,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  /** Etiketin solunda gösterilen simge. */
  icon?: ReactNode;
  /** Sağda ok rozeti (ileri yönlü eylemler için). */
  arrow?: boolean;
}) {
  const v = VARIANTS[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        v.box,
        pressed && styles.btnPressed,
        disabled && !loading && styles.btnDisabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.text.color} />
      ) : (
        <>
          {icon && <View style={styles.btnIcon}>{icon}</View>}
          <Text style={[styles.btnText, v.text]} numberOfLines={1}>
            {label}
          </Text>
          {arrow && (
            <View style={[styles.btnArrow, { backgroundColor: v.arrowBg }]}>
              <Text style={[styles.btnArrowText, { color: v.arrowFg }]}>→</Text>
            </View>
          )}
        </>
      )}
    </Pressable>
  );
}

const VARIANTS: Record<ButtonVariant, { box: ViewStyle; text: { color: string }; arrowBg: string; arrowFg: string }> = {
  primary: {
    box: {
      backgroundColor: colors.brand,
      shadowColor: colors.accent,
      shadowOpacity: 0.25,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 8 },
      elevation: 6,
    },
    text: { color: colors.ink },
    arrowBg: 'rgba(42,20,24,0.12)',
    arrowFg: colors.ink,
  },
  ghost: {
    box: { backgroundColor: colors.accentSoft },
    text: { color: colors.accent },
    arrowBg: colors.accent,
    arrowFg: '#fff',
  },
  dark: {
    box: {
      backgroundColor: colors.ink,
      shadowColor: '#000',
      shadowOpacity: 0.18,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 6 },
      elevation: 4,
    },
    text: { color: '#fff' },
    arrowBg: 'rgba(255,255,255,0.18)',
    arrowFg: '#fff',
  },
  light: {
    box: {
      backgroundColor: '#fff',
      borderWidth: 1,
      borderColor: colors.line,
      shadowColor: '#000',
      shadowOpacity: 0.06,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    text: { color: colors.ink },
    arrowBg: colors.accentSoft,
    arrowFg: colors.accent,
  },
};

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 20, gap: 14 },
  title: { fontSize: 26, fontWeight: '700', color: colors.ink },
  muted: { fontSize: 15, color: colors.muted, lineHeight: 21 },
  btn: {
    minHeight: BUTTON_HEIGHT,
    borderRadius: BUTTON_HEIGHT / 2,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  btnPressed: { transform: [{ scale: 0.97 }], opacity: 0.92 },
  btnDisabled: { opacity: 0.45 },
  btnText: { fontSize: 17, fontWeight: '700', letterSpacing: 0.2, flexShrink: 1 },
  btnIcon: { width: 24, alignItems: 'center' },
  btnArrow: {
    position: 'absolute',
    right: 8,
    width: BUTTON_HEIGHT - 16,
    height: BUTTON_HEIGHT - 16,
    borderRadius: (BUTTON_HEIGHT - 16) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnArrowText: { fontSize: 20, fontWeight: '700', marginTop: -2 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#fff',
  },
  chipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { color: colors.ink, fontSize: 14 },
});
