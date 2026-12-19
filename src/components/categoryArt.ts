import { Image, type ImageSourcePropType } from 'react-native';
import type { Interest } from '../lib/types';

/**
 * İlgi alanı kartlarının görselleri: şeffaf zeminli minyatür çizimler.
 * Kaynakları vektör SVG (her biri ~2 MB); telefona hızlı gelsin diye 480 px WebP'ye çevrildi (~35 KB).
 */
export const CATEGORY_ART: Record<Interest, ImageSourcePropType> = {
  history: require('../../assets/categories/history.webp'),
  architecture: require('../../assets/categories/architecture.webp'),
  museum: require('../../assets/categories/museum.webp'),
  food: require('../../assets/categories/food.webp'),
  market: require('../../assets/categories/market.webp'),
  nature: require('../../assets/categories/nature.webp'),
};

/** Görselleri ilgi alanı adımından önce belleğe alır; kartlar boş açılmaz. */
export function prefetchCategoryArt() {
  for (const source of Object.values(CATEGORY_ART)) {
    const uri = Image.resolveAssetSource(source)?.uri;
    if (uri) Image.prefetch(uri).catch(() => {});
  }
}
