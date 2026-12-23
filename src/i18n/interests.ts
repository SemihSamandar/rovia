import type { Interest, Lang } from '../lib/types';

type Text = {
  label: Record<Interest, string>;
};

/** Her ilgi alanının adı. */
export const INTEREST_TEXT: Record<Lang, Text> = {
  tr: {
    label: {
      history: 'Tarih',
      architecture: 'Mimari',
      museum: 'Müze',
      art: 'Sanat',
      food: 'Yemek',
      coffee: 'Kahve & çay',
      market: 'Çarşı',
      nature: 'Doğa',
      view: 'Manzara',
      sea: 'Boğaz & deniz',
      fun: 'Eğlence',
      night: 'Gece hayatı',
    },
  },
  en: {
    label: {
      history: 'History',
      architecture: 'Architecture',
      museum: 'Museums',
      art: 'Art',
      food: 'Food',
      coffee: 'Coffee & tea',
      market: 'Markets',
      nature: 'Nature',
      view: 'Views',
      sea: 'Bosphorus & sea',
      fun: 'Fun',
      night: 'Nightlife',
    },
  },
  de: {
    label: {
      history: 'Geschichte',
      architecture: 'Architektur',
      museum: 'Museen',
      art: 'Kunst',
      food: 'Essen',
      coffee: 'Kaffee & Tee',
      market: 'Märkte',
      nature: 'Natur',
      view: 'Aussicht',
      sea: 'Bosporus & Meer',
      fun: 'Freizeit',
      night: 'Nachtleben',
    },
  },
  fr: {
    label: {
      history: 'Histoire',
      architecture: 'Architecture',
      museum: 'Musées',
      art: 'Art',
      food: 'Cuisine',
      coffee: 'Café & thé',
      market: 'Marchés',
      nature: 'Nature',
      view: 'Panoramas',
      sea: 'Bosphore & mer',
      fun: 'Loisirs',
      night: 'Vie nocturne',
    },
  },
  es: {
    label: {
      history: 'Historia',
      architecture: 'Arquitectura',
      museum: 'Museos',
      art: 'Arte',
      food: 'Comida',
      coffee: 'Café y té',
      market: 'Mercados',
      nature: 'Naturaleza',
      view: 'Miradores',
      sea: 'Bósforo y mar',
      fun: 'Ocio',
      night: 'Vida nocturna',
    },
  },
  it: {
    label: {
      history: 'Storia',
      architecture: 'Architettura',
      museum: 'Musei',
      art: 'Arte',
      food: 'Cibo',
      coffee: 'Caffè e tè',
      market: 'Mercati',
      nature: 'Natura',
      view: 'Panorami',
      sea: 'Bosforo e mare',
      fun: 'Svago',
      night: 'Vita notturna',
    },
  },
  ru: {
    label: {
      history: 'История',
      architecture: 'Архитектура',
      museum: 'Музеи',
      art: 'Искусство',
      food: 'Еда',
      coffee: 'Кофе и чай',
      market: 'Рынки',
      nature: 'Природа',
      view: 'Виды',
      sea: 'Босфор и море',
      fun: 'Развлечения',
      night: 'Ночная жизнь',
    },
  },
  ar: {
    label: {
      history: 'التاريخ',
      architecture: 'العمارة',
      museum: 'المتاحف',
      art: 'الفن',
      food: 'الطعام',
      coffee: 'قهوة وشاي',
      market: 'الأسواق',
      nature: 'الطبيعة',
      view: 'الإطلالات',
      sea: 'البوسفور والبحر',
      fun: 'الترفيه',
      night: 'الحياة الليلية',
    },
  },
};

/**
 * Seçim ekranındaki kutular: on iki ilgi alanı altı kutuda. Her kutunun ilk üyesi simgesini
 * verir; seçilince bütün üyeleri seçilir. Alanların kendisi (mekân verisi, pusula simgeleri,
 * sunucu) değişmez.
 */
export const INTEREST_GROUPS: readonly (readonly Interest[])[] = [
  ['history', 'architecture'],
  ['museum', 'art'],
  ['food', 'coffee'],
  ['market'],
  ['sea', 'nature', 'view'],
  ['night', 'fun'],
];

/** Birleşen kutuların adı (ilk üyeye göre); tek üyeli kutu alanın kendi adını taşır. */
const GROUP_LABEL: Record<Lang, Partial<Record<Interest, string>>> = {
  tr: { history: 'Tarih & mimari', museum: 'Müze & sanat', food: 'Yemek & kahve', sea: 'Boğaz & manzara', night: 'Eğlence & gece' },
  en: { history: 'History & architecture', museum: 'Museums & art', food: 'Food & coffee', sea: 'Bosphorus & views', night: 'Fun & nightlife' },
  de: { history: 'Geschichte & Architektur', museum: 'Museen & Kunst', food: 'Essen & Kaffee', sea: 'Bosporus & Aussicht', night: 'Spaß & Nachtleben' },
  fr: { history: 'Histoire & architecture', museum: 'Musées & art', food: 'Cuisine & café', sea: 'Bosphore & panoramas', night: 'Loisirs & vie nocturne' },
  es: { history: 'Historia y arquitectura', museum: 'Museos y arte', food: 'Comida y café', sea: 'Bósforo y vistas', night: 'Ocio y vida nocturna' },
  it: { history: 'Storia e architettura', museum: 'Musei e arte', food: 'Cibo e caffè', sea: 'Bosforo e panorami', night: 'Svago e vita notturna' },
  ru: { history: 'История и архитектура', museum: 'Музеи и искусство', food: 'Еда и кофе', sea: 'Босфор и виды', night: 'Развлечения и ночная жизнь' },
  ar: { history: 'التاريخ والعمارة', museum: 'المتاحف والفن', food: 'الطعام والقهوة', sea: 'البوسفور والمناظر', night: 'الترفيه والحياة الليلية' },
};

export function groupLabel(lang: Lang, group: readonly Interest[]): string {
  return GROUP_LABEL[lang][group[0]] ?? INTEREST_TEXT[lang].label[group[0]];
}
