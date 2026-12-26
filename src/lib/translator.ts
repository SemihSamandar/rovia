import type { ContentLang } from './types';

/**
 * Sofra modu çevirisi.
 * Hazır bir çeviri servisi (bulut API) bu arayüz üzerinden takılır.
 * Varsayılan uygulama çevrimdışı çalışan küçük bir ifade sözlüğüdür.
 */
export interface Translator {
  /** Çeviremediği metinde null döner. */
  translate(text: string, from: ContentLang, to: ContentLang): Promise<string | null>;
}

/** Hazır ifadeler; `by`: esnafın mı misafirin mi söyleyeceği. */
export const PHRASES: { by: 'vendor' | 'guest'; tr: string; en: string }[] = [
  { by: 'vendor', tr: 'Hoş geldiniz, buyurun.', en: 'Welcome, please come in.' },
  { by: 'vendor', tr: 'Ne alırsınız?', en: 'What would you like?' },
  { by: 'vendor', tr: 'Bugün kuru fasulye ve pilav var.', en: 'Today we have white bean stew and rice.' },
  { by: 'vendor', tr: 'Acılı mı olsun?', en: 'Would you like it spicy?' },
  { by: 'vendor', tr: 'Çay ister misiniz?', en: 'Would you like some tea?' },
  { by: 'vendor', tr: 'Afiyet olsun.', en: 'Enjoy your meal.' },
  { by: 'guest', tr: 'Hesap lütfen.', en: 'The bill, please.' },
  { by: 'guest', tr: 'Vejetaryen bir şey var mı?', en: 'Do you have anything vegetarian?' },
  { by: 'guest', tr: 'Çok lezzetliydi, teşekkürler.', en: 'It was delicious, thank you.' },
  { by: 'guest', tr: 'Kredi kartı geçiyor mu?', en: 'Do you accept credit cards?' },
];

const norm = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .trim();

export class PhrasebookTranslator implements Translator {
  async translate(text: string, from: ContentLang, to: ContentLang): Promise<string | null> {
    if (from === to) return text;
    const hit = PHRASES.find((p) => norm(p[from]) === norm(text));
    return hit ? hit[to] : null;
  }
}

export const translator: Translator = new PhrasebookTranslator();
