import Svg, { Path } from 'react-native-svg';
import { Turn } from '../lib/compass';

/** Uygulamanın çizgi simgeleri: 24×24 alan, tek kalınlık. Emoji ve yazı işaretleri yerine bunlar kullanılır. */
const PATHS = {
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM16.2 16.2L20 20',
  locate: 'M20 4L4 10.6l7 2.4 2.4 7L20 4Z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18',
  more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  walk: 'M13 4.2h.01M9 21l2-6 3 2.5V21M11 15l1-6-3.5 1.6L7.5 14M12 9l2.5 3 3 1',
  ticket: 'M4 7h16v3.2a1.9 1.9 0 0 0 0 3.6V17H4v-3.2a1.9 1.9 0 0 0 0-3.6V7ZM14 7.5v2M14 11v2M14 14.5v2',
  bluetooth: 'M7 7.5l10 9L12 21V3l5 4.5-10 9',
  // Rovia cihazı: askı halkası, kemerli gövde, yuvarlak ekran.
  device: 'M9.8 5V3.5a1 1 0 0 1 1-1h2.4a1 1 0 0 1 1 1V5M12 4.6a6 6 0 0 1 6 6V18.5a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V10.6a6 6 0 0 1 6-6ZM12 7.4a3.3 3.3 0 1 0 0 6.6 3.3 3.3 0 0 0 0-6.6Z',
  map: 'M3.5 6.5L9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20V6.5ZM9 4v13.5M15 6.5V20',
  route: 'M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8 18h7.5a3 3 0 0 0 0-6h-7a3 3 0 0 1 0-6H16',
  phone: 'M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3ZM11 18h2',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11',
  pause: 'M9 6v12M15 6v12',
  play: 'M8 5.5l10.5 6.5L8 18.5v-13Z',
  skip: 'M6 6l8 6-8 6V6ZM18 6v12',
  send: 'M12 19V5M6 11l6-6 6 6',
  table: 'M3 9h18M12 9v11M8 20h8M8 6V4M12 6V4M16 6V4',
  exit: 'M10 4H5.5v16H10M14 8l4 4-4 4M18 12H9.5',
  refresh: 'M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4',
  warning: 'M12 4L2.8 19.5h18.4L12 4ZM12 10v4.5M12 17h.01',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 24,
  color,
  weight = 1.8,
}: {
  name: IconName;
  size?: number;
  color: string;
  weight?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={PATHS[name]}
        stroke={color}
        // "Daha fazla" noktaları çizginin yuvarlak uçlarından oluşur.
        strokeWidth={name === 'more' ? 2.6 : weight}
        fill={name === 'play' || name === 'skip' ? color : 'none'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const TURN_PATHS: Partial<Record<Turn, string>> = {
  [Turn.Straight]: 'M12 20V4M6 10l6-6 6 6',
  [Turn.Left]: 'M17 20v-7a4 4 0 0 0-4-4H4M9 4L4 9l5 5',
  [Turn.Right]: 'M7 20v-7a4 4 0 0 1 4-4h9M15 4l5 5-5 5',
  [Turn.SlightLeft]: 'M15 20v-6L6 5M6 11.5V5h6.5',
  [Turn.SlightRight]: 'M9 20v-6l9-9M18 11.5V5h-6.5',
  [Turn.SharpLeft]: 'M16 20V6L6 16M6 9.5V16h6.5',
  [Turn.SharpRight]: 'M8 20V6l10 10M18 9.5V16h-6.5',
  [Turn.UTurn]: 'M17 20V9.5a5 5 0 0 0-10 0V17M3 13l4 4 4-4',
  [Turn.Arrive]: 'M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21ZM12 7.2a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Z',
};

/** Sıradaki dönüşün oku. */
export function TurnIcon({ turn, size, color }: { turn: Turn; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={TURN_PATHS[turn] ?? TURN_PATHS[Turn.Straight]}
        stroke={color}
        strokeWidth={2.4}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
