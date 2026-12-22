/** Bir seyahatte planlanabilecek en fazla gün (takvim ve rota planlayıcı). */
export const MAX_TRIP_DAYS = 5;

/** Arayüz dilleri. */
export type Lang = 'tr' | 'en' | 'de' | 'fr' | 'es' | 'it' | 'ru' | 'ar';
/** İçeriğin (mekân adı, hikâye, sofra ifadesi) yazılı olduğu diller. */
export type ContentLang = 'tr' | 'en';

export type Interest = 'history' | 'architecture' | 'food' | 'museum' | 'market' | 'nature';

export interface Profile {
  lang: Lang;
  arrival: string; // YYYY-MM-DD
  days: number;
  /** Kalınan yere en yakın semt (data/areas.ts kimliği). */
  stayArea: string;
  /** Haritadan işaretlenen tam konum; her günün başlangıcı. Yoksa semt merkezi kullanılır. */
  stay?: LatLng;
  interests: Interest[];
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Poi extends LatLng {
  id: string;
  name: Record<ContentLang, string>;
  category: Interest;
  /** Opening hours, 24h, local time. */
  opens: number;
  closes: number;
  /** Suggested visit length in minutes. */
  visitMin: number;
  /** Radius (m) at which the story starts in the earphone. */
  storyRadius: number;
  story: Record<ContentLang, string>;
  /** Sofra rotası: small local business (esnaf lokantası, çay ocağı, ...). */
  sofra?: boolean;
  /** Requires a booking / ticket — never paid without user approval. */
  bookable?: boolean;
}

export interface RouteStop {
  poi: Poi;
  arriveAt: number; // minutes from midnight
  walkMin: number; // from previous stop
  /** Rota hazırlanırken indirilen seslendirilmiş anlatım (narration klasöründeki dosya adı). */
  audio?: string;
}

export interface DayPlan {
  day: number;
  stops: RouteStop[];
  approved: boolean;
  /** Yapay zekânın verdiği gün başlığı ve özeti (yerel planlayıcıda yok). */
  title?: string;
  summary?: string;
}
