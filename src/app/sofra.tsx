import * as Speech from 'expo-speech';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { Button, Chip, Muted, Screen, Title, colors } from '../components/ui';
import { PHRASES, translator } from '../lib/translator';
import { contentLang, contentSpeech } from '../i18n/langs';
import { useApp } from '../state/AppState';

/**
 * 04 SOFRAYA OTUR — Sofra modu.
 * Esnaf Türkçe konuşur, telefon dinler; çeviri herkese sesli okunur.
 *
 * TODO: konuşma tanıma (STT) + pusula hoparlörüne ses aktarımı.
 * Şimdilik: duyulanı yaz/seç → çevir → telefonun hoparlöründen söyle.
 */
export default function SofraScreen() {
  const { t, profile } = useApp();
  // Sofra ifadeleri şimdilik Türkçe ve İngilizce; diğer dillerde İngilizceye çevrilir.
  const target = contentLang(profile.lang);
  const [text, setText] = useState('');
  const [out, setOut] = useState('');

  const run = async (input: string) => {
    const result = await translator.translate(input, 'tr', target);
    setOut(result);
    Speech.stop();
    Speech.speak(result, { language: contentSpeech(profile.lang) });
  };

  return (
    <Screen>
      <Title>{t.sofra}</Title>
      <Muted>{t.sofraHint}</Muted>
      <TextInput
        style={styles.input}
        placeholder={t.sofraInput}
        value={text}
        onChangeText={setText}
        multiline
      />
      <Button label={t.translate} onPress={() => run(text)} disabled={!text.trim()} />
      {!!out && <Text style={styles.out}>{out}</Text>}
      <ScrollView contentContainerStyle={styles.phrases}>
        {PHRASES.map((p) => (
          <Chip
            key={p.tr}
            label={p.tr}
            active={text === p.tr}
            onPress={() => {
              setText(p.tr);
              run(p.tr);
            }}
          />
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    minHeight: 70,
  },
  out: {
    fontSize: 22,
    fontWeight: '600',
    color: colors.ink,
    backgroundColor: colors.accentSoft,
    padding: 14,
    borderRadius: 12,
  },
  phrases: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
