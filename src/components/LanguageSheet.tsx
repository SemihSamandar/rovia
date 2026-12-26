import { StyleSheet, Text } from 'react-native';
import { LANGUAGES } from '../i18n/langs';
import { saveUserLang } from '../lib/userPrefs';
import { useApp } from '../state/AppState';
import { useAuth } from '../state/Auth';
import { BottomSheet } from './BottomSheet';
import { Icon } from './Icon';
import { Pressable } from './Pressable';
import { colors } from './ui';

/** Dil seçimi: dokununca arayüz hemen o dile geçer; girişliyse hesaba da yazılır. */
export function LanguageSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { profile, pickLang } = useApp();
  const { session } = useAuth();
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      {LANGUAGES.map((l) => {
        const active = profile.lang === l.code;
        return (
          <Pressable
            key={l.code}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            onPress={() => {
              pickLang(l.code);
              if (session) saveUserLang(session.uid, l.code).catch((e) => console.warn('Dil hesaba yazılamadı:', e));
              onClose();
            }}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{l.label}</Text>
            {active && <Icon name="check" color={colors.ink} />}
          </Pressable>
        );
      })}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 17, color: colors.ink },
  labelActive: { fontWeight: '700' },
});
