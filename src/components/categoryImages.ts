import { Image, type ImageSourcePropType } from 'react-native';
import type { Interest } from '../lib/types';

/**
 * İlgi alanı kartlarının görselleri (Pusula minyatürleri). Kaynakları ~2 MB'lık
 * SVG'ler; ekranda anında çıksınlar diye 600 px şeffaf WebP olarak uygulamaya
 * gömülü ve ilgi alanı adımından önce önbelleğe alınır.
 */
export const CATEGORY_IMAGES: Record<Interest, ImageSourcePropType> = {
  history: require('../../assets/categories/history.webp'),
  architecture: require('../../assets/categories/architecture.webp'),
  museum: require('../../assets/categories/museum.webp'),
  food: require('../../assets/categories/food.webp'),
  market: require('../../assets/categories/market.webp'),
  nature: require('../../assets/categories/nature.webp'),
};

let preloaded = false;

/** Görselleri çözüp önbelleğe alır; ilgi alanı ekranı açıldığında beklemeden görünürler. */
export function preloadCategoryImages() {
  if (preloaded) return;
  preloaded = true;
  for (const src of Object.values(CATEGORY_IMAGES)) {
    const uri = Image.resolveAssetSource(src)?.uri;
    if (uri) Image.prefetch(uri).catch(() => {});
  }
}
