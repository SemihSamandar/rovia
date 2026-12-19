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

/** Yer arama sonucu: ad, kısa adres (sokak, semt, şehir) ve konum. */
export interface PlaceResult extends Coordinate {
  name: string;
  address: string;
}

interface RoviaDirectionsNative {
  walkingRoute(points: Coordinate[]): Promise<WalkingRoute>;
  searchPlaces(query: string, near: Coordinate): Promise<PlaceResult[]>;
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
 * Otel, adres ya da mekân adıyla yer arar (Apple MapKit, internet gerekir); `near` çevresi öncelikli.
 * Modül yoksa ya da hata olursa boş liste.
 */
export async function searchPlaces(query: string, near: Coordinate): Promise<PlaceResult[]> {
  if (!native || !query.trim()) return [];
  try {
    return await native.searchPlaces(query, near);
  } catch {
    return [];
  }
}
