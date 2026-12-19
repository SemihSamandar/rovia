import type { ImageSourcePropType } from 'react-native';
import type { Interest } from '../lib/types';

/**
 * İlgi alanı kartlarının görselleri: şeffaf zeminli minyatür çizimler.
 * Kaynakları vektör SVG (her biri ~2 MB); telefonda hızlı çizilsin diye 600 px PNG'ye çevrildi.
 */
export const CATEGORY_ART: Record<Interest, ImageSourcePropType> = {
  history: require('../../assets/categories/history.png'),
  architecture: require('../../assets/categories/architecture.png'),
  museum: require('../../assets/categories/museum.png'),
  food: require('../../assets/categories/food.png'),
  market: require('../../assets/categories/market.png'),
  nature: require('../../assets/categories/nature.png'),
};
