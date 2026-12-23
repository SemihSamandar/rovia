# Pusula–Seyir firmware'i

Kart: **Waveshare ESP32-S3-LCD-1.28** (GC9A01 240×240 yuvarlak ekran, QMI8658, 2 MB PSRAM, 16 MB flash).
Protokol: [docs/ble-protocol.md](../../docs/ble-protocol.md) (v0.9).

![Maket harita](ekran/maket.png)

## Maket harita (`src/maket.h`)

Kartta tek harita vardır ve şu kurallar hiç değişmez:
- Kişi hep ekranın aynı noktasındadır, gidiş yönü yukarıdadır. Kamera eğilmez, yakınlaşmaz, sallanmaz.
- Sıradan binaların hepsi aynı alçak boydadır (5,5 m); hiçbiri sokağı kapatamaz.
- Yalnız tarihi yapılar yükselir (30 model). Biri rotanın önüne gelirse rotanın akan noktaları üstünden görünür.
- Sıradaki durak görünmüyorsa simgesi ekranın kenarında, durağın yönünde durur.
- Üstte sıradaki dönüş, altta durağın adı ve kalan yol, kenarda yolun ne kadarının bittiği yazar.

BOOT'a çift basış çerçeveyi değiştirir: yürüyüş → bütün rota (kuzey yukarıda) → durak yakından. Varınca yakın plan
kendiliğinden açılır. Tramvay T1 hattında, vapurlar Haliç'te ve Boğaz'da gezer, martılar uçar; ışık gündüz, gece ya da gün batımıdır.

Yapılar gerçek yerlerindedir ama ölçülü maket değildir: tanınacak kadar sadeleştirilmiş, yakın çevresi boşaltılmıştır.

Veriyi yeniden üretmek için (`shapely`, `mapbox_earcut`, `pillow`, `numpy`; yaklaşık 1 dakika):

```bash
curl --data-urlencode "data@tools/maket/overpass.txt" https://overpass-api.de/api/interpreter -o osm.json
python3 tools/maket/build.py osm.json Nunito.ttf        # data/maket.bin, data/yapilar.bin, src/maket_data.h
c++ -std=c++17 -O2 -include cstring -o /tmp/maket tools/maket/onizle.cpp && /tmp/maket out.ppm "640,0,0;640,1,1"
```

Yeni yapı eklemek için `tools/maket/yapilar.py` içine bir model yaz ve `MODELS` listesine koy.
Önceki haritaların kodu ve verisi (`src/detay_view.h`, `tools/detay/`, `data/istanbul-*.bin`) klasörde durur ama karta yüklenmez.

## Yükleme

[PlatformIO](https://platformio.org/install/cli) gerekir. Kartı USB-C ile bağla:

```bash
pio run -d firmware/pusula-seyir -e lcd128 -t upload
```

- Dokunmatik sürüm için ortam adı `touch128`.
- Kart `ROVIA-XXXX` adıyla yayın yapar. Uygulamada yürüyüş ekranındaki "Pusulaya bağlan" düğmesi kartı bulur.

## Telefonsuz kullanım

**Açılışta** 5,6 saniyelik film oynar (`src/birth.h`): damla büyür, ikiye bölünür, gözler hızla değişir ve yavaşlayarak beklemeye karışır.
BOOT'a basmak ya da telefonun bağlanması filmi geçer. Önizleme: `tools/dogus.cpp`; kartta yeniden oynatmak için USB'den `k`.

**Bağlı telefon yoksa** kart harita göstermez. Yerine 20 bekleme ekranı kendiliğinden akar: 8 düz, canlı yüz (`src/reel.h`: nazar, kedi, lale, kalp, simit, oval, yıldız, yarım kapak; arkada İstanbul silueti) ve şu 12 ekran:
- Duygular (`src/eyes.h`): mutlu, meraklı, âşık, heyecanlı. Uykulu yüz akışta yoktur, kart uyuyunca görünür.
- Gezgin gözler (`src/eyes.h`): kâşif, fotoğrafçı, uçuş, İstanbul hayranı, vapur keyfi, çay molası.
- Sahneler (`src/scenes.h`): Boğaz'da gün batımı, uçak penceresi.

Kullanımı:
- BOOT'a kısa basış sıradaki ekrana geçer.
- BOOT'a uzun basış (0,75 sn) akışı o ekranda durdurur ya da sürdürür (yüzler 8–9, sahneler 13 saniye kalır).
- Kart 5 dakika kıpırdamazsa gözler uyur, eline alınca uyanır. Sahneler uyumaz.
- Akış durdurulduysa seçilen ekran kart kapanınca da hatırlanır.
- Telefon bağlanınca gözler selam verir ve harita açılır; bağlantı kopunca gözler geri gelir.

Seri porttan test tuşları: `e` sıradaki ekran, `a` akışı durdur/sürdür, `u` hemen uyu, `w` uyan, `h` telefonsuz demo harita (yalnızca geliştirme için; pilot rotayı Ayasofya'dan Galata Kulesi'ne yürür), `f` gözlere dönüş.

**Mac'ten Bluetooth ile uygulamayı taklit etmek için:**

```bash
python3 -m venv .venv-ble && .venv-ble/bin/pip install bleak pyserial pillow
.venv-ble/bin/python tools/rovia_sim.py --gorunum yuruyus --isik gunduz --hiz 2.5   # durakta Yelda sesiyle anlatım
.venv-ble/bin/python tools/izle.py /dev/cu.usbmodemXXXX            # kartın olay günlüğü (EV satırları)
.venv-ble/bin/python tools/ekran.py /dev/cu.usbmodemXXXX ekran.png  # ekran görüntüsü
```

macOS'ta seri port açılınca kart yeniden başlar.

## Hız ve bellek

- Çizim iki çekirdeğe bölünür, ekrana 80 MHz SPI DMA ile gönderilir.
- Kare hızı saniyede 18–32. Derinlik tamponunu yalnız tarihi yapılar kullanır.
- NimBLE belleğini dahili RAM'den alır (yaklaşık 125 KB). Bu yüzden derinlik tamponu PSRAM'dedir.

## Veri

- `data/maket.bin`, `data/yapilar.bin`: harita ve 3B yapılar. © OpenStreetMap katkıcıları, ODbL 1.0.
- `data/route.json`: pilot rota ve düzlem tanımı (28,98 D, 41,008 K başlangıçlı yerel metre).
- `data/anlatim.json`: simülatörün okuduğu mevsimlik anlatımlar. Uygulamadaki karşılığı `src/data/narration.ts`.
- Harita yazıları: Nunito, SIL Open Font License 1.1.
