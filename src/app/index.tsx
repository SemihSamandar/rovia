import { Redirect } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { LanguageSheet } from '../components/LanguageSheet';
import { Pressable } from '../components/Pressable';
import { SignInButtons } from '../components/SignInButtons';
import { FLOATING, Heading, SERIF, colors } from '../components/ui';
import { WELCOME_PHOTO } from '../data/visuals';
import { LANGUAGES } from '../i18n/langs';
import { useApp } from '../state/AppState';
import { useAuth } from '../state/Auth';

/** İlk ekran. Girişliyse beklemeden geçer: onaylı rota varsa Bugün, yoksa seyahat adımları. */
export default function IndexScreen() {
  const { plan } = useApp();
  const { session } = useAuth();
  if (session) return <Redirect href={plan.some((d) => d.approved) ? '/today' : '/trip/dates'} />;
  return <Welcome />;
}

/** Açılış: tek fotoğraf, altında marka, söz ve giriş yöntemleri. Dil telefondan gelir, köşeden değişir. */
function Welcome() {
  const { t, profile } = useApp();
  const insets = useSafeAreaInsets();
  const [langOpen, setLangOpen] = useState(false);

  return (
    <View style={styles.root}>
      <View style={styles.photoFrame}>
        <Image source={WELCOME_PHOTO} style={styles.photo} resizeMode="cover" fadeDuration={0} accessible={false} />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.changeLang}
        onPress={() => setLangOpen(true)}
        style={({ pressed }) => [styles.lang, FLOATING, { top: insets.top + 8 }, pressed && { opacity: 0.7 }]}
      >
        <Icon name="globe" size={20} color={colors.ink} />
        <Text style={styles.langText}>{LANGUAGES.find((l) => l.code === profile.lang)?.label}</Text>
      </Pressable>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <Text style={styles.logo}>ROVIA</Text>
        <Heading style={styles.tagline}>{t.onb2Title}</Heading>
        <Text style={styles.body}>{t.onb2Body}</Text>
        <SignInButtons />
      </View>

      <LanguageSheet visible={langOpen} onClose={() => setLangOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  // Fotoğraf alt bloğun altına 28 taşar: yuvarlak köşelerin arkasında zemin görünmesin.
  photoFrame: { flex: 1, marginBottom: -28, overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  lang: {
    position: 'absolute',
    right: 16,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
  },
  langText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  bottom: {
    paddingHorizontal: 24,
    paddingTop: 28,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  logo: { fontFamily: SERIF, fontSize: 18, letterSpacing: 4, color: colors.accent },
  tagline: { marginTop: 10, fontSize: 34, lineHeight: 42 },
  body: { marginTop: 10, marginBottom: 24, fontSize: 16, lineHeight: 23, color: colors.muted },
});
