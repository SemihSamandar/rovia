import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import type { Lang } from '../lib/types';
import { useApp } from '../state/AppState';
import { Icon, type IconName } from './Icon';
import { Pressable } from './Pressable';

/**
 * Renkler jüri sunumunun paletinden. Görevleri ayrı: krem zemin, koyu bordo yazı ve başlık;
 * sofra sarısı yalnızca ana düğme ve seçim. Krem üzerinde sarı yazı kullanılmaz (okunmuyor).
 */
export const colors = {
  bg: '#F6EEE3', // krem
  ink: '#2A1418', // koyu bordo
  muted: '#6E5B57',
  surface: '#FFFCF7', // krem üstünde duran kart ve alan
  brand: '#F2C046', // sofra sarısı: yalnız ana düğme ve seçim
  accent: '#8B5A00', // altın kahve: krem üzerinde okunması gereken vurgu yazıları
  accentSoft: '#F7E5B8',
  line: '#E5D8C7',
  ok: '#2F7D5B',
  route: '#1A73E8', // haritadaki yürüme yolu
};

/** Başlık yazı tipi. Literata'da Latin ve Kiril harfleri var, Arap harfi yok: Arapçada sistem yazısı. */
export const SERIF = 'Literata_600SemiBold';
export const serif = (lang: Lang): TextStyle =>
  lang === 'ar' ? { fontWeight: '700' } : { fontFamily: SERIF, fontWeight: 'normal' };

/** Kartların ve düğmelerin ortak gölgesi: haritanın ya da fotoğrafın üstünde duranlar için. */
export const FLOATING: ViewStyle = {
  shadowColor: '#2A1418',
  shadowOpacity: 0.14,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 5,
};

export const BUTTON_HEIGHT = 56;

export function Screen({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.screen, style]}>{children}</View>;
}

/** Seçilen dilin başlık yazı tipiyle metin. */
export function Heading({ style, ...rest }: TextProps) {
  const { profile } = useApp();
  return <Text accessibilityRole="header" {...rest} style={[styles.heading, serif(profile.lang), style]} />;
}

export function Title({ children }: { children: ReactNode }) {
  return <Heading>{children}</Heading>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

type ButtonVariant = 'primary' | 'outline' | 'plain' | 'dark' | 'light';

/**
 * Hap biçimli düğme. primary: ekranın tek ana eylemi (sofra sarısı); outline: ikinci eylem;
 * plain: zeminsiz, vazgeçme gibi eylemler; dark/light: giriş sağlayıcıları.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  /** Etiketin solunda gösterilen simge. */
  icon?: ReactNode;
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
        </>
      )}
    </Pressable>
  );
}

const VARIANTS: Record<ButtonVariant, { box: ViewStyle; text: { color: string } }> = {
  primary: { box: { backgroundColor: colors.brand }, text: { color: colors.ink } },
  outline: { box: { borderWidth: 1.5, borderColor: colors.ink }, text: { color: colors.ink } },
  plain: { box: { minHeight: 48 }, text: { color: colors.ink } },
  dark: { box: { backgroundColor: colors.ink }, text: { color: '#fff' } },
  light: { box: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line }, text: { color: colors.ink } },
};

/** Yuvarlak simge düğmesi (geri, kapat, daha fazla). `floating`: harita ya da fotoğraf üstünde. */
export function IconButton({
  name,
  label,
  onPress,
  floating,
  style,
}: {
  name: IconName;
  /** Ekran okuyucu için ad. */
  label: string;
  onPress: () => void;
  floating?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.iconBtn, floating && [styles.iconBtnFloating, FLOATING], pressed && { opacity: 0.6 }, style]}
    >
      <Icon name={name} size={24} color={colors.ink} />
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 20, gap: 14 },
  heading: { fontSize: 30, color: colors.ink },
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
  btnText: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  btnIcon: { width: 24, alignItems: 'center' },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  iconBtnFloating: { backgroundColor: colors.surface },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { color: colors.ink, fontSize: 14 },
});
