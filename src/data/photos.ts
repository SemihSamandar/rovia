/**
 * Onboarding şeritlerindeki İstanbul fotoğrafları. Hepsi Wikimedia Commons'tan,
 * serbest lisanslı (Wikipedia "pageimages", pilicense=free). Uzaktan yüklenir.
 */
const C = 'https://upload.wikimedia.org/wikipedia/commons/thumb';

export interface Photo {
  key: string;
  uri: string;
  label: string;
}

export const PHOTOS_TOP: Photo[] = [
  {
    key: 'hagia',
    label: 'Ayasofya',
    uri: `${C}/4/4a/Hagia_Sophia_%28228968325%29.jpeg/960px-Hagia_Sophia_%28228968325%29.jpeg`,
  },
  {
    key: 'galata',
    label: 'Galata',
    uri: `${C}/f/f7/Istanbul_asv2020-02_img48_Galata_Tower.jpg/960px-Istanbul_asv2020-02_img48_Galata_Tower.jpg`,
  },
  {
    key: 'suleymaniye',
    label: 'Süleymaniye',
    uri: `${C}/3/38/S%C3%BCleymaniyeMosqueIstanbul_%28cropped%29.jpg/960px-S%C3%BCleymaniyeMosqueIstanbul_%28cropped%29.jpg`,
  },
  {
    key: 'maiden',
    label: 'Kız Kulesi',
    uri: `${C}/a/a8/Istanbul_K%C4%B1z_Kulesi_%2854511155871%29_%28cropped%29.jpg/960px-Istanbul_K%C4%B1z_Kulesi_%2854511155871%29_%28cropped%29.jpg`,
  },
  { key: 'topkapi', label: 'Topkapı', uri: `${C}/0/06/Topkap%C4%B1_-_01.jpg/960px-Topkap%C4%B1_-_01.jpg` },
  {
    key: 'ortakoy',
    label: 'Ortaköy',
    uri: `${C}/d/d8/Istanbul_asv2020-02_img60_Ortak%C3%B6y_Mosque.jpg/960px-Istanbul_asv2020-02_img60_Ortak%C3%B6y_Mosque.jpg`,
  },
];

export const PHOTOS_BOTTOM: Photo[] = [
  {
    key: 'bazaar',
    label: 'Kapalıçarşı',
    uri: `${C}/d/de/Istanbul_asv2021-11_img41_Grand_Bazaar.jpg/960px-Istanbul_asv2021-11_img41_Grand_Bazaar.jpg`,
  },
  { key: 'simit', label: 'Simit', uri: `${C}/0/07/Simit-2x.JPG/960px-Simit-2x.JPG` },
  { key: 'balat', label: 'Balat', uri: `${C}/1/15/Balat_houses.jpg/960px-Balat_houses.jpg` },
  {
    key: 'coffee',
    label: 'Türk kahvesi',
    uri: `${C}/b/b5/T%C3%BCrk_Kahvesi_-_Bakir_Cezve.jpg/960px-T%C3%BCrk_Kahvesi_-_Bakir_Cezve.jpg`,
  },
  {
    key: 'cistern',
    label: 'Yerebatan',
    uri: `${C}/a/ae/Cisterna_Bas%C3%ADlica%2C_Estambul%2C_Turqu%C3%ADa%2C_2024-09-28%2C_DD_58-60_HDR.jpg/960px-Cisterna_Bas%C3%ADlica%2C_Estambul%2C_Turqu%C3%ADa%2C_2024-09-28%2C_DD_58-60_HDR.jpg`,
  },
  {
    key: 'spice',
    label: 'Mısır Çarşısı',
    uri: `${C}/6/68/Spice_Bazaar_Istanbul_Feb_2020%2C_img_2.jpg/960px-Spice_Bazaar_Istanbul_Feb_2020%2C_img_2.jpg`,
  },
];
