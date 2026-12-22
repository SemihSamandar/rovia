# Pusula–Seyir firmware'i

Kart: **Waveshare ESP32-S3-LCD-1.28** (GC9A01 240×240 yuvarlak ekran, QMI8658, 2 MB PSRAM, 16 MB flash).
Protokol: [docs/ble-protocol.md](../../docs/ble-protocol.md) (v0.6).

Kart, Tarihi Yarımada'nın 3B haritasını kendi flash belleğinde taşır ve çizer:
- 2.000'i aşkın OpenStreetMap binası, 32 m'lik karolar halinde.
- Rovia telefondan sıradaki durağa giden rotayı ve konumu yollar. Kart rotayı haritaya mavi şerit olarak çizer ve konumu izler.
- Telefon cepte kalır.

![Seyir görünümü](ekran/seyir-hepsi.png)
![Rovia rotasıyla](ekran/rovia-hepsi.png)

## Görünümler (uygulamadan `0x0D` View)

- **Seyir** (`3`): Seyir.html'in takip kamerası. 13 m yukarıdan, 18 m arkadan bakar. Kamera ile yürüyen arasındaki binalar alçalır, böylece rota görünür kalır.
- **Yürüyüş / detay / genel** (`0`/`1`/`2`): Yukarıdan eğik 3B harita.
- **Şölen** (`4`): zemin düz ve renkli; sıradan binalar yükselmez, renkli çatı parselleri olarak çizilir, güzergâh geniş mavi şerit olarak net okunur. Yalnız altı durak 3B ve özenle modellenmiştir; Galata Köprüsü'nde balıkçılar, Haliç'te vapurlar var. Durakta anlatım boyunca kamera yapının etrafında döner. Uygulamada "Harita seçimi" ekranından seçilir.

![Normal harita ve Şölen haritası](ekran/solen-karsilastirma.png)

Şölen haritasının verisi `tools/detay/` ile üretilir (Seyir demo sayfasının modelleri ve OSM verisi):

```bash
node tools/detay/export.js > tools/detay/models.json   # durak modelleri
python3 tools/detay/build.py                            # data/istanbul-detay.bin ve src/detay.h
```

## Yükleme

[PlatformIO](https://platformio.org/install/cli) gerekir. Kartı USB-C ile bağla:

```bash
pio run -d firmware/pusula-seyir -e lcd128 -t upload
```

- Dokunmatik sürüm için ortam adı `touch128`.
- Kart `ROVIA-XXXX` adıyla yayın yapar. Uygulamada yürüyüş ekranındaki "Pusulaya bağlan" düğmesi kartı bulur.

## Telefonsuz kullanım

**Bağlı telefon yoksa** kart pilot rotayı (Ayasofya → Galata Kulesi) kendisi yürür:
- Her durakta "Vardınız" kartı çıkar.
- Telefon bağlanıp rota yollayınca o rotaya geçer.
- `0x03` Idle mesajı pilot yürüyüşe döndürür.

**Mac'ten Bluetooth ile uygulamayı taklit etmek için:**

```bash
python3 -m venv .venv-ble && .venv-ble/bin/pip install bleak pyserial pillow
.venv-ble/bin/python tools/rovia_sim.py --gorunum seyir --hiz 2.5   # durakta Yelda sesiyle anlatım
.venv-ble/bin/python tools/izle.py /dev/cu.usbmodemXXXX            # kartın olay günlüğü (EV satırları)
.venv-ble/bin/python tools/ekran.py /dev/cu.usbmodemXXXX ekran.png  # ekran görüntüsü
```

macOS'ta seri port açılınca kart yeniden başlar.

## Hız ve bellek

- Çizim iki çekirdeğe bölünür, ekrana 80 MHz SPI DMA ile gönderilir.
- Kare hızı saniyede 12–18. En ağır yer Ayasofya çevresi.
- NimBLE belleğini dahili RAM'den alır (yaklaşık 125 KB). Bu yüzden derinlik tamponu PSRAM'dedir.

## Veri

- `data/istanbul-tiles.bin`: harita karoları. © OpenStreetMap katkıcıları, ODbL 1.0.
- `data/route.json`: pilot rota ve düzlem tanımı (28,98 D, 41,008 K başlangıçlı yerel metre).
- `data/anlatim.json`: simülatörün okuduğu mevsimlik anlatımlar. Uygulamadaki karşılığı `src/data/narration.ts`.
- Haritayı yeniden üreten araçlar geliştirme klasöründe durur. Bu klasör yalnızca derleme ve test için gerekenleri içerir.
