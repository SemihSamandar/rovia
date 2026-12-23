import { api } from '../../convex/_generated/api';
import { searchPlaces } from '../../modules/rovia-directions';
import { POIS } from '../data/pois';
import { contentLang } from '../i18n/langs';
import { convexClient } from './convexClient';
import { distance } from './geo';
import type { LatLng, Poi, Profile } from './types';

/** Hazır mekân "bu semtte" sayılır: başlangıca en çok bu kadar uzak (m). */
const NEAR_M = 1500;
/** Her ek gün için rota bu kadar daha uzağa açılabilir (m). */
const NEAR_PER_DAY_M = 400;
/** Yapay zekâya ulaşılamayınca hazır listeye dönülebilecek en büyük uzaklık (m). */
const FALLBACK_M = 5000;
/** Gün başına durak ve hazır listeyi yeterli saymak için aranan en çok mekân. */
const STOPS_PER_DAY = 5;
const ENOUGH = 20;
/** Yapay zekânın verdiği konum ile haritada bulunan arasında kabul edilen en büyük fark (m). */
const MATCH_M = 3000;
/** Haritada aynı anda yapılan arama sayısı (Apple aramaları sınırlar). */
const SEARCH_CONCURRENCY = 3;

/** Rotanın başlangıçtan uzaklaşabileceği mesafe (m): bir günde 1,5 km, beş günde 3,1 km. */
export const reachFor = (days: number) => NEAR_M + NEAR_PER_DAY_M * (Math.max(1, days) - 1);

/** Hazır mekânlardan başlangıca yakın olanlar. */
export const curatedWithin = (start: LatLng, meters: number): Poi[] => POIS.filter((p) => distance(start, p) <= meters);

/** Başlangıcın kendi semtinde bu kadar güne yetecek hazır mekân var mı; yoksa yapay zekâ yer arar. */
export function nearCurated(start: LatLng, days: number): boolean {
  return curatedWithin(start, NEAR_M).length >= Math.min(ENOUGH, STOPS_PER_DAY * Math.max(1, days));
}

/** Yapay zekâ yer bulamazsa hazır liste hiç yoktan iyi mi. */
export const canFallBack = (start: LatLng): boolean => curatedWithin(start, FALLBACK_M).length > 0;

/** Durağa kalıcı, dosya adına uygun bir kimlik: "ai-" + ad özeti + konum özeti. */
function discoveredId(name: string, at: LatLng): string {
  const slug = name
    .toLocaleLowerCase('tr')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `ai-${slug || 'yer'}-${Math.round(at.lat * 1e4)}-${Math.round(at.lng * 1e4)}`;
}

/**
 * Hazır listesi olmayan bir yer için duraklar: yapay zekâ başlangıcın yakınındaki gerçek
 * gezilecek yerleri önerir; her biri Apple Haritalar'da aranır ve konumu oradan alınır.
 * Haritada bulunamayan ya da önerilen yerden çok uzak çıkan yer atılır (yanlış konumda
 * anlatım başlamasın). Harita araması yoksa (Android) yapay zekânın konumu kullanılır.
 */
export async function discoverPlaces(profile: Profile, start: LatLng, label?: string): Promise<Poi[]> {
  const lang = contentLang(profile.lang);
  const client = await convexClient();
  const res = await client.action(api.discover.places, {
    lang,
    days: profile.days,
    interests: profile.interests,
    start: { lat: start.lat, lng: start.lng },
    ...(label ? { label } : {}),
  });

  const verified: (Poi | null)[] = new Array(res.places.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < res.places.length) {
      const i = next++;
      const p = res.places[i];
      const guess = { lat: p.lat, lng: p.lng };
      const hits = await searchPlaces(p.searchName, { latitude: p.lat, longitude: p.lng }, 10000);
      let at: LatLng | null = guess;
      if (hits) {
        // Önerilen konuma en yakın sonuç; çok uzaksa başka bir yerdir.
        const best = hits
          .map((h) => ({ lat: h.latitude, lng: h.longitude }))
          .sort((a, b) => distance(a, guess) - distance(b, guess))[0];
        at = best && distance(best, guess) <= MATCH_M ? best : null;
      }
      if (!at) continue;
      verified[i] = {
        id: discoveredId(p.name, at),
        name: { tr: p.name, en: p.name },
        category: p.category,
        lat: at.lat,
        lng: at.lng,
        opens: p.opens,
        closes: p.closes,
        visitMin: p.visitMin,
        storyRadius: p.radiusM,
        story: { tr: p.summary, en: p.summary },
        ...(p.category === 'food' || p.category === 'coffee' ? { sofra: true } : {}),
        ...(p.ticketed ? { bookable: true } : {}),
      };
    }
  };
  await Promise.all(Array.from({ length: SEARCH_CONCURRENCY }, worker));

  // Aynı yere iki ad verilmişse (ya da iki öneri aynı yere çıktıysa) birini tut.
  const ids = new Set<string>();
  const pois = verified.filter((p): p is Poi => {
    if (!p || ids.has(p.id)) return false;
    ids.add(p.id);
    return true;
  });
  if (!pois.length) throw new Error('Yakında doğrulanabilen gezilecek yer bulunamadı');
  return pois;
}
