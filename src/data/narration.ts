import type { ContentLang, LatLng, Poi } from '../lib/types';
import { bearing } from '../lib/geo';

/**
 * Durağa varınca okunan samimi, mevsimlik anlatımlar (Türkçe).
 * Sıra: mevsim girişi → anlatım → mevsim ipucu. `{Yon}` / `{yon}` yerine, yürüme
 * yönüne göre yapının nerede kaldığı yazılır ("Sağınızda", "sol önünüzde" ...):
 * yapay zekâ rotası durağa her yönden gelebilir, sabit "sağınızda" yanlış olur.
 * Burada metni olmayan duraklarda ve diğer dillerde POI'nin kısa `story` metni okunur.
 * Ses kaydı gelince `audio` alanına bağlanacak (TTS yerine o çalar).
 */
export type Season = 'kis' | 'ilkbahar' | 'yaz' | 'sonbahar';

interface Narration {
  giris: Record<Season, string>;
  anlatim: string;
  ipucu: Record<Season, string>;
  audio?: string;
}

export function seasonOf(date: Date): Season {
  const m = date.getMonth() + 1;
  if (m === 12 || m <= 2) return 'kis';
  if (m <= 5) return 'ilkbahar';
  if (m <= 8) return 'yaz';
  return 'sonbahar';
}

/** Yapının, yürüme yönüne göre konumu: "sağınızda", "sol önünüzde" ... */
export function sideOf(walkHeading: number, from: LatLng, poi: LatLng): string {
  const rel = ((bearing(from, poi) - walkHeading + 540) % 360) - 180; // -180..180, + sağ
  const a = Math.abs(rel);
  if (a < 25) return 'tam önünüzde';
  if (a > 135) return 'arkanızda';
  const right = rel > 0;
  if (a < 70) return right ? 'sağ önünüzde' : 'sol önünüzde';
  return right ? 'sağınızda' : 'solunuzda';
}

const NARRATION: Record<string, Narration> = {
  ayasofya: {
    giris: {
      kis: 'Hoş geldiniz! Kışın İstanbul bir başka güzeldir; montunuzu iliklediyseniz yola çıkıyoruz.',
      ilkbahar: 'Hoş geldiniz! Meydandaki laleler sizi selamlıyor; bahar yürüyüşü için harika bir gün.',
      yaz: 'Hoş geldiniz! Güneş tepede, şapkanızı unutmayın; gölgeli köşelerden ilerleyeceğiz.',
      sonbahar: 'Hoş geldiniz! Sonbaharın yumuşak ışığı kubbelere vuruyor; tam yürüyüş havası.',
    },
    anlatim:
      "Şu anda Sultanahmet Meydanı'ndasınız. {Yon} yükselen o dev kubbe, bin beş yüz yıla yakın süredir bu şehrin silüetini taşıyan Ayasofya. İmparator Justinianus, beş yüz otuz yedi yılında iki matematikçi mimara, Trallesli Anthemios ile Miletli İsidoros'a, adeta gökyüzünü taşıyan bir kubbe yaptırdı. Kubbenin eteğindeki kırk pencere öyle dizilmiş ki, içerideyken kubbe havada süzülüyormuş gibi görünür. Bin dört yüz elli üçten sonra minareler eklendi; bugün hem Bizans mozaiklerini hem Osmanlı hat levhalarını aynı mekânda görebilirsiniz.",
    ipucu: {
      kis: 'Kuru bir kış gününde kubbenin gri kurşun örtüsü gökyüzüyle birleşir; fotoğraf için meydanın çeşme tarafına birkaç adım atın.',
      ilkbahar: 'Nisanda meydandaki lale tarhları açar; fotoğrafı lalelerle birlikte çekmeyi unutmayın.',
      yaz: 'Yazın meydandaki çeşmenin serinliği iyi gelir; suyunuzu tazeleyin.',
      sonbahar: 'Akşamüstü ışığında kubbe kızıla döner; birkaç dakika durup izlemeye değer.',
    },
  },
  gulhane: {
    giris: {
      kis: "Ve Gülhane'desiniz! Çınarlar yapraklarını dökmüş, park kışın o sakin, büyüleyici hâline bürünmüş.",
      ilkbahar: "Ve Gülhane'desiniz! Nisan geldiyse burası binlerce laleyle İstanbul'un en renkli bahçesi.",
      yaz: "Ve Gülhane'desiniz! Yüzyıllık ağaçların gölgesi, yazın şehrin ortasındaki en serin sığınak.",
      sonbahar: "Ve Gülhane'desiniz! Çınar yaprakları ayaklarınızın altında hışırdıyor, sonbaharın en güzel yürüyüşü burada.",
    },
    anlatim:
      "{Yon} uzanan bu taş duvarlar, Topkapı Sarayı'nın dış surları, Sur-ı Sultani. Taşların ve tuğlaların sıra sıra örülüşüne yakından bakın; her onarım dönemi duvara kendi desenini bırakmış. Burası bir zamanlar sarayın gül bahçesiydi, adı da oradan geliyor. Bin sekiz yüz otuz dokuzda Tanzimat Fermanı tam bu bahçede okundu. Parkın derinlerinde, Roma döneminden kalma Gotlar Sütunu hâlâ ayakta; yaklaşık on yedi yüz yıldır aynı yerde duruyor.",
    ipucu: {
      kis: "Biraz ilerleyip parkın ucundaki set üstündeki çay bahçesine çıkarsanız, Boğaz'ın kışın sisli maviliğine karşı sıcak bir çay ya da salep içebilirsiniz; inanın, buz gibi havada en güzel mola bu.",
      ilkbahar: "Lale zamanındaysanız ana yoldan ayrılıp tarhların arasından yürüyün. Parkın ucundaki çay bahçesinde Boğaz manzarasına karşı bir çay molası verin.",
      yaz: "Parkın ucundaki set üstündeki çay bahçesinde Boğaz'dan esen meltemle soğuk bir limonata içmeden geçmeyin.",
      sonbahar: "Parkın ucundaki çay bahçesinde, Boğaz'a karşı ince belli bardakta bir çay; sonbaharın tadı tam olarak budur.",
    },
  },
  sirkeci: {
    giris: {
      kis: "Sirkeci'ye vardınız! Kış akşamlarında garın pencerelerinden süzülen ışık, eski bir romanın sahnesi gibidir.",
      ilkbahar: "Sirkeci'ye vardınız! Bahar güneşi garın renkli camlarında oynuyor.",
      yaz: "Sirkeci'ye vardınız! Yaz kalabalığının ortasında bu bina hâlâ eski zamanların sükûnetini taşıyor.",
      sonbahar: "Sirkeci'ye vardınız! Sonbahar yağmuru sonrası kaldırımlar parlarken gar bambaşka görünür.",
    },
    anlatim:
      "{Yon} kalan şu zarif bina Sirkeci Garı. Bin sekiz yüz doksanda Alman mimar August Jasmund tarafından tamamlandı; kemerli pencerelerine ve büyük yuvarlak gül pencerelerine dikkat edin, Doğu ile Batı mimarisini aynı cephede buluşturur. Burası efsanevi Doğu Ekspresi'nin son durağıydı; Paris'ten yola çıkan yolcular trenden tam burada inerdi. Garın içindeki eski bekleme salonunu ve küçük demiryolu müzesini görmek için birkaç dakikanızı ayırabilirsiniz.",
    ipucu: {
      kis: 'Soğuk elleriniz için iyi haber: sahile doğru köşebaşlarında kestane kebap kokusu sizi bekliyor.',
      ilkbahar: 'Sahile doğru ilerlerken martılar size eşlik edecek.',
      yaz: 'Sahile indiğinizde denizden gelen serin rüzgârı yüzünüzde hissedeceksiniz.',
      sonbahar: 'Köşebaşında közde kestanelerin ilk kokusu başladı bile.',
    },
  },
  'yeni-cami': {
    giris: {
      kis: "Eminönü'ndesiniz! Kışın burası buharı tüten simit tezgâhları ve güvercin kanatlarıyla canlanır.",
      ilkbahar: "Eminönü'ndesiniz! Bahar havası meydanı rengârenk bir pazara çeviriyor.",
      yaz: "Eminönü'ndesiniz! İskelelerin uğultusu, vapur düdükleri ve yaz kalabalığı; İstanbul'un kalbi burada atıyor.",
      sonbahar: "Eminönü'ndesiniz! Sonbaharın serinliğinde meydan, baharat kokularıyla daha da davetkâr.",
    },
    anlatim:
      "{Yon} merdivenleriyle yükselen yapı Yeni Cami. Adı yeni ama hikâyesi uzun: bin beş yüz doksan yedide Safiye Sultan'ın emriyle Mimar Davut Ağa başlattı, inşaat altmış yılı aşkın sürdü ve ancak bin altı yüz altmış beşte Turhan Hatice Sultan tamamladı. Avlusundaki güvercinler artık bu meydanın sahibi gibidir. Hemen yanında, külliyenin bir parçası olarak yapılan Mısır Çarşısı var; kapısından girer girmez tarçın, kimyon ve taze kahve kokusu sizi içeri çekecek.",
    ipucu: {
      kis: 'Çarşının arka sokağında taze çekilmiş Türk kahvesi kuyruğuna katılın ya da bir kâse salep alın; içinizi ısıtır. Kış hamsi mevsimidir: köprünün başındaki teknelerden bir balık ekmek de unutmayın!',
      ilkbahar: "Mısır Çarşısı'nın yanındaki fide ve çiçek pazarına göz atın; baharın en canlı köşesi orası.",
      yaz: 'İskele tarafında soğuk bir şalgam ya da limonatayla serinleyin.',
      sonbahar: 'Çarşıdan biraz lokum ve kuru incir almadan geçmeyin; yolun geri kalanında iyi gider.',
    },
  },
  'galata-kulesi': {
    giris: {
      kis: 'Galata Kulesi! Yokuşu çıktınız, tebrikler; kış soğuğunda bu tırmanış az iş değil.',
      ilkbahar: 'Galata Kulesi! Bahar güneşi kulenin taşlarını ısıtıyor.',
      yaz: 'Galata Kulesi! Yokuşu bu sıcakta çıktınız, kendinizi bir dondurmayla ödüllendirin.',
      sonbahar: 'Galata Kulesi! Sonbahar akşamlarında kulenin ışıkları en romantik hâlini alır.',
    },
    anlatim:
      "{Yon} yükselen bu taş kule, bin üç yüz kırk sekizde Cenevizliler tarafından inşa edildi ve yaklaşık altmış yedi metre yüksekliğiyle yüzyıllarca yangın gözetleme kulesi olarak şehri izledi. Rivayete göre on yedinci yüzyılda Hezarfen Ahmed Çelebi, kendi yaptığı kanatlarla bu kulenin tepesinden atlayıp Boğaz'ın üzerinden süzülerek Üsküdar'a kadar uçtu. Bunu Evliya Çelebi anlatır. Bugün seyir terasından yarımadayı tek bakışta görebilirsiniz.",
    ipucu: {
      kis: 'Kulenin etrafındaki küçük kafelerden birine girip sıcak bir çikolata ya da Türk kahvesi eşliğinde biraz dinlenin.',
      ilkbahar: 'Kulenin çevresindeki dar sokaklar baharda sokak müzisyenleriyle dolar; biraz dolaşmanızı öneririz.',
      yaz: 'Gün batımını kulenin terasından izlemek için biraz bekleyin, değecek.',
      sonbahar: "Galip Dede Caddesi'nden aşağı süzülen müzik dükkânlarına bir göz atın.",
    },
  },
};

/**
 * Durağın okunacak metni. Türkçede zengin anlatım varsa o (mevsime ve yürüme yönüne
 * göre), yoksa POI'nin kısa hikâyesi.
 */
export function storyFor(
  poi: Poi,
  lang: ContentLang,
  opts: { date?: Date; season?: Season; from?: LatLng | null; walkHeading?: number | null } = {},
): string {
  const n = NARRATION[poi.id];
  if (lang !== 'tr' || !n) return poi.story[lang];
  const season = opts.season ?? seasonOf(opts.date ?? new Date());
  const side =
    opts.from && opts.walkHeading != null ? sideOf(opts.walkHeading, opts.from, poi) : 'karşınızda';
  const body = n.anlatim
    .replace('{Yon}', side.charAt(0).toLocaleUpperCase('tr') + side.slice(1))
    .replace('{yon}', side);
  return [n.giris[season], body, n.ipucu[season]].join(' ');
}

/**
 * Durak değişince okunan kısa duyuru: "Şimdi yaklaşık 17 dakikalık bir yürüyüşümüz var.
 * Sıradaki durağımız Yeni Cami." Süre plandaki yürüme süresi (bilinmiyorsa söylenmez).
 */
export function nextStopLine(poi: Poi, lang: ContentLang, opts: { last: boolean; walkMin?: number }): string {
  return nextStopText(poi.name[lang], lang, opts);
}

/** Duyuru metni yalnızca durağın adıyla (sunucu, seslendirirken durağı bilmeyebilir). */
export function nextStopText(name: string, lang: ContentLang, opts: { last: boolean; walkMin?: number }): string {
  const min = opts.walkMin && opts.walkMin > 0 ? Math.round(opts.walkMin) : null;
  if (lang === 'tr') {
    const walk = min ? `Şimdi yaklaşık ${min} dakikalık bir yürüyüşümüz var. ` : '';
    return `${walk}${opts.last ? 'Son durağımız' : 'Sıradaki durağımız'} ${name}.`;
  }
  const walk = min ? `Now we have about a ${min}-minute walk. ` : '';
  return `${walk}${opts.last ? 'Our last stop is' : 'Our next stop is'} ${name}.`;
}

export function hasNarration(poiId: string): boolean {
  return poiId in NARRATION;
}
