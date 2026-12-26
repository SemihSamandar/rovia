import * as Speech from 'expo-speech';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Pressable } from '../components/Pressable';
import { Chip, Heading, IconButton, colors } from '../components/ui';
import { PHRASES, translator } from '../lib/translator';
import type { ContentLang } from '../lib/types';
import { useApp } from '../state/AppState';

type Side = 'vendor' | 'guest';
interface Line {
  id: number;
  by: Side;
  said: string;
  /** Çevrilemediyse null. */
  translated: string | null;
}

/** Esnaf Türkçe, misafir İngilizce konuşur (hazır ifadeler şimdilik bu iki dilde). */
const SPEAKS: Record<Side, ContentLang> = { vendor: 'tr', guest: 'en' };
const VOICE: Record<ContentLang, string> = { tr: 'tr-TR', en: 'en-US' };

/**
 * Sofra modu: esnaf ile misafirin karşılıklı konuşması. Kim konuşuyorsa o seçilir; söylediği
 * karşı tarafın diline çevrilir, yazılır ve sesli okunur.
 *
 * TODO: konuşma tanıma (STT) + pusula hoparlörüne ses aktarımı. Şimdilik yazılan ya da
 * seçilen ifade çevrilip telefonun hoparlöründen söylenir.
 */
export default function SofraScreen() {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const [side, setSide] = useState<Side>('vendor');
  const [text, setText] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const listRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(
    () => () => {
      Speech.stop();
    },
    [],
  );

  const say = async (said: string) => {
    const from = SPEAKS[side];
    const to = from === 'tr' ? 'en' : 'tr';
    setText('');
    const translated = await translator.translate(said, from, to);
    setLines((cur) => [...cur, { id: cur.length, by: side, said, translated }]);
    Speech.stop();
    if (translated) Speech.speak(translated, { language: VOICE[to] });
  };

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.topRow}>
        <Heading style={styles.title}>{t.sofra}</Heading>
        <IconButton name="close" label={t.close} onPress={() => router.back()} />
      </View>

      <ScrollView
        ref={listRef}
        style={styles.list}
        contentContainerStyle={styles.lines}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
      >
        {!lines.length && <Text style={styles.empty}>{t.sofraEmpty}</Text>}
        {lines.map((l) => (
          <View key={l.id} style={[styles.bubble, l.by === 'guest' && styles.bubbleGuest]}>
            <Text style={styles.big}>{l.translated ?? l.said}</Text>
            <Text style={styles.small}>{l.translated ? l.said : t.sofraUnknown}</Text>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.sides}>
          {(['vendor', 'guest'] as const).map((s) => (
            <Pressable
              key={s}
              accessibilityRole="tab"
              accessibilityState={{ selected: side === s }}
              onPress={() => setSide(s)}
              style={[styles.side, side === s && styles.sideOn]}
            >
              <Text style={[styles.sideText, side === s && styles.sideTextOn]}>{s === 'vendor' ? t.vendor : t.you}</Text>
            </Pressable>
          ))}
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.phraseRow}
          contentContainerStyle={styles.phrases}
        >
          {PHRASES.filter((p) => p.by === side).map((p) => (
            <Chip key={p.tr} label={p[SPEAKS[side]]} active={false} onPress={() => say(p[SPEAKS[side]])} />
          ))}
        </ScrollView>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder={t.sofraInput}
            placeholderTextColor={colors.muted}
            value={text}
            onChangeText={setText}
            returnKeyType="send"
            onSubmitEditing={() => text.trim() && say(text.trim())}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.translate}
            accessibilityState={{ disabled: !text.trim() }}
            disabled={!text.trim()}
            onPress={() => say(text.trim())}
            style={[styles.send, !text.trim() && { opacity: 0.4 }]}
          >
            <Icon name="send" color={colors.ink} weight={2.2} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 12,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: { fontSize: 28, lineHeight: 36 },
  list: { flex: 1 },
  lines: { flexGrow: 1, padding: 20, gap: 12 },
  empty: { fontSize: 16, lineHeight: 23, color: colors.muted },
  bubble: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    padding: 16,
    gap: 6,
    borderRadius: 20,
    borderBottomLeftRadius: 6,
    backgroundColor: colors.surface,
  },
  bubbleGuest: {
    alignSelf: 'flex-end',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 6,
    backgroundColor: colors.accentSoft,
  },
  // Karşıdaki okuyacak: çeviri büyük, söylenen küçük.
  big: { fontSize: 24, lineHeight: 32, fontWeight: '600', color: colors.ink },
  small: { fontSize: 15, lineHeight: 21, color: colors.muted },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 12 },
  sides: { flexDirection: 'row', padding: 4, borderRadius: 24, backgroundColor: colors.line },
  side: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sideOn: { backgroundColor: colors.surface },
  sideText: { fontSize: 16, fontWeight: '500', color: colors.muted },
  sideTextOn: { fontWeight: '600', color: colors.ink },
  phraseRow: { marginHorizontal: -20, flexGrow: 0 },
  phrases: { gap: 8, paddingHorizontal: 20 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: {
    flex: 1,
    height: 52,
    paddingHorizontal: 18,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    fontSize: 16,
    color: colors.ink,
  },
  send: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
