import type { ImageSourcePropType } from 'react-native';

/**
 * Onboarding şeritlerindeki İstanbul fotoğrafları. Hepsi Wikimedia Commons'tan,
 * serbest lisanslı (Wikipedia "pageimages", pilicense=free). İlk açılışta ağ
 * beklenmesin diye uygulamaya gömülüdür (`assets/onboarding`, 600 px).
 */
export interface Photo {
  key: string;
  source: ImageSourcePropType;
  label: string;
}

export const PHOTOS_TOP: Photo[] = [
  { key: 'hagia', label: 'Ayasofya', source: require('../../assets/onboarding/hagia.jpg') },
  { key: 'galata', label: 'Galata', source: require('../../assets/onboarding/galata.jpg') },
  { key: 'suleymaniye', label: 'Süleymaniye', source: require('../../assets/onboarding/suleymaniye.jpg') },
  { key: 'maiden', label: 'Kız Kulesi', source: require('../../assets/onboarding/maiden.jpg') },
  { key: 'topkapi', label: 'Topkapı', source: require('../../assets/onboarding/topkapi.jpg') },
  { key: 'ortakoy', label: 'Ortaköy', source: require('../../assets/onboarding/ortakoy.jpg') },
];

export const PHOTOS_BOTTOM: Photo[] = [
  { key: 'bazaar', label: 'Kapalıçarşı', source: require('../../assets/onboarding/bazaar.jpg') },
  { key: 'simit', label: 'Simit', source: require('../../assets/onboarding/simit.jpg') },
  { key: 'balat', label: 'Balat', source: require('../../assets/onboarding/balat.jpg') },
  { key: 'coffee', label: 'Türk kahvesi', source: require('../../assets/onboarding/coffee.jpg') },
  { key: 'cistern', label: 'Yerebatan', source: require('../../assets/onboarding/cistern.jpg') },
  { key: 'spice', label: 'Mısır Çarşısı', source: require('../../assets/onboarding/spice.jpg') },
];
