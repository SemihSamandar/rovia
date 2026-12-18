import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BRAND_FONT, Button, colors } from '../components/ui';
import { LANGUAGES } from '../i18n/langs';
import type { Lang } from '../lib/types';
import { saveUserLang } from '../lib/userPrefs';
import { useApp } from '../state/AppState';
import { useAuth } from '../state/Auth';

/**
 * Her girişten sonra: diller alt alta listelenir. Bir satıra dokununca arayüz
 * hemen o dile geçer (önizleme); "İleri" ile seçim cihaza ve Firestore'a
 * (`users/{uid}`) kaydedilir ve kök düzendeki `Stack.Protected` koşulu
 * değişince takvim (tarih adımı) açılır.
 */
export default function LanguageScreen() {
  const { t, profile, langConfirmedFor, setLang, confirmLang } = useApp();
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const confirmed = !!session && langConfirmedFor === session.uid;

  // Takvime geçiş, onay durumu güncellendikten sonra yapılır (tarih adımları
  // `Stack.Protected` ile onaya bağlı). İlk açılışta bu oturumda dil zaten
  // onaylıysa (uygulama yeniden açıldı) doğrudan takvim açılır; liste altta kalır.
  const goNext = useRef(true);
  useEffect(() => {
    if (confirmed && goNext.current) {
      goNext.current = false;
      router.push('/trip/dates');
    }
  }, [confirmed]);

  const pick = (lang: Lang) => {
    setLang(lang);
  };

  const confirm = () => {
    if (!session) return;
    const lang = profile.lang;
    // Önce onay, sonra takvim. Takvimden geri dönülüp yeniden "İleri"ye
    // basıldıysa onay zaten vardır; o durumda doğrudan açılır.
    if (confirmed) router.push('/trip/dates');
    else goNext.current = true;
    confirmLang(lang, session.uid);
    // Hesaba yaz: bir sonraki girişte bu dil listede önceden seçili gelir.
    saveUserLang(session.uid, lang).catch((e) => console.warn('Dil hesaba yazılamadı:', e));
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 12 }]}>
      <Text style={styles.logo}>SOFRAM</Text>
      <Text style={styles.title}>{t.chooseLang}</Text>

      <ScrollView style={styles.list} contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {LANGUAGES.map((l) => {
          const active = profile.lang === l.code;
          return (
            <Pressable
              key={l.code}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={l.label}
              onPress={() => pick(l.code)}
              style={({ pressed }) => [styles.row, active && styles.rowActive, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.flag}>{l.flag}</Text>
              <Text style={styles.label}>{l.label}</Text>
              <View style={[styles.radio, active && styles.radioActive]}>
                {active && <View style={styles.radioDot} />}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      <Button label={t.nextStep} onPress={confirm} arrow />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20 },
  logo: { fontFamily: BRAND_FONT, fontSize: 30, fontWeight: '700', letterSpacing: 4, color: colors.accent },
  title: { marginTop: 14, fontSize: 28, lineHeight: 34, fontWeight: '700', color: colors.ink },
  list: { flex: 1, marginTop: 18 },
  listContent: { gap: 10, paddingBottom: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: '#fff',
  },
  // Kenarlık kalınlaşınca içerik kaymasın diye iç boşluk 1 azaltılır.
  rowActive: { borderWidth: 2, borderColor: colors.accent, backgroundColor: '#FFF8F3', paddingHorizontal: 15 },
  flag: { fontSize: 26 },
  label: { flex: 1, fontSize: 17, fontWeight: '600', color: colors.ink },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: colors.accent },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.accent },
});
