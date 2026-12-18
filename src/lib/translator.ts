import type { ContentLang } from './types';

/**
 * Sofra modu çevirisi.
 * Hazır bir çeviri servisi (bulut API) bu arayüz üzerinden takılır.
 * Varsayılan uygulama çevrimdışı çalışan küçük bir ifade sözlüğüdür.
 */
export interface Translator {
  translate(text: string, from: ContentLang, to: ContentLang): Promise<string>;
}

export const PHRASES: { tr: string; en: string }[] = [
  { tr: 'Hoş geldiniz, buyurun.', en: 'Welcome, please come in.' },
  { tr: 'Ne alırsınız?', en: 'What would you like?' },
  { tr: 'Bugün kuru fasulye ve pilav var.', en: 'Today we have white bean stew and rice.' },
  { tr: 'Acılı mı olsun?', en: 'Would you like it spicy?' },
  { tr: 'Çay ister misiniz?', en: 'Would you like some tea?' },
  { tr: 'Afiyet olsun.', en: 'Enjoy your meal.' },
  { tr: 'Hesap lütfen.', en: 'The bill, please.' },
  { tr: 'Vejetaryen bir şey var mı?', en: 'Do you have anything vegetarian?' },
  { tr: 'Çok lezzetliydi, teşekkürler.', en: 'It was delicious, thank you.' },
  { tr: 'Kredi kartı geçiyor mu?', en: 'Do you accept credit cards?' },
];

const norm = (s: string) =>
  s
    .toLocaleLowerCase('tr')
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .trim();

export class PhrasebookTranslator implements Translator {
  async translate(text: string, from: ContentLang, to: ContentLang): Promise<string> {
    if (from === to) return text;
    const hit = PHRASES.find((p) => norm(p[from]) === norm(text));
    return hit ? hit[to] : `[${to.toUpperCase()}] ${text}`;
  }
}

export const translator: Translator = new PhrasebookTranslator();
