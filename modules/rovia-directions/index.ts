import { requireOptionalNativeModule } from 'expo-modules-core';

export interface Coordinate {
  latitude: number;
  longitude: number;
}

/** Bir manevra: noktasında yapılacak iş, Apple'ın cihaz dilindeki talimatıyla. */
export interface RouteStep extends Coordinate {
  instruction: string;
}

export interface WalkingRoute {
  line: Coordinate[];
  steps: RouteStep[];
}

export interface Pixel {
  x: number;
  y: number;
}

export interface NavSnapshotOptions {
  latitude: number;
  longitude: number;
  heading: number;
  pitch?: number;
  distance?: number;
  ahead?: number;
  sizePt?: number;
  scale?: number;
  quality?: number;
  route: Coordinate[];
  stops: Coordinate[];
}

export interface NavSnapshot {
  /** JPEG, base64. */
  jpeg: string;
  /** Kullanıcının görüntüdeki piksel konumu. */
  user: Pixel;
  /** Durakların piksel konumu; görünmeyenler kendi yönünde uzak bir nokta. */
  stops: Pixel[];
}

/** Yazarken gelen yer önerisi; konumu `resolvePlace` ile alınır. */
export interface PlaceSuggestion {
  id: string;
  name: string;
  /** Sokak, semt gibi kısa açıklama; boş olabilir. */
  detail: string;
}

/** Konumu belli bir yer. */
export interface Place extends Coordinate {
  name: string;
  detail: string;
}

interface RoviaDirectionsNative {
  suggestPlaces?(query: string, center: Coordinate, radius: number): Promise<PlaceSuggestion[]>;
  resolvePlace?(id: string): Promise<Place | null>;
  searchPlaces?(query: string, center: Coordinate, radius: number): Promise<Place[]>;
  walkingRoute(points: Coordinate[]): Promise<WalkingRoute>;
  navSnapshot(options: NavSnapshotOptions): Promise<NavSnapshot>;
}

// Yalnızca iOS'ta var; Android'de ve modül eklenmemiş eski build'lerde null.
const native = requireOptionalNativeModule<RoviaDirectionsNative>('RoviaDirections');

/**
 * Noktalar arasında sokakları izleyen yürüme rotası ve manevraları (Apple MapKit, internet gerekir).
 * Servis yoksa ya da rota bulunamazsa null döner; çağıran düz çizgiye düşmeli.
 */
export async function walkingRoute(points: Coordinate[]): Promise<WalkingRoute | null> {
  if (!native || points.length < 2) return null;
  try {
    const route = await native.walkingRoute(points);
    return route.line.length >= 2 ? route : null;
  } catch {
    return null;
  }
}

/** Pusula ekranı için eğik (3D) navigasyon karesi; modül yoksa null. */
export async function navSnapshot(options: NavSnapshotOptions): Promise<NavSnapshot | null> {
  if (!native) return null;
  return native.navSnapshot(options);
}

/**
 * Yazarken yer önerileri (Apple Haritalar otomatik tamamlama, internet gerekir); merkez
 * çevresindekiler öne çıkar. Modül ya da işlev yoksa null döner; hata olursa boş liste.
 */
export async function suggestPlaces(query: string, center: Coordinate, radius = 15000): Promise<PlaceSuggestion[] | null> {
  if (!native?.suggestPlaces) return null;
  try {
    return await native.suggestPlaces(query, center, radius);
  } catch {
    return [];
  }
}

/** Bir öneriyi konuma çevirir; bulunamazsa null. */
export async function resolvePlace(id: string): Promise<Place | null> {
  if (!native?.resolvePlace) return null;
  try {
    return await native.resolvePlace(id);
  } catch {
    return null;
  }
}


/**
 * Bir yeri adıyla, merkez çevresinde arar (Apple Haritalar); koordinatlı en fazla beş sonuç.
 * Modül ya da işlev yoksa (Android, eski build) null; hata olursa boş liste.
 */
export async function searchPlaces(query: string, center: Coordinate, radius = 20000): Promise<Place[] | null> {
  if (!native?.searchPlaces) return null;
  try {
    return await native.searchPlaces(query, center, radius);
  } catch {
    return [];
  }
}
