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
| `0x08` Heading | `u16 heading` (0–359°, kuzeyden) | Telefondaki haritanın yönü (yürürken gidiş yönü, dururken telefonun baktığı yön). Kart haritası da bu yöne döner. |
| `0x09` RouteBegin | `u8 origin`, `u16 count`, `i16 stopX`, `i16 stopZ` | Seyir görünümü için yeni rota başlıyor: `count` nokta gelecek. Durak harita düzleminde. |
| `0x0A` RouteData | `u8 origin`, `u16 start`, ardından `n` × (`i16 x`, `i16 z`) | Rota noktaları, `start` sıradan itibaren. En çok 320 nokta. |
| `0x0B` Pose | `u8 origin`, `i16 x`, `i16 z` | Kullanıcının konumu (~1 Hz); kart iki bildirim arasını yürütür. |
| `0x0C` Theme | `u8 theme` | Renk teması: `0` gün batımı, `1` gece, `2` gündüz. |
| `0x0D` View | `u8 view` | Haritanın çerçevesi (v0.9): `0` yürüyüş, `1` durak yakından, `2` bütün rota. Eski `3` ve `4` yürüyüş sayılır. |
| `0x15` Story | `u8 on` | Anlatım telefonda başladı (`1`) ya da bitti (`0`). Kart bu sürede durağı yakından gösterir; 4 dakika sonra kendiliğinden bitmiş sayar. |
| `0x16` Place | `u8 index`, `u8 count`, `u8 kind`, `u8 flags`, `i16 x`, `i16 z`, ad (UTF-8, en çok 40 bayt) | v0.9: günün durağı (`flags` bit 0) ya da aralardaki öneri. `kind`: `INTERESTS` sırası (`src/lib/types.ts`). `index` 0 listeyi baştan başlatır; sıra bozulursa kart sonrakileri atlar. En çok 48 yer. |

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

## Pusula–Seyir firmware'i (v0.9): maket harita

`firmware/pusula-seyir/` pilot bölgenin (Tarihi Yarımada, Haliç, Galata) maketini kartın flash belleğinde taşır.
Tek harita vardır; ayrıntısı `firmware/pusula-seyir/README.md` içinde.

- Rota (`0x09`/`0x0A`) kartın kendi düzlemine çevrilir, kişi işareti her zaman gelen konumdadır (`0x0B`), rotaya
  yapıştırılmaz. Rotaya izdüşüm yalnız kalan yol içindir. 26 m'den çok uzaklaşınca rotaya dönüş çizgisi de görünür (16 m'nin altında kalkar).
- Durak adı `0x16` yerlerinden, yoksa karttaki yer listesinden (`src/data/pois.ts`) bulunur. Adı ya da konumu 30 3B yapıdan
  birine uyarsa model, uymazsa türünün simgesi gösterilir.
- `0x07` Guide üstteki dönüş levhasıdır. `0x02` Haptic: `3` varış gösterisi, `1`/`2` ekran kenarında sol/sağ ışık.
  `0x03` Idle: kart pilot rotaya döner. `0x01` Nav yalnızca kayda geçer.
- 15 sn konum gelmezse "Konum bekleniyor" yazar.
- BOOT: tek basış `3` (duraklat/devam), uzun basış `2` (durağı geç), çift basış kartta yürüyüş → bütün rota → yakından.
- Telefon bağlı değilken kart hiç harita göstermez; 13 bekleme ekranından biri görünür. Bu sırada BOOT: kısa basış sıradaki
  ekran, uzun basış otomatik değişim. Bağlanınca yaklaşık 2 sn'lik selam oynar ve harita ortadan açılır.

