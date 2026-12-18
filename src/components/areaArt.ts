import { CYPRESS, LEAF, Scene, TERRACOTTA, WOOD, ground, shade, tree, type IsoArt } from './iso';

/**
 * Semt kartlarının renkli izometrik çizimleri. Her biri semtin karakterini
 * (meydan, iskele, tren, sahaflar, yokuş) anlatır; belirli bir yapıyı çizmez.
 * Anahtarlar data/areas.ts'teki semt kimlikleridir.
 */

const STONE = '#DCCFB8';
const LEAD = '#4F7E8C';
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

/** Sokak lambası. */
const lamp = (s: Scene, x: number, y: number) => {
  s.cyl(x, y, 0, 18, 0.8, '#3F3A36');
  s.sphere(x, y, 19.5, 2, '#F6D77A');
};

/** Sultanahmet: çeşmeli, laleli, ağaçlı bir meydan. */
function sultanahmet(): IsoArt {
  const s = new Scene();
  ground(s, '#E4D8C4');
  s.poly(
    [
      [18, 18, 0],
      [82, 18, 0],
      [82, 82, 0],
      [18, 82, 0],
    ],
    '#EDE3D2',
  );
  tree(s, 12, 12, 9);
  tree(s, 88, 14, 8, '#7DB352');
  lamp(s, 22, 50);
  lamp(s, 50, 22);
  // Çeşme köşkü
  s.cyl(50, 50, 0, 4, 17, '#D8C7A8');
  s.disc(50, 50, 4, 14.5, WATER);
  s.disc(49, 49, 4.1, 10, '#8CCAD9');
  s.cyl(50, 50, 4, 20, 8, '#F1E3C8');
  s.archY(50 + 8 * 0.7, 45, 5, 6, 9, '#6E8F9A');
  s.cyl(50, 50, 20, 22, 10, '#E4D0AC');
  s.dome(50, 50, 22, 9, 11, LEAD);
  s.cyl(50, 50, 32.5, 37, 0.7, '#D9A441');
  // Lale tarhları
  const bed = (x: number, y: number) => {
    s.box(x, y, 0, 22, 9, 3, '#7A5038');
    const colors = ['#E8505B', '#F2C53D', '#E8505B', '#F08A24', '#E8505B'];
    colors.forEach((c, i) => {
      s.cyl(x + 3 + i * 4, y + 4.5, 3, 6, 0.3, '#5E8C4A');
      s.sphere(x + 3 + i * 4, y + 4.5, 7, 1.6, c);
    });
  };
  bed(66, 30);
  bed(14, 70);
  lamp(s, 78, 50);
  lamp(s, 50, 78);
  // Bank
  s.box(62, 74, 0, 2, 4, 4, '#6B4530');
  s.box(76, 74, 0, 2, 4, 4, '#6B4530');
  s.box(60, 73, 4, 20, 6, 1.6, WOOD);
  s.box(60, 72, 5.6, 20, 1.4, 6, WOOD);
  tree(s, 90, 88, 8);
  return s.done();
}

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

/** Sirkeci: istasyon binası, peron, raylar, tren. */
function sirkeci(): IsoArt {
  const s = new Scene();
  ground(s, STONE);
  // İstasyon binası
  const wall = '#E9D3B4';
  s.box(12, 8, 0, 66, 28, 24, wall);
  for (const z of [8, 18]) s.rectY(36, 12, 66, z, 1.6, TERRACOTTA);
  s.rectX(78, 8, 28, 8, 1.6, shade(TERRACOTTA, -0.2));
  s.rectX(78, 8, 28, 18, 1.6, shade(TERRACOTTA, -0.2));
  for (const x of [17, 29, 53, 65]) s.archY(36, x, 7, 10, 8, '#5C7C8A');
  s.archY(36, 40, 10, 0, 16, '#6E4433');
  for (const y of [13, 25]) s.archX(78, y, 6, 10, 8, shade('#5C7C8A', -0.2));
  s.box(10, 6, 24, 70, 32, 2, '#DCC5A2');
  s.cyl(45, 22, 26, 30, 4, wall);
  s.dome(45, 22, 30, 4, 5, LEAD);
  // Peron
  s.box(4, 42, 0, 92, 10, 3, '#CDBFA6');
  s.rectY(52, 4, 92, 2.4, 0.6, '#F2C53D');
  // Raylar ve traversler
  for (let x = 2; x < 98; x += 6) s.box(x, 56, 0, 2.4, 16, 0.8, '#8A6A50');
  for (const y of [59, 68]) s.box(0, y, 0.8, 100, 1.2, 1, '#8D949A');
  // Tren vagonları
  const car = (x0: number, len: number) => {
    s.box(x0, 57, 2, len, 14, 14, TERRACOTTA);
    s.rectY(71, x0, len, 9.5, 1.6, '#F7ECDC');
    for (let i = 0; i < Math.floor(len / 8); i++) s.rectY(71, x0 + 2.5 + i * 8, 5, 11.5, 4, '#BFD9E2');
    s.rectX(x0 + len, 59.5, 9, 11.5, 4, '#9CBBC5');
    s.box(x0 + 1, 58, 16, len - 2, 12, 1.6, shade(TERRACOTTA, -0.15));
  };
  car(6, 40);
  car(50, 42);
  s.line(
    [
      [72, 64, 17.6],
      [76, 64, 24],
      [80, 64, 17.6],
    ],
    '#3F3A36',
    1.2,
  );
  return s.done();
}

/** Beyazıt: çınar gölgesinde sahaf tezgâhları, güvercinler. */
function beyazit(): IsoArt {
  const s = new Scene();
  ground(s, '#E0D3BC');
  // Taş kapı duvarı
  s.box(4, 8, 0, 44, 10, 30, '#E8D7B6');
  s.archY(18, 16, 18, 0, 22, '#7A5A45');
  s.rectY(18, 4, 44, 24, 1.6, TERRACOTTA);
  s.box(3, 7, 30, 46, 12, 3, '#D9C4A0');
  // Ulu çınar
  s.cyl(70, 30, 0, 22, 3.4, '#8A5A3C');
  s.sphere(62, 30, 30, 12, '#5E9445');
  s.sphere(78, 24, 32, 11, LEAF);
  s.sphere(70, 34, 38, 13, '#7DB352');
  // Sahaf tezgâhları
  const books = ['#C4552D', '#2E6F73', '#F2C53D', '#5A73E0', '#8A5A3C', '#E8505B', '#4F7A45'];
  const stall = (x: number, y: number) => {
    s.box(x, y, 0, 26, 12, 10, WOOD);
    for (let r = 0; r < 2; r++) {
      for (let i = 0; i < 6; i++) {
        s.box(x + 1.5 + i * 4, y + 1.5 + r * 5, 10, 3.4, 4, 1.4, books[(i + r * 3) % books.length]);
      }
    }
    s.rectY(y + 12, x + 2, 22, 3, 4, '#F7ECDC');
  };
  stall(10, 44);
  stall(52, 60);
  // Güvercinler
  for (const [x, y] of [
    [26, 80],
    [32, 84],
    [40, 78],
    [84, 86],
  ] as const) {
    s.sphere(x, y, 1.8, 1.8, '#9AA3AB');
    s.sphere(x + 1.2, y - 1.2, 3.4, 1, '#7E8890');
  }
  s.cone(92, 90, 0, 26, 5, CYPRESS);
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

export const AREA_ART: Record<string, IsoArt> = {
  sultanahmet: sultanahmet(),
  eminonu: eminonu(),
  sirkeci: sirkeci(),
  beyazit: beyazit(),
  galata: galata(),
};
