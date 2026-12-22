import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import type { Interest } from '../lib/types';

/**
 * İlgi alanı ikonları: çizgi çizim, her ikonda tek bir vurgu dolgusu (sofra sarısı).
 * 100×100'lük çizim alanı; `fill: 'bg'` olan parçalar ikonun zemin rengiyle doldurulur
 * ki altındaki vurguyu örtsün (ör. simidin deliği).
 */
type Fill = 'acc' | 'bg';
type Shape =
  | { p: string; f?: Fill }
  | { r: [number, number, number, number, number?]; f?: Fill }
  | { c: [number, number, number]; f?: Fill }
  | { e: [number, number, number, number]; f?: Fill };

const ICONS: Record<Interest, Shape[]> = {
  history: [
    { r: [24, 80, 52, 9, 2] },
    { r: [30, 73, 40, 7] },
    { p: 'M34 73V34H66V73Z' },
    { p: 'M42 38v31M50 38v31M58 38v31' },
    { r: [27, 27, 46, 7] },
    { p: 'M30 27L34 18L45 22L52 13L61 20L70 16L71 27Z', f: 'acc' },
  ],
  architecture: [
    { r: [16, 62, 68, 25] },
    { p: 'M28 62A22 21 0 0 1 72 62Z', f: 'acc' },
    { p: 'M50 32v9' },
    { p: 'M17 62A7 7 0 0 1 29 62M71 62A7 7 0 0 1 83 62' },
    { p: 'M44 87V76a6 6 0 0 1 12 0V87' },
    { p: 'M6 87V32H11V87M5 32L8.5 14L12 32Z' },
    { p: 'M89 87V32H94V87M88 32L91.5 14L95 32Z' },
  ],
  museum: [
    { p: 'M14 36L50 15L86 36Z', f: 'acc' },
    { r: [16, 36, 68, 6] },
    { p: 'M26 42v34M42 42v34M58 42v34M74 42v34' },
    { r: [12, 76, 76, 6] },
    { r: [8, 82, 84, 6] },
  ],
  art: [
    {
      p: 'M50 16C24 16 11 34 14 52C17 70 32 84 50 84C58 84 60 78 56 72C52 66 56 60 64 60H74C84 60 88 52 86 42C82 26 68 16 50 16Z',
    },
    { c: [34, 40, 7], f: 'acc' },
    { c: [52, 29, 6] },
    { c: [70, 40, 6] },
    { c: [31, 61, 6] },
    { p: 'M64 90L88 56' },
  ],
  food: [
    { e: [50, 70, 40, 14] },
    { e: [50, 56, 31, 19], f: 'acc' },
    { e: [50, 54, 12, 6], f: 'bg' },
    { p: 'M26 50q7-7 15-9M60 42q9 2 15 9M31 66q9 4 17 3M60 68q8-2 12-7' },
  ],
  coffee: [
    { e: [50, 82, 31, 7] },
    { p: 'M36 31H64C64 41 58 46 58 54C58 62 66 67 64 79H36C34 67 42 62 42 54C42 46 36 41 36 31Z', f: 'acc' },
    { r: [33, 26, 34, 5, 2], f: 'bg' },
    { p: 'M45 19q-5-5 0-10M56 19q-5-5 0-10' },
  ],
  market: [
    { r: [18, 40, 64, 47] },
    { p: 'M12 22H88V40H12Z' },
    { p: 'M25 22V40M38 22V40M50 22V40M62 22V40M75 22V40' },
    { r: [25, 52, 24, 22, 2], f: 'acc' },
    { r: [56, 52, 18, 35, 2] },
  ],
  nature: [
    { p: 'M50 52V88' },
    { p: 'M50 85C36 81 28 67 30 56C40 62 48 72 50 85Z' },
    { p: 'M50 78C62 74 70 62 68 52C58 58 52 66 50 78Z' },
    { p: 'M34 20L42 31L50 14L58 31L66 20C70 39 62 53 50 53C38 53 30 39 34 20Z', f: 'acc' },
  ],
  view: [
    { c: [76, 24, 11], f: 'acc' },
    { p: 'M6 88Q30 78 50 86T94 85' },
    { p: 'M40 42H60L62 88H38Z' },
    { r: [35, 36, 30, 6] },
    { p: 'M38 36L50 10L62 36Z' },
    { r: [47, 52, 6, 10, 3] },
    { r: [47, 70, 6, 10, 3] },
  ],
  sea: [
    { p: 'M68 20q5-5 10 0q5-5 10 0' },
    { r: [45, 34, 11, 16] },
    { r: [26, 50, 48, 12] },
    { p: 'M14 62H86L78 76H22Z', f: 'acc' },
    { p: 'M33 56h5M47 56h5M61 56h5' },
    { p: 'M4 86q8-6 16 0t16 0t16 0t16 0t16 0t16 0' },
  ],
  fun: [
    { p: 'M50 44L31 88M50 44L69 88M22 88H78' },
    { c: [50, 44, 29] },
    { p: 'M21 44H79M50 15V73M29.5 23.5L70.5 64.5M70.5 23.5L29.5 64.5' },
    { c: [50, 15, 6], f: 'acc' },
    { c: [79, 44, 6], f: 'bg' },
    { c: [50, 73, 6], f: 'bg' },
    { c: [21, 44, 6], f: 'bg' },
    { c: [50, 44, 5], f: 'acc' },
  ],
  night: [
    { p: 'M64 12A25 25 0 1 0 88 46A19 19 0 1 1 64 12Z', f: 'acc' },
    { p: 'M27 64V36L47 30V58' },
    { e: [21.5, 64, 6.5, 5] },
    { e: [41.5, 58, 6.5, 5] },
    { p: 'M4 92V80H16V72H27V82H39V70L45 63L51 70V84H62V74H74V80H96V92' },
  ],
};

export function InterestIcon({
  id,
  size,
  color,
  accent,
  background,
}: {
  id: Interest;
  size: number;
  /** Çizgi rengi. */
  color: string;
  /** Vurgu dolgusu. */
  accent: string;
  /** İkonun oturduğu zeminin rengi. */
  background: string;
}) {
  const fillOf = (f?: Fill) => (f === 'acc' ? accent : f === 'bg' ? background : 'none');
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {ICONS[id].map((s, i) => {
        const common = {
          fill: fillOf(s.f),
          stroke: color,
          strokeWidth: 4.5,
          strokeLinejoin: 'round' as const,
          strokeLinecap: 'round' as const,
        };
        if ('p' in s) return <Path key={i} d={s.p} {...common} />;
        if ('r' in s) {
          const [x, y, width, height, rx] = s.r;
          return <Rect key={i} x={x} y={y} width={width} height={height} rx={rx ?? 0} {...common} />;
        }
        if ('c' in s) return <Circle key={i} cx={s.c[0]} cy={s.c[1]} r={s.c[2]} {...common} />;
        return <Ellipse key={i} cx={s.e[0]} cy={s.e[1]} rx={s.e[2]} ry={s.e[3]} {...common} />;
      })}
    </Svg>
  );
}
