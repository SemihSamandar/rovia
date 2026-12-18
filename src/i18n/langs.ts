import type { ContentLang, Lang } from '../lib/types';

/** Dil ekranında sunulan diller; adlar kendi dillerinde yazılır. */
export const LANGUAGES: { code: Lang; label: string; flag: string; speech: string }[] = [
  { code: 'tr', label: 'Türkçe', flag: '🇹🇷', speech: 'tr-TR' },
  { code: 'en', label: 'English', flag: '🇬🇧', speech: 'en-US' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪', speech: 'de-DE' },
  { code: 'fr', label: 'Français', flag: '🇫🇷', speech: 'fr-FR' },
  { code: 'es', label: 'Español', flag: '🇪🇸', speech: 'es-ES' },
  { code: 'it', label: 'Italiano', flag: '🇮🇹', speech: 'it-IT' },
  { code: 'ru', label: 'Русский', flag: '🇷🇺', speech: 'ru-RU' },
  { code: 'ar', label: 'العربية', flag: '🇸🇦', speech: 'ar-SA' },
];

export const LANG_CODES: Lang[] = LANGUAGES.map((l) => l.code);

/**
 * Mekân adları, hikâyeler ve sofra ifadeleri şimdilik yalnızca Türkçe ve
 * İngilizce yazılı; diğer arayüz dillerinde İngilizce içerik gösterilir.
 */
export const contentLang = (lang: Lang): ContentLang => (lang === 'tr' ? 'tr' : 'en');

/** `contentLang` ile seçilen metni seslendirirken kullanılacak dil kodu. */
export const contentSpeech = (lang: Lang): string => (lang === 'tr' ? 'tr-TR' : 'en-US');
