/**
 * Tek çizgiyle İstanbul silüeti (eskiz): Galata Kulesi, selatin camisi,
 * Kız Kulesi, vapur ve deniz. viewBox 0 0 360 220. Her parça sırayla
 * "çizilerek" belirir; `at` çizimin başladığı an (0–1).
 */
export interface SketchStroke {
  d: string;
  at: number;
  /** Renk: mürekkep (varsayılan), sofra kırmızısı ya da soluk. Değerler ui.tsx paletinden. */
  tone?: 'ink' | 'accent' | 'muted';
  width?: number;
}

export const SKETCH_VIEWBOX = '0 0 360 220';

/** Minare: gövde, iki şerefe, külah ve alem. */
function minaret(x: number, top: number, base = 170): string {
  const l = x - 3;
  const r = x + 3;
  const b1 = top + 34;
  const b2 = top + 58;
  return [
    `M${l} ${base} V${top + 16} M${r} ${base} V${top + 16}`,
    `M${l - 2} ${b1} H${r + 2} M${l - 2} ${b2} H${r + 2}`,
    `M${l} ${top + 16} L${x} ${top} L${r} ${top + 16}`,
    `M${x} ${top} V${top - 5}`,
  ].join(' ');
}

/** Deniz çizgisi: tekrarlanan yumuşak dalga. */
function wave(y: number, from: number, to: number, step = 20, amp = 3): string {
  let d = `M${from} ${y} Q${from + step / 2} ${y - amp} ${from + step} ${y}`;
  for (let x = from + step * 2; x <= to; x += step) d += ` T${x} ${y}`;
  return d;
}

export const SKETCH: SketchStroke[] = [
  // Kıyı çizgisi
  { d: 'M8 170 H352', at: 0, width: 1.2, tone: 'muted' },
  // Galata Kulesi
  {
    d: 'M38 170 V98 M62 170 V98 M33 98 H67 M35 104 H65 M38 98 V90 M62 98 V90 M36 90 H64 M34 90 L50 58 L66 90 M50 58 V50 M50 122 V132 M50 146 V156',
    at: 0.05,
  },
  // Cami: gövde, kemerli kapılar
  {
    d: 'M120 170 V140 H240 V170 M134 170 V158 A6 6 0 0 1 146 158 V170 M174 170 V154 A6 6 0 0 1 186 154 V170 M214 170 V158 A6 6 0 0 1 226 158 V170',
    at: 0.18,
  },
  // Yarım kubbeler, kasnak ve ana kubbe
  {
    d: 'M122 140 A26 18 0 0 1 146 128 M238 140 A26 18 0 0 0 214 128 M142 128 H218 M146 128 V118 M214 128 V118 M146 118 A34 34 0 0 1 214 118 M180 84 V76 M178 74 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0',
    at: 0.3,
  },
  // Minareler
  { d: [minaret(104, 70), minaret(118, 84), minaret(242, 84), minaret(256, 70)].join(' '), at: 0.44 },
  // Kız Kulesi ve adacığı
  {
    d: 'M288 182 Q310 175 332 182 M298 178 V158 H322 V178 M304 158 V140 M316 158 V140 M302 140 L310 126 L318 140 M310 126 V120',
    at: 0.56,
  },
  // Deniz
  { d: wave(186, 10, 270) + ' ' + wave(198, 40, 330, 24, 2.5), at: 0.66, width: 1.3, tone: 'accent' },
  // Vapur ve bacası
  { d: 'M104 206 L112 214 H168 L176 206 Z M118 206 V198 H158 V206 M124 202 H128 M134 202 H138 M144 202 H148', at: 0.74 },
  // Vapur bacası (kırmızı)
  { d: 'M146 198 V190 H154 V198', at: 0.8, tone: 'accent' },
  // Güneş
  { d: 'M318 52 m-14 0 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0', at: 0.84, tone: 'accent' },
];

/** Martılar ayrı çizilir: çizimden sonra hafifçe süzülürler. */
export const GULLS = 'M232 44 q6 -6 12 0 q6 -6 12 0 M270 30 q4 -4 8 0 q4 -4 8 0 M206 60 q3 -3 6 0 q3 -3 6 0';
