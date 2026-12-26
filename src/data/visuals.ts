import type { ImageSourcePropType } from 'react-native';
import { READY_ROUTES } from './readyRoutes';

/**
 * Ekranlardaki görsellerin tek listesi. Yeni görseller geldikçe yalnızca burası değişir
 * (beklenen dosya adları: design/yenileme). Bir durağın kendi fotoğrafı yoksa başka yerin
 * fotoğrafı konmaz; ekran o durağın kategori simgesini gösterir.
 */
const photo = {
  balat: require('../../assets/onboarding/balat.jpg'),
  bazaar: require('../../assets/onboarding/bazaar.jpg'),
  cistern: require('../../assets/onboarding/cistern.jpg'),
  coffee: require('../../assets/onboarding/coffee.jpg'),
  galata: require('../../assets/onboarding/galata.jpg'),
  hagia: require('../../assets/onboarding/hagia.jpg'),
  spice: require('../../assets/onboarding/spice.jpg'),
  suleymaniye: require('../../assets/onboarding/suleymaniye.jpg'),
  topkapi: require('../../assets/onboarding/topkapi.jpg'),
} satisfies Record<string, ImageSourcePropType>;

/** Açılış ekranının fotoğrafı (yerine gelecek: acilis/acilis.jpg). */
export const WELCOME_PHOTO: ImageSourcePropType = photo.galata;

/** Durak fotoğrafları, POI kimliğiyle (yerine gelecek: durak/<id>.jpg). */
const STOP_PHOTOS: Partial<Record<string, ImageSourcePropType>> = {
  ayasofya: photo.hagia,
  yerebatan: photo.cistern,
  topkapi: photo.topkapi,
  kapalicarsi: photo.bazaar,
  suleymaniye: photo.suleymaniye,
  'misir-carsisi': photo.spice,
  'galata-kulesi': photo.galata,
  'balat-evleri': photo.balat,
};

export const stopPhoto = (poiId: string): ImageSourcePropType | null => STOP_PHOTOS[poiId] ?? null;

/** Hazır semt rotasının kapağı: kendi duraklarından fotoğrafı olan ilki (yerine gelecek: semt/<id>.jpg). */
export function routePhoto(routeId: string): ImageSourcePropType | null {
  const stops = READY_ROUTES.find((r) => r.id === routeId)?.stops ?? [];
  const id = stops.find((s) => STOP_PHOTOS[s]);
  return id ? stopPhoto(id) : null;
}
