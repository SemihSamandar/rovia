import type { ImageSourcePropType } from 'react-native';
import type { Poi } from '../lib/types';
import { CATEGORY_ART } from './categoryArt';

/**
 * Mekânların şeffaf zeminli minyatür görselleri (480 px WebP), mekân kimliğine göre.
 * Kendi görseli olmayan mekânda kategorisinin görseli kullanılır.
 */
const PLACE_ART: Partial<Record<string, ImageSourcePropType>> = {
  ayasofya: require('../../assets/places/ayasofya.webp'),
  'sultanahmet-camii': require('../../assets/places/sultanahmet-camii.webp'),
  topkapi: require('../../assets/places/topkapi.webp'),
  yerebatan: require('../../assets/places/yerebatan.webp'),
  hipodrom: require('../../assets/places/hipodrom.webp'),
  cemberlitas: require('../../assets/places/cemberlitas.webp'),
  kapalicarsi: require('../../assets/places/kapalicarsi.webp'),
};

export function placeArt(poi: Poi): ImageSourcePropType {
  return PLACE_ART[poi.id] ?? CATEGORY_ART[poi.category];
}
