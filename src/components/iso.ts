/**
 * Renkli izometrik diorama çizimleri için ortak yardımcı (kategori ve semt kartları).
 *
 * Dünya koordinatları (x, y yerde, z yukarı) izometrik olarak ekrana izdüşürülür,
 * her parça üç tonla (üst açık, sol temel, sağ koyu) boyanır. Ressam algoritması:
 * arkadakiler (küçük x+y) önce, alttakiler önce çizilir. Çizimler modül yüklenirken
 * bir kez üretilir; sonuç düz SVG yollarıdır.
 */
export interface ArtShape {
  d: string;
  fill?: string;
  stroke?: string;
  width?: number;
  opacity?: number;
}

export interface IsoArt {
  viewBox: string;
  shapes: ArtShape[];
}

export type V3 = [number, number, number];

const COS30 = Math.cos(Math.PI / 6);
/** Yatay bir dairenin izometrik elipsi: yarıçap r için yatay/dikey yarı eksenler. */
const RX = Math.SQRT2 * COS30;
const RY = Math.SQRT2 * 0.5;

const r1 = (n: number) => Math.round(n * 10) / 10;

/** amt > 0 beyaza, amt < 0 siyaha doğru karıştırır. */
export function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const target = amt > 0 ? 255 : 0;
  const a = Math.abs(amt);
  const ch = (v: number) => Math.round(v + (target - v) * a);
  const out = (ch((n >> 16) & 255) << 16) | (ch((n >> 8) & 255) << 8) | ch(n & 255);
  return `#${out.toString(16).padStart(6, '0')}`;
}

export class Scene {
  shapes: ArtShape[] = [];
  private minX = Infinity;
  private minY = Infinity;
  private maxX = -Infinity;
  private maxY = -Infinity;

  private grow(x: number, y: number, rx = 0, ry = 0) {
    this.minX = Math.min(this.minX, x - rx);
    this.maxX = Math.max(this.maxX, x + rx);
    this.minY = Math.min(this.minY, y - ry);
    this.maxY = Math.max(this.maxY, y + ry);
  }

  /** Dünya → ekran. */
  p(x: number, y: number, z: number): [number, number] {
    const sx = (x - y) * COS30;
    const sy = (x + y) * 0.5 - z;
    this.grow(sx, sy);
    return [sx, sy];
  }

  private pts(list: V3[]) {
    return list.map(([x, y, z]) => this.p(x, y, z).map(r1).join(' '));
  }

  poly(list: V3[], fill: string, opacity?: number) {
    this.shapes.push({ d: `M${this.pts(list).join(' L')} Z`, fill, opacity });
  }

  line(list: V3[], stroke: string, width = 1.6, opacity?: number) {
    this.shapes.push({ d: `M${this.pts(list).join(' L')}`, stroke, width, opacity });
  }

  /** Dikdörtgen prizma: görünen yüzler +x (sağ, koyu), +y (sol), üst (açık). */
  box(x: number, y: number, z: number, w: number, d: number, h: number, color: string) {
    this.poly(
      [
        [x + w, y, z],
        [x + w, y + d, z],
        [x + w, y + d, z + h],
        [x + w, y, z + h],
      ],
      shade(color, -0.2),
    );
    this.poly(
      [
        [x, y + d, z],
        [x + w, y + d, z],
        [x + w, y + d, z + h],
        [x, y + d, z + h],
      ],
      color,
    );
    this.poly(
      [
        [x, y, z + h],
        [x + w, y, z + h],
        [x + w, y + d, z + h],
        [x, y + d, z + h],
      ],
      shade(color, 0.16),
    );
  }

  /** Yatay disk (yerde ya da bir yüzeyin üstünde düz elips). */
  disc(cx: number, cy: number, z: number, r: number, fill: string, opacity?: number) {
    const [x, y] = this.p(cx, cy, z);
    const rx = r * RX;
    const ry = r * RY;
    this.grow(x, y, rx, ry);
    const L = `${r1(x - rx)} ${r1(y)}`;
    const R = `${r1(x + rx)} ${r1(y)}`;
    const a = `${r1(rx)} ${r1(ry)} 0 1 0`;
    this.shapes.push({ d: `M${L} A${a} ${R} A${a} ${L} Z`, fill, opacity });
  }

  /** Dik silindir: sol yarı açık, sağ yarı koyu, üstü en açık. */
  cyl(cx: number, cy: number, z0: number, z1: number, r: number, color: string) {
    const [x, top] = this.p(cx, cy, z1);
    const [, bot] = this.p(cx, cy, z0);
    const rx = r1(r * RX);
    const ry = r1(r * RY);
    this.grow(x, bot, rx, ry);
    const X = r1(x);
    const T = r1(top);
    const B = r1(bot);
    this.shapes.push({
      d: `M${r1(X - rx)} ${T} L${r1(X - rx)} ${B} A${rx} ${ry} 0 0 0 ${X} ${r1(B + ry)} L${X} ${r1(T + ry)} A${rx} ${ry} 0 0 1 ${r1(X - rx)} ${T} Z`,
      fill: color,
    });
    this.shapes.push({
      d: `M${X} ${r1(T + ry)} L${X} ${r1(B + ry)} A${rx} ${ry} 0 0 0 ${r1(X + rx)} ${B} L${r1(X + rx)} ${T} A${rx} ${ry} 0 0 1 ${X} ${r1(T + ry)} Z`,
      fill: shade(color, -0.2),
    });
    this.disc(cx, cy, z1, r, shade(color, 0.16));
  }

  /** Kubbe: tabandaki elipsin üstünde yarım elips; sağ yarısı gölgeli. */
  dome(cx: number, cy: number, z: number, r: number, h: number, color: string) {
    const [x, y] = this.p(cx, cy, z);
    const rx = r1(r * RX);
    const ry = r1(r * RY);
    this.grow(x, y - h, rx, 0);
    this.grow(x, y, rx, ry);
    const X = r1(x);
    const Y = r1(y);
    this.shapes.push({
      d: `M${r1(X - rx)} ${Y} A${rx} ${h} 0 0 1 ${r1(X + rx)} ${Y} A${rx} ${ry} 0 0 1 ${r1(X - rx)} ${Y} Z`,
      fill: color,
    });
    this.shapes.push({
      d: `M${X} ${r1(Y - h)} A${rx} ${h} 0 0 1 ${r1(X + rx)} ${Y} A${rx} ${ry} 0 0 1 ${X} ${r1(Y + ry)} Z`,
      fill: shade(color, -0.2),
    });
    // Parlama
    this.shapes.push({
      d: `M${r1(X - rx * 0.62)} ${r1(Y - h * 0.35)} Q${r1(X - rx * 0.5)} ${r1(Y - h * 0.85)} ${r1(X - rx * 0.05)} ${r1(Y - h * 0.95)}`,
      stroke: shade(color, 0.45),
      width: 1.6,
    });
  }

  /** Koni (servi, çatı külahı). */
  cone(cx: number, cy: number, z0: number, z1: number, r: number, color: string) {
    const [ax, ay] = this.p(cx, cy, z1);
    const [x, y] = this.p(cx, cy, z0);
    const rx = r1(r * RX);
    const ry = r1(r * RY);
    this.grow(x, y, rx, ry);
    const A = `${r1(ax)} ${r1(ay)}`;
    const X = r1(x);
    const Y = r1(y);
    this.shapes.push({ d: `M${A} L${r1(X - rx)} ${Y} A${rx} ${ry} 0 0 0 ${X} ${r1(Y + ry)} Z`, fill: color });
    this.shapes.push({
      d: `M${A} L${X} ${r1(Y + ry)} A${rx} ${ry} 0 0 0 ${r1(X + rx)} ${Y} Z`,
      fill: shade(color, -0.2),
    });
  }

  /** Küre (meyve, ağaç tacı): koyu taban, açık üst-sol, küçük parlama. */
  sphere(cx: number, cy: number, cz: number, r: number, color: string) {
    const [x, y] = this.p(cx, cy, cz);
    this.grow(x, y, r, r);
    const circle = (ox: number, oy: number, rr: number, fill: string, opacity?: number) => {
      const X = r1(ox);
      const Y = r1(oy);
      const R = r1(rr);
      this.shapes.push({
        d: `M${r1(X - R)} ${Y} A${R} ${R} 0 1 0 ${r1(X + R)} ${Y} A${R} ${R} 0 1 0 ${r1(X - R)} ${Y} Z`,
        fill,
        opacity,
      });
    };
    circle(x, y, r, shade(color, -0.18));
    circle(x - r * 0.14, y - r * 0.14, r * 0.84, color);
    circle(x - r * 0.38, y - r * 0.4, r * 0.24, shade(color, 0.55), 0.9);
  }

  /** Dikey bir yüzeye (y = Y düzlemi) kemerli açıklık. */
  archY(Y: number, x0: number, w: number, z0: number, h: number, fill: string) {
    const rad = w / 2;
    const zs = z0 + h - rad;
    const list: V3[] = [
      [x0, Y, z0],
      [x0 + w, Y, z0],
    ];
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * Math.PI;
      list.push([x0 + rad + rad * Math.cos(t), Y, zs + rad * Math.sin(t)]);
    }
    this.poly(list, fill);
  }

  /** Dikey bir yüzeye (x = X düzlemi) kemerli açıklık. */
  archX(X: number, y0: number, w: number, z0: number, h: number, fill: string) {
    const rad = w / 2;
    const zs = z0 + h - rad;
    const list: V3[] = [
      [X, y0 + w, z0],
      [X, y0, z0],
    ];
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * Math.PI;
      list.push([X, y0 + rad - rad * Math.cos(t), zs + rad * Math.sin(t)]);
    }
    this.poly(list, fill);
  }

  /** y = Y düzlemindeki dik dörtgen (pencere, kapı, bant). */
  rectY(Y: number, x0: number, w: number, z0: number, h: number, fill: string) {
    this.poly(
      [
        [x0, Y, z0],
        [x0 + w, Y, z0],
        [x0 + w, Y, z0 + h],
        [x0, Y, z0 + h],
      ],
      fill,
    );
  }

  /** x = X düzlemindeki dik dörtgen. */
  rectX(X: number, y0: number, w: number, z0: number, h: number, fill: string) {
    this.poly(
      [
        [X, y0, z0],
        [X, y0 + w, z0],
        [X, y0 + w, z0 + h],
        [X, y0, z0 + h],
      ],
      fill,
    );
  }

  /** Mahyası y ekseninde beşik çatı: görünen +x eğimi ve +y alınlığı. */
  gable(x: number, y: number, z: number, w: number, d: number, rh: number, roof: string, wall: string) {
    this.poly(
      [
        [x + w / 2, y, z + rh],
        [x + w / 2, y + d, z + rh],
        [x + w + 1, y + d, z - 1],
        [x + w + 1, y, z - 1],
      ],
      shade(roof, -0.1),
    );
    this.poly(
      [
        [x, y + d, z],
        [x + w, y + d, z],
        [x + w / 2, y + d, z + rh],
      ],
      wall,
    );
    this.line(
      [
        [x - 1, y + d, z - 1],
        [x + w / 2, y + d, z + rh],
        [x + w + 1, y + d, z - 1],
      ],
      roof,
      1.8,
    );
  }

  done(pad = 4): IsoArt {
    const w = this.maxX - this.minX + pad * 2;
    const h = this.maxY - this.minY + pad * 2;
    return { viewBox: [this.minX - pad, this.minY - pad, w, h].map(r1).join(' '), shapes: this.shapes };
  }
}

export const TERRACOTTA = '#C4552D';
export const WOOD = '#A8693F';
export const LEAF = '#6FA34B';
export const CYPRESS = '#4F7A45';

/** Zemin: dioramanın oturduğu kalın kare levha. */
export const ground = (s: Scene, color: string) => s.box(0, 0, -7, 100, 100, 7, color);

export const tree = (s: Scene, x: number, y: number, r: number, color = LEAF) => {
  s.cyl(x, y, 0, r * 1.1, Math.max(1.8, r * 0.18), '#8A5A3C');
  s.sphere(x, y, r * 1.1 + r * 0.8, r, color);
};
