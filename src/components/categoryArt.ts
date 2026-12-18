import type { Interest } from '../lib/types';
import { CYPRESS, Scene, TERRACOTTA, WOOD, ground, shade, tree, type IsoArt, type V3 } from './iso';

/**
 * İlgi alanı kartlarının renkli izometrik çizimleri. Her kategori küçük bir diorama:
 * belirli bir yapıyı değil, kategorinin genel bir sahnesini gösterir.
 * Çizim yardımcısı iso.ts'te.
 */
export type CategoryArt = IsoArt;

/** Tarih: yıkık antik tapınak, amfora. */
function history(): CategoryArt {
  const s = new Scene();
  const stone = '#E6D3AE';
  const shaft = '#F3E7CC';
  ground(s, '#E3CD9F');
  s.sphere(10, 12, 7, 7, '#8BA45A');
  s.box(12, 16, 0, 76, 64, 4, '#DCC49A');
  s.box(16, 20, 4, 68, 56, 4, stone);

  const column = (x: number, y: number, top: number, capital = true) => {
    s.box(x - 5, y - 5, 8, 10, 10, 2.5, stone);
    s.cyl(x, y, 10.5, capital ? top - 3 : top, 3.6, shaft);
    if (capital) s.box(x - 5, y - 5, top - 3, 10, 10, 3, stone);
  };
  for (const x of [26, 42, 58, 74]) column(x, 28, 50);
  s.box(20, 22, 50, 60, 12, 5, '#E9D7B4');
  s.poly(
    [
      [20, 34, 55],
      [56, 34, 55],
      [38, 34, 66],
    ],
    '#EEDDBB',
  );
  column(26, 66, 24, false);
  column(42, 66, 50);
  column(58, 66, 50);
  column(74, 66, 32, false);
  s.box(36, 60, 50, 28, 12, 5, '#E9D7B4');

  s.box(80, 82, 0, 10, 8, 6, stone);
  s.box(6, 84, 0, 9, 9, 4, '#D8C29A');
  s.sphere(90, 62, 8, 7, TERRACOTTA);
  s.cyl(90, 62, 13, 19, 2.2, shade(TERRACOTTA, -0.08));
  s.disc(90, 62, 19, 3.2, shade(TERRACOTTA, 0.2));
  return s.done();
}

/** Mimari: kubbeli, kemerli genel bir köşk. */
function architecture(): CategoryArt {
  const s = new Scene();
  const wall = '#F1E3C8';
  const glass = '#5C7C8A';
  const lead = '#4F7E8C';
  ground(s, '#DCCFB8');
  s.cone(88, 12, 0, 30, 5.5, CYPRESS);
  s.box(24, 24, 0, 52, 52, 34, wall);
  // Taş bantlar
  for (const z of [10, 24]) {
    s.poly(
      [
        [24, 76, z],
        [76, 76, z],
        [76, 76, z + 2],
        [24, 76, z + 2],
      ],
      TERRACOTTA,
    );
    s.poly(
      [
        [76, 24, z],
        [76, 76, z],
        [76, 76, z + 2],
        [76, 24, z + 2],
      ],
      shade(TERRACOTTA, -0.2),
    );
  }
  s.archY(76, 43, 14, 0, 22, '#6E4433');
  s.archY(76, 29, 8, 13, 16, glass);
  s.archY(76, 63, 8, 13, 16, glass);
  s.archX(76, 30, 8, 13, 16, shade(glass, -0.2));
  s.archX(76, 46, 8, 13, 16, shade(glass, -0.2));
  s.archX(76, 62, 8, 13, 16, shade(glass, -0.2));
  s.box(21, 21, 34, 58, 58, 4, '#E4D0AC');
  s.dome(27, 27, 38, 5, 6, lead);
  s.cyl(50, 50, 38, 46, 19, wall);
  s.dome(50, 50, 46, 19, 24, lead);
  s.cyl(50, 50, 69, 75, 1, '#D9A441');
  s.sphere(50, 50, 76.5, 2, '#D9A441');
  s.dome(73, 27, 38, 5, 6, lead);
  s.dome(27, 73, 38, 5, 6, lead);
  s.dome(73, 73, 38, 5, 6, lead);
  s.cone(12, 88, 0, 30, 5.5, CYPRESS);
  return s.done();
}

/** Müze: sütunlu, alınlıklı klasik bina. */
function museum(): CategoryArt {
  const s = new Scene();
  ground(s, '#E5DACA');
  tree(s, 92, 18, 8);
  s.box(10, 12, 0, 80, 80, 3, '#D6C6AA');
  s.box(13, 15, 3, 74, 74, 3, '#E0D1B6');
  s.box(16, 18, 6, 68, 68, 3, '#E9DDC6');
  s.box(22, 22, 9, 56, 44, 30, '#F3E7D1');
  for (const y of [28, 44]) {
    s.poly(
      [
        [78, y, 16],
        [78, y + 9, 16],
        [78, y + 9, 31],
        [78, y, 31],
      ],
      '#56778A',
    );
  }
  s.poly(
    [
      [43, 66, 9],
      [57, 66, 9],
      [57, 66, 29],
      [43, 66, 29],
    ],
    '#7A4A35',
  );
  for (const x of [26, 38, 50, 62, 74]) {
    s.disc(x, 74, 9, 4.2, '#E2D4BA');
    s.cyl(x, 74, 9, 37, 3.1, '#F8EEDD');
    s.box(x - 4, 70, 37, 8, 8, 2, '#E8DAC0');
  }
  s.box(19, 66, 39, 62, 14, 4, '#ECDFC7');
  s.poly(
    [
      [50, 22, 57],
      [50, 80, 57],
      [81, 80, 43],
      [81, 22, 43],
    ],
    shade(TERRACOTTA, -0.12),
  );
  s.poly(
    [
      [19, 80, 43],
      [81, 80, 43],
      [50, 80, 57],
    ],
    '#F6ECDB',
  );
  s.poly(
    [
      [26, 80, 44.5],
      [74, 80, 44.5],
      [50, 80, 54],
    ],
    '#E7D8BC',
  );
  // Mavi afiş: oynat simgesi, sesli anlatımı çağrıştırır
  s.box(84, 58, 6, 3, 14, 16, '#5A73E0');
  s.poly(
    [
      [87.1, 62, 10],
      [87.1, 62, 18],
      [87.1, 68.5, 14],
    ],
    '#FFFFFF',
  );
  tree(s, 8, 90, 7);
  return s.done();
}

/** Yemek: masa örtüsü, simitli tabak, çay, mercimek çorbası. */
function food(): CategoryArt {
  const s = new Scene();
  ground(s, '#B97B4B');
  s.poly(
    [
      [10, 10, 0],
      [90, 10, 0],
      [90, 90, 0],
      [10, 90, 0],
    ],
    '#F5ECDD',
  );
  for (const o of [16, 80]) {
    s.poly(
      [
        [o, 10, 0],
        [o + 4, 10, 0],
        [o + 4, 90, 0],
        [o, 90, 0],
      ],
      TERRACOTTA,
      0.85,
    );
  }
  // Tabak ve simit
  s.disc(44, 30, 0.3, 19, '#E3DACB');
  s.disc(44, 30, 1.3, 17, '#FFFFFF');
  s.cyl(44, 30, 1.3, 5, 13, '#B26A2B');
  s.disc(44, 30, 5, 13, '#CF8A45');
  s.disc(44, 30, 5, 9, '#B8742F');
  s.disc(44, 30, 5, 5.5, '#FFFFFF');
  for (const [dx, dy] of [
    [-10, 2],
    [-7, -7],
    [1, -10],
    [8, -6],
    [10, 3],
    [5, 9],
    [-3, 10],
    [-9, 7],
  ]) {
    s.disc(44 + dx, 30 + dy, 5.1, 0.9, '#F4DFAE');
  }
  // Çay: tabak, bardak
  s.disc(76, 46, 0.3, 9, '#E9E2D6');
  s.disc(76, 46, 1, 7.5, TERRACOTTA);
  s.cyl(76, 46, 1, 17, 4.6, '#9E3B1E');
  s.disc(76, 46, 17, 4.6, '#C8602F');
  s.disc(76, 46, 17.3, 4.6, '#FFFFFF', 0.25);
  // Çorba kâsesi
  s.cyl(32, 70, 0.3, 10, 12.5, '#2E6F73');
  s.disc(32, 70, 10, 12.5, '#4D9196');
  s.disc(32, 70, 10, 10.8, '#E3823A');
  s.disc(35, 67, 10.2, 3.2, '#F2D04A');
  s.disc(28, 73, 10.2, 1.6, '#7BA64A');
  const steam = (ox: number) => {
    const list: V3[] = [];
    for (let i = 0; i <= 12; i++) {
      const z = 14 + i * 1.8;
      list.push([32 + ox + Math.sin(i * 0.8) * 2.2, 70 - ox - Math.sin(i * 0.8) * 2.2, z]);
    }
    s.line(list, '#FFFFFF', 2.2, 0.9);
  };
  steam(-4);
  steam(0);
  steam(4);
  // Kaşık
  s.box(62, 72, 0.2, 3, 16, 0.8, '#C9CED2');
  s.disc(63.5, 70, 1, 3, '#DDE1E4');
  return s.done();
}

/** Çarşı: tenteli tezgâh, meyve kasaları. */
function market(): CategoryArt {
  const s = new Scene();
  const crate = '#C98F5A';
  const post = '#7A4E33';
  ground(s, '#D8C9AE');
  s.cyl(20, 30, 0, 68, 1.6, post);
  s.cyl(80, 30, 0, 68, 1.6, post);
  s.box(18, 38, 0, 64, 22, 16, WOOD);
  s.poly(
    [
      [18, 60, 8],
      [82, 60, 8],
      [82, 60, 9],
      [18, 60, 9],
    ],
    shade(WOOD, -0.25),
  );
  const fruits = (x0: number, y0: number, z: number, color: string) => {
    for (const fy of [y0 + 3.5, y0 + 9.5])
      for (const fx of [x0 + 3.5, x0 + 8.5, x0 + 13.5]) s.sphere(fx, fy, z, 3, color);
  };
  const crates: [number, string][] = [
    [21, '#F08A24'],
    [41, '#D9432F'],
    [61, '#8DBE45'],
  ];
  for (const [x, c] of crates) {
    s.box(x, 42, 16, 17, 13, 5, crate);
    fruits(x, 42, 23, c);
  }
  s.cyl(20, 64, 0, 61, 1.6, post);
  s.cyl(80, 64, 0, 61, 1.6, post);
  // Çizgili tente ve fistolu saçak
  const N = 8;
  for (let i = 0; i < N; i++) {
    const xa = 16 + (68 / N) * i;
    const xb = xa + 68 / N;
    const c = i % 2 === 0 ? TERRACOTTA : '#F7ECDC';
    s.poly(
      [
        [xa, 24, 72],
        [xb, 24, 72],
        [xb, 68, 61],
        [xa, 68, 61],
      ],
      shade(c, 0.08),
    );
    const flap: V3[] = [
      [xa, 68, 61],
      [xb, 68, 61],
    ];
    const rad = (xb - xa) / 2;
    for (let k = 0; k <= 8; k++) {
      const t = (k / 8) * Math.PI;
      flap.push([xa + rad + rad * Math.cos(t), 68, 57 - rad * 0.9 * Math.sin(t)]);
    }
    s.poly(flap, shade(c, -0.06));
  }
  s.poly(
    [
      [84, 24, 72],
      [84, 68, 61],
      [84, 68, 57],
    ],
    shade(TERRACOTTA, -0.25),
  );
  // Yerdeki kasalar ve çuvallar
  s.box(26, 72, 0, 16, 12, 8, crate);
  fruits(26, 72, 11, '#F2C53D');
  s.box(50, 76, 0, 16, 12, 8, crate);
  fruits(50, 76, 11, '#F08A24');
  s.sphere(80, 84, 6, 6, '#C9A46B');
  s.sphere(86, 80, 5, 5, '#BF9860');
  return s.done();
}

/** Doğa: çimen, patika, gölet, ağaçlar, bank, çiçekler. */
function nature(): CategoryArt {
  const s = new Scene();
  ground(s, '#86B85C');
  s.poly(
    [
      [0, 52, 0],
      [30, 47, 0],
      [60, 54, 0],
      [100, 49, 0],
      [100, 60, 0],
      [60, 65, 0],
      [30, 58, 0],
      [0, 63, 0],
    ],
    '#E9D8B1',
  );
  s.disc(62, 22, 0.05, 12, '#5FA3BA');
  s.disc(60.5, 20.5, 0.1, 8, '#8CCAD9');
  s.cone(14, 14, 0, 38, 6, CYPRESS);
  tree(s, 38, 18, 11);
  tree(s, 88, 34, 9, '#7DB352');
  // Bank
  s.box(24, 70, 0, 2, 4, 5, '#6B4530');
  s.box(40, 70, 0, 2, 4, 5, '#6B4530');
  s.box(22, 69, 5, 22, 6, 2, WOOD);
  s.box(22, 68, 7, 22, 1.5, 7, WOOD);
  tree(s, 18, 88, 10, '#7DB352');
  const flowers: [number, number, string][] = [
    [52, 80, '#E8505B'],
    [57, 86, '#F2C53D'],
    [62, 78, '#E8505B'],
    [84, 70, '#F2C53D'],
    [90, 76, '#FFFFFF'],
    [48, 30, '#FFFFFF'],
    [26, 40, '#F2C53D'],
  ];
  for (const [x, y, c] of flowers) s.sphere(x, y, 1.6, 1.6, c);
  s.cone(72, 86, 0, 30, 6, CYPRESS);
  return s.done();
}

export const CATEGORY_ART: Record<Interest, CategoryArt> = {
  history: history(),
  architecture: architecture(),
  museum: museum(),
  food: food(),
  market: market(),
  nature: nature(),
};
