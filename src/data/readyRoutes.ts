import type { ContentLang } from '../lib/types';

/**
 * Hazır semt rotaları: İstanbul'a ilk kez gelen birine önerilen yürüyüşler, önerilme sırasıyla.
 * Her biri bir günlüktür, durakları yürüyüş sırasındadır ve hepsi Pusula kartındaki haritanın
 * içindedir. Durak eklenir ya da sıra değişirse sokak çizgileri yeniden üretilmeli:
 * `python3 tools/semt-rotalari.py osm.json` (src/data/readyLegs.json).
 */
export interface ReadyRoute {
  id: string;
  name: Record<ContentLang, string>;
  about: Record<ContentLang, string>;
  /** POIS kimlikleri, yürüyüş sırasıyla. */
  stops: string[];
  /** Ana durağın kapalı olduğu haftanın günü (0 pazar … 6 cumartesi); o güne konmaz. */
  closedOn?: number;
  /** Kalabalığın dışında kalan, daha az bilinen rota. */
  niche?: boolean;
}

export const READY_ROUTES: ReadyRoute[] = [
  {
    id: 'sultanahmet',
    name: { tr: 'Sultanahmet', en: 'Sultanahmet' },
    about: { tr: 'Ayasofya, Yerebatan ve Sultanahmet Camii', en: 'Hagia Sophia, the Basilica Cistern and the Blue Mosque' },
    stops: ['ayasofya', 'yerebatan', 'alman-cesmesi', 'hipodrom', 'sultanahmet-camii', 'arasta'],
  },
  {
    id: 'saray',
    name: { tr: 'Topkapı ve Gülhane', en: 'Topkapı and Gülhane' },
    about: { tr: 'Saray, ahşap evler, müze ve sahil parkı', en: 'The palace, wooden houses, a museum and the shore park' },
    stops: ['sogukcesme', 'topkapi', 'arkeoloji-muzesi', 'gulhane', 'sirkeci'],
    closedOn: 2,
  },
  {
    id: 'carsi',
    name: { tr: 'Kapalıçarşı ve Beyazıt', en: 'Grand Bazaar and Beyazıt' },
    about: { tr: 'Çarşı, sahaflar, çay molası ve eski bir han', en: 'The bazaar, old books, a tea break and a historic han' },
    stops: ['cemberlitas', 'sofra-cay-ocagi', 'kapalicarsi', 'sahaflar', 'beyazit', 'buyuk-valide-han'],
    closedOn: 0,
  },
  {
    id: 'eminonu',
    name: { tr: 'Süleymaniye ve Eminönü', en: 'Süleymaniye and Eminönü' },
    about: { tr: 'Haliç manzarası, baharat kokusu ve balık ekmek', en: 'Golden Horn views, spices and a fish sandwich' },
    stops: ['suleymaniye', 'suleymaniye-terasi', 'rustem-pasa', 'misir-carsisi', 'yeni-cami', 'sofra-balik-ekmek'],
  },
  {
    id: 'galata',
    name: { tr: 'Köprüden Galata’ya', en: 'Over the bridge to Galata' },
    about: { tr: 'Çarşı sokakları, Galata Köprüsü, kule ve Boğaz kıyısı', en: 'Market streets, Galata Bridge, the tower and the Bosphorus' },
    stops: ['tahtakale', 'hasircilar', 'karakoy-balik-pazari', 'galata-kulesi', 'galataport-sahil'],
  },
  {
    id: 'halic',
    name: { tr: 'Haliç: Fener ve Balat', en: 'Golden Horn: Fener and Balat' },
    about: { tr: 'Patrikhane, renkli evler, eski çarşı ve Demir Kilise', en: 'The Patriarchate, coloured houses, an old market and the Iron Church' },
    stops: ['patrikhane', 'fener-lisesi', 'balat-evleri', 'ahrida', 'balat-carsi', 'demir-kilise'],
  },
  {
    id: 'kadirga',
    name: { tr: 'Kadırga ve Küçük Ayasofya', en: 'Kadırga and Little Hagia Sophia' },
    about: { tr: 'Sakin mahalle sokakları ve Marmara kıyısı', en: 'Quiet neighbourhood streets and the Marmara shore' },
    stops: ['mozaik-muzesi', 'sokollu', 'kadirga-parki', 'kucuk-ayasofya', 'ahirkapi-sahil'],
    niche: true,
  },
];

/**
 * Seçilen rotaları günlere dağıtır: seçim sırası korunur, yalnız ana durağı o gün kapalı olan
 * rota başka güne kayar. En çok beş gün olduğu için bütün sıralar denenir.
 */
export function assignDays(ids: string[], arrival: string): ReadyRoute[] {
  const routes = ids.map((id) => READY_ROUTES.find((r) => r.id === id)).filter((r): r is ReadyRoute => !!r);
  const [y, m, d] = arrival.split('-').map(Number);
  const first = new Date(y, m - 1, d).getDay();
  let best = routes;
  let bestClosed = Infinity;
  const walk = (done: ReadyRoute[], left: ReadyRoute[], closed: number) => {
    if (closed >= bestClosed) return;
    if (!left.length) {
      best = done;
      bestClosed = closed;
      return;
    }
    left.forEach((r, i) =>
      walk([...done, r], [...left.slice(0, i), ...left.slice(i + 1)], closed + (r.closedOn === (first + done.length) % 7 ? 1 : 0)),
    );
  };
  walk([], routes, 0);
  return best;
}
