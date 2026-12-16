export type Lang = 'tr' | 'en';

export type Interest = 'history' | 'architecture' | 'food' | 'museum' | 'market' | 'nature';

export interface Profile {
  lang: Lang;
  arrival: string; // YYYY-MM-DD
  days: number;
  stayArea: string;
  interests: Interest[];
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Poi extends LatLng {
  id: string;
  name: Record<Lang, string>;
  category: Interest;
  /** Opening hours, 24h, local time. */
  opens: number;
  closes: number;
  /** Suggested visit length in minutes. */
  visitMin: number;
  /** Radius (m) at which the story starts in the earphone. */
  storyRadius: number;
  story: Record<Lang, string>;
  /** Sofra rotası: small local business (esnaf lokantası, çay ocağı, ...). */
  sofra?: boolean;
  /** Requires a booking / ticket — never paid without user approval. */
  bookable?: boolean;
}

export interface RouteStop {
  poi: Poi;
  arriveAt: number; // minutes from midnight
  walkMin: number; // from previous stop
}

export interface DayPlan {
  day: number;
  stops: RouteStop[];
  approved: boolean;
}
