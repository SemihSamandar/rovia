import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Muted, Screen, colors } from '../components/ui';
import type { Lang } from '../lib/types';
import { useApp } from '../state/AppState';

const LANGS: { code: Lang; label: string }[] = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
];

/** 01 — Önce dil. */
export default function LanguageScreen() {
  const { t, setLang } = useApp();

  const choose = (lang: Lang) => {
    setLang(lang);
    router.push('/profile');
  };

  return (
    <Screen style={{ justifyContent: 'center' }}>
      <View style={styles.brand}>
        <Text style={styles.logo}>ROVIA</Text>
        <Muted>{t.tagline}</Muted>
      </View>
      <Text style={styles.label}>{t.chooseLang}</Text>
      {LANGS.map((l) => (
        <Button key={l.code} label={l.label} onPress={() => choose(l.code)} variant="ghost" />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', marginBottom: 40, gap: 6 },
  logo: { fontSize: 44, fontWeight: '800', letterSpacing: 6, color: colors.accent },
  label: { fontSize: 16, fontWeight: '600', color: colors.ink },
});
