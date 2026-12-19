import type { ImageSourcePropType } from 'react-native';
import { Scene, TERRACOTTA, shade, tree, type IsoArt } from './iso';

/**
 * Semt kartlarının renkli izometrik çizimleri. Her biri semtin karakterini
 * (iskele, yokuş) anlatır; belirli bir yapıyı çizmez. Sultanahmet, Sirkeci ve Beyazıt
 * mekân görselleriyle gösterilir.
 * Anahtarlar data/areas.ts'teki semt kimlikleridir.
 */

const STONE = '#DCCFB8';
const WATER = '#5FA3BA';

/** Su üstünde kısa beyaz dalga çizgileri. */
const waves = (s: Scene, list: [number, number][], z: number) => {
  for (const [x, y] of list) {
    s.line(
      [
        [x, y, z],
        [x + 3, y - 1.5, z],
        [x + 6, y, z],
        [x + 9, y - 1.5, z],
      ],
      '#FFFFFF',
      1.4,
      0.85,
    );
  }
};

/** Martı: havada küçük bir "v". */
const gull = (s: Scene, x: number, y: number, z: number) =>
  s.line(
    [
      [x - 3, y + 3, z + 1.5],
      [x, y, z],
      [x + 3, y - 3, z + 1.5],
    ],
    '#FFFFFF',
    1.4,
  );

/** Eminönü: iskele, vapur, martılar. */
function eminonu(): IsoArt {
  const s = new Scene();
  // Rıhtım (arka) ve deniz (ön, biraz alçakta)
  s.box(0, 0, -7, 100, 42, 7, STONE);
  s.box(0, 42, -7, 100, 58, 5, WATER);
  s.poly(
    [
      [0, 42, -2],
      [100, 42, -2],
      [100, 100, -2],
      [0, 100, -2],
    ],
    '#6FB0C6',
  );
  waves(
    s,
    [
      [10, 90],
      [70, 92],
      [84, 60],
      [12, 58],
      [40, 96],
    ],
    -1.9,
  );
  // İskele binası
  s.box(14, 8, 0, 40, 22, 16, '#EDE1C9');
  for (const x of [18, 27, 36, 45]) s.archY(30, x, 5, 4, 9, '#5C7C8A');
  s.box(13, 7, 16, 42, 24, 2, '#E0CCA8');
  s.gable(14, 8, 18, 40, 22, 8, TERRACOTTA, '#EDE1C9');
  // Rıhtım babaları
  for (const x of [62, 74, 86]) s.cyl(x, 38, 0, 3, 1.4, '#3F3A36');
  tree(s, 88, 12, 7);
  // Vapur
  const hull = '#FFFFFF';
  s.box(18, 52, -2, 62, 18, 7, hull);
  s.rectY(70, 18, 62, -2, 2.2, '#1E1B18');
  s.rectX(80, 52, 18, -2, 2.2, shade('#1E1B18', -0.2));
  s.box(26, 55, 5, 44, 12, 7, '#F6F2EA');
  for (let i = 0; i < 8; i++) s.rectY(67, 28.5 + i * 5.2, 3.4, 7.5, 3, '#5C7C8A');
  for (let i = 0; i < 2; i++) s.rectX(70, 57.5 + i * 5, 3, 7.5, 3, shade('#5C7C8A', -0.2));
  s.box(30, 57, 12, 26, 8, 4, '#F6F2EA');
  s.cyl(52, 61, 16, 25, 2.4, '#1E1B18');
  s.cyl(52, 61, 22, 23.5, 2.45, '#FFFFFF');
  gull(s, 30, 20, 40);
  gull(s, 72, 40, 34);
  gull(s, 50, 80, 30);
  return s.done();
}

/** Galata · Karaköy: yokuşta renkli evler, nostaljik tramvay, kıyı. */
function galata(): IsoArt {
  const s = new Scene();
  // Kademeli yokuş: arka sıra daha yüksek
  s.box(0, 0, -7, 100, 100, 7, STONE);
  s.box(0, 0, 0, 100, 34, 10, '#D2C3A8');
  // Arka sıra evler (teras üstünde)
  const house = (x: number, y: number, z: number, w: number, d: number, h: number, wall: string) => {
    s.box(x, y, z, w, d, h, wall);
    const rows = Math.floor((h - 4) / 8);
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < Math.floor(w / 7); i++) s.rectY(y + d, x + 2 + i * 7, 3.4, z + 4 + r * 8, 5, '#5C7C8A');
      for (let i = 0; i < Math.floor(d / 7); i++) s.rectX(x + w, y + 2 + i * 7, 3.4, z + 4 + r * 8, 5, '#4A6673');
    }
    s.gable(x, y, z + h, w, d, 6, TERRACOTTA, shade(wall, 0.08));
  };
  house(4, 6, 10, 18, 22, 28, '#E9B872');
  house(24, 6, 10, 16, 22, 34, '#D98C7A');
  house(42, 6, 10, 18, 22, 24, '#9CC3C9');
  house(62, 6, 10, 16, 22, 30, '#F1E3C8');
  house(80, 6, 10, 16, 22, 22, '#C9A0C4');
  // Merdiven
  for (let i = 0; i < 4; i++) s.box(86, 34 + i * 2.5, 7.5 - i * 2.5, 10, 2.5, 2.5, '#E4D6BE');
  // Cadde ve tramvay rayı
  s.poly(
    [
      [0, 46, 0],
      [100, 46, 0],
      [100, 68, 0],
      [0, 68, 0],
    ],
    '#BFB29C',
  );
  for (const y of [54, 60]) s.box(0, y, 0, 100, 0.8, 0.4, '#8D949A');
  // Tramvay
  const red = '#B8322A';
  s.box(26, 51, 1, 46, 12, 16, red);
  s.rectY(63, 26, 46, 7, 2, '#F7ECDC');
  for (let i = 0; i < 6; i++) s.rectY(63, 28.5 + i * 7.2, 5, 10, 5, '#F6E7B8');
  s.rectX(72, 53.5, 7, 10, 5, '#D9C694');
  s.box(27, 52, 17, 44, 10, 2, shade(red, -0.2));
  s.line(
    [
      [46, 57, 19],
      [50, 57, 26],
      [54, 57, 19],
    ],
    '#3F3A36',
    1.2,
  );
  // Kıyı
  s.box(0, 74, -7, 100, 26, 5, WATER);
  s.poly(
    [
      [0, 74, -2],
      [100, 74, -2],
      [100, 100, -2],
      [0, 100, -2],
    ],
    '#6FB0C6',
  );
  waves(
    s,
    [
      [12, 92],
      [46, 88],
      [76, 95],
    ],
    -1.9,
  );
  gull(s, 60, 80, 30);
  return s.done();
}

/** Fotoğraf gerçekliğinde minyatür görseli olan semtler; kalanlar izometrik çizimle. */
export const AREA_ART: Record<string, IsoArt | ImageSourcePropType> = {
  sultanahmet: require('../../assets/places/sultanahmet-camii.webp'),
  eminonu: eminonu(),
  // Sirkeci, Gülhane ve Topkapı Sarayı'nın dibinde.
  sirkeci: require('../../assets/places/topkapi.webp'),
  beyazit: require('../../assets/places/kapalicarsi.webp'),
  galata: galata(),
};
