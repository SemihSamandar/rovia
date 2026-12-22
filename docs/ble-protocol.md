# ROVIA Pusula — BLE Protokolü (v0.8)

Telefon **merkezdir** (BLE central); pusula (ESP32) **çevre birimidir** (peripheral).
Bütün hesap telefonda yapılır. Pusula yalnızca gösterir, titreşir ve düğme olaylarını geri yollar.

## Reklam (advertising)

- Cihaz adı `ROVIA` ile başlar (örn. `ROVIA-01A3`).
- Servis UUID'si reklam paketinde yer alır.

## GATT

| Ad | UUID | Özellik |
|---|---|---|
| Servis | `7a1e0001-5f3c-4b8e-9d2a-0c0f0a0b0001` | — |
| NAV (telefon → pusula) | `7a1e0002-5f3c-4b8e-9d2a-0c0f0a0b0001` | Write / Write Without Response |
| BUTTON (pusula → telefon) | `7a1e0003-5f3c-4b8e-9d2a-0c0f0a0b0001` | Notify |

## NAV mesajları (little-endian)

| Bayt 0 (tip) | Gövde | Anlamı |
|---|---|---|
| `0x01` Nav | `u16 bearing` (0–359°, kuzeyden), `u16 distance` (metre, en çok 65535) | Hedefe mutlak yön ve kalan mesafe. Pusula kendi yön sensörüyle oku döndürür. |
| `0x02` Haptic | `u8 kind`: `1` sola dön, `2` sağa dön, `3` varış | Titreşim deseni |
| `0x03` Idle | — | Rota yok; ekranı karart |
| `0x04` | — | Kullanılmıyor (v0.1'deki vektör harita kaldırıldı). |
| `0x05` ImageBegin | `u8 frame`, `u16 size`, `i16 userX`, `i16 userY`, `u16 heading`, `u8 n`, ardından `n` × (`i16 x`, `i16 y`) | Kullanılmıyor (v0.5'te kaldırıldı). |
| `0x06` ImageData | `u8 frame`, `u16 offset`, ardından JPEG baytları | Kullanılmıyor (v0.5'te kaldırıldı). |
| `0x07` Guide | `u8 turn`, `u16 distance` (metre) | Sıradaki manevra ve ona kalan yol. `turn`: `0` yok, `1` düz, `2` hafif sola, `3` sola, `4` keskin sola, `5` hafif sağa, `6` sağa, `7` keskin sağa, `8` geri dön, `9` varış |
| `0x08` Heading | `u16 heading` (0–359°, kuzeyden) | Kullanıcının baktığı yön. Kart haritayı bu yön yukarı gelecek şekilde döndürür. |
| `0x09` RouteBegin | `u8 origin`, `u16 count`, `i16 stopX`, `i16 stopZ` | Seyir görünümü için yeni rota başlıyor: `count` nokta gelecek. Durak harita düzleminde. |
| `0x0A` RouteData | `u8 origin`, `u16 start`, ardından `n` × (`i16 x`, `i16 z`) | Rota noktaları, `start` sıradan itibaren. En çok 320 nokta. |
| `0x0B` Pose | `u8 origin`, `i16 x`, `i16 z` | Kullanıcının konumu (~1 Hz); kart iki bildirim arasını yürütür. |
| `0x0C` Theme | `u8 theme` | Renk teması: `0` gün batımı, `1` gece, `2` gündüz. |
| `0x0D` View | `u8 view` | Kart harita görünümü (v0.6): `0` yürüyüş (yukarıdan 3B), `1` detay, `2` genel, `3` Seyir (arkadan takip kamerası), `4` Şölen (v0.8: detaylı harita, aşağıya bakın). Eski firmware yok sayar. |
| `0x15` Story | `u8 on` | v0.8: anlatım telefonda başladı (`1`) ya da bitti (`0`). Şölen haritasında kamera bu sürede durağın modelinin etrafında döner. Kart 4 dakika sonra kendiliğinden bitmiş sayar. |

Örnek: yön 135°, mesafe 420 m → `01 87 00 A4 01`

## Harita görüntüsü (`0x05` + `0x06`, v0.4, artık kullanılmıyor)

Telefon, telefondaki navigasyon kamerasıyla aynı **eğik (3D) görünümü** 240×240 JPEG olarak gönderir: baktığın yön yukarıda, kullanıcı alt kısımda, rota çizgisi perspektife uygun olarak görüntünün içinde. Kart görüntüyü gösterir; durak noktalarını ve navigasyon okunu kendisi üstüne çizer.

- `ImageBegin`: `frame` her karede 1 artar (255'ten sonra 0). `size` JPEG'in bayt sayısıdır (en çok 65535). `userX`/`userY` kullanıcının görüntüdeki piksel konumu, `heading` karenin çekildiği yöndür. `n` durak sayısıdır; `x`/`y` durakların **görüntüdeki piksel konumudur** (görünmeyen durak için, kullanıcıdan durağın yönünde uzak bir nokta). Durak 0 sıradaki duraktır. Mesaj tek yazmaya sığmalıdır: `11 + 4n ≤ MTU − 3`.
- `ImageData`: `offset`, parçanın JPEG içindeki konumudur. Parça boyu en çok `MTU − 7` bayttır.
- Kart, `frame` için `size` bayt topladığında görüntüyü çözer. Parça kaybolursa kare atılır; telefon yaklaşık saniyede bir yenisini gönderir.
- Kareler arasında yön değişirse kart, görüntüyü ve durak noktalarını kullanıcının konumu etrafında `heading − son Heading` kadar döndürür; yeni kare gelince fark sıfırlanır.

Örnek: kare 7, 9500 baytlık JPEG, kullanıcı (120, 172), yön 30°, tek durak (150, 60) → `05 07 1C 25 78 00 AC 00 1E 00 01 96 00 3C 00`, ardından `06 07 00 00 …`, `06 07 B2 00 …` (MTU 185 ile parça başına 178 bayt)

## BUTTON bildirimleri

Tek bayt: `1` onay · `2` geç · `3` duraklat/devam

## Pusula tarafı notları

- Waveshare ESP32-S3-LCD-1.28 (firmware: `firmware/rovia-compass/`): titreşim motoru olmadığı için Haptic ekranda renkli halka olarak gösterilir. Tek düğme BOOT'tur: kısa basış `2` (geç), uzun basış `3` (duraklat/devam).
- Ok ±60°'den fazla saparsa kısa titreşim (dönüş uyarısı) pusulada yerel olarak üretilebilir.
- Sofra modu hoparlörü: v0'da çeviri telefonun hoparlöründen okunur; pusulaya ses aktarımı sonraki sürüm.

## Rota ve konum (v0.5)

Telefon harita resmi (`0x05`/`0x06`) yollamaz; kart da bu mesajları artık yok sayar. Bunun yerine
sıradaki durağa giden rotayı, konumu ve temayı yollar. Kartın kendi haritası yoktur: harita ayrıca
eklenecek ve bu verilerle çizilecek (`firmware/rovia-compass/src/main.cpp`, `drawMap()`).

- Harita düzlemi: başlangıç `41.0110 K, 28.9675 D` (Tarihi Yarımada);
  `x = (boylam − 28.9675) × 111320 × cos(41.011°)`, `z = (enlem − 41.011) × 111320` metre
  (x doğu, z kuzey). Mesajlarda birim **0,25 m** (`i16`). Telefondaki karşılığı `src/lib/cardMap.ts`.
- `origin` şimdilik hep `1` (tek harita).
- Rota sıradaki durağa giden yürüme rotasıdır; durak değişince ya da rota yenilenince yeniden gönderilir.

Örnek: 2 noktalı rota, durak (100 m, −40 m) → `09 01 02 00 90 01 60 FF`, ardından
`0A 01 00 00 00 00 00 00 90 01 60 FF`; konum (12,5 m, −3 m) → `0B 01 32 00 F4 FF`.

## Pusula–Seyir firmware'i (v0.6)

`firmware/pusula-seyir/` Tarihi Yarımada'nın 3B haritasını (OpenStreetMap binaları, 32 m karolar) kartın
flash belleğinde taşır ve bu protokolle telefondan gelen rotayı haritanın üzerine çizer.

- Rota (`0x09`/`0x0A`) kartın kendi düzlemine çevrilir; konum (`0x0B`) rotaya izdüşürülür ve kamera
  oraya kayar. Rota gelmeden önce kart pilot rotada (Ayasofya → Galata Kulesi) demo yürüyüşü yapar.
- Rotanın sonundaki durak kırmızı iğneyle işaretlenir; durak Ayasofya, Gülhane, Sirkeci, Yeni Cami,
  Galata Köprüsü ya da Galata Kulesi'ne 160 m'den yakınsa adı etikette yazar.
- `0x07` Guide: üstteki dönüş rozeti (sol/sağ ve mesafe). `0x02` Haptic: `3` ekranda "Vardınız" kartı,
  `1`/`2` ekran kenarında sol/sağ ışık. `0x0C` Theme: `0` gün batımı, `1` gece, `2` gündüz renkleri.
  `0x03` Idle: kart demo rotasına döner. `0x01` Nav ve `0x08` Heading kayda geçer, çizimi değiştirmez.
- BOOT düğmesi: tek basış `3` (duraklat/devam), uzun basış `2` (durağı geç), çift basış kartta sırayla geçer: 3B harita (View `3`) → 8-bit harita (View `4`) → 8-bit haritanın öbür ışığı (gündüz ↔ gece) → yeniden 3B harita (uygulamanın seçtiği ışıkla). Kart 3B haritayla açılır; 3B haritada sıradan binalar her yerde alçak durur (yüksekliğin 0,3'ü), duraklardaki yapılar tam boydadır ve güzergâhın önündeki kısmı ince bir çizgiyle her şeyin üstünde de görünür.
- Telefon bağlı değilken kart harita yerine bekleme yüzünü gösterir (göz kırpan iki göz, bekleyen üç nokta). Bağlanınca 1,5 sn'lik selam oynar ve harita ortadan açılır; bağlantı kopunca yüz geri gelir. Yüz ekrandayken BOOT'a ilk basış demo haritayı açar.
- Üstteki nokta: gri bağlı değil, mavi bağlı, turuncu 6 sn'dir konum gelmiyor.

### Şölen haritası (v0.8, `0x0D` View = `4`)

Uygulamadaki harita seçim ekranı (`src/app/map-style.tsx`) iki harita sunar: **Normal** (yukarıdaki
görünümler) ve **Şölen**. Şölen ayrı bir karo dosyasından çizilir (`data/istanbul-detay.bin`):

- Zemin düz ve renklidir; sıradan binalar renkli çatı parselleri olarak düz çizilir, böylece güzergâh hiçbir yerde
  kapanmaz ve geniş mavi şerit olarak net okunur. `0x0C` Theme bu haritada da geçerlidir; gece temasında harita koyu maviye döner ve durak yapılarının pencereleri yanar. Uygulama temayı harita seçim ekranındaki ışık seçimine göre yollar: otomatik (saate göre), gündüz ya da gece.
- Yalnız altı durak 3B ve özenle modellenmiştir (gölgeleriyle): Ayasofya, Gülhane kapısı, Sirkeci Garı, Yeni Cami, Galata Köprüsü
  (kuleler, fenerler, oltalı balıkçılar, Haliç'te vapurlar) ve Galata Kulesi.
- Duraklar numaralı iğnelerle gösterilir: sıradaki pembe, gidilen yeşil, diğerleri sarı.
- Varışta (`0x02` Haptic `3`) kamera yapının etrafında ağır ağır döner; üstte durak numarası, altta
  hoparlör simgesi çıkar. Dönüş 7 sn sürer; `0x15` Story `1` ile anlatım bitene (`0`) kadar, kart
  anlatımı kendi hoparlöründen çalıyorsa çalma bitene kadar uzar.
- Rota pilot duraklardan birine 160 m'den yakın bitmiyorsa kamera dönmez, yalnız takip eder.
