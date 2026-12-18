# ROVIA pusula firmware'i

Kart: **Waveshare ESP32-S3-LCD-1.28** (dokunmatiksiz, GC9A01 240×240 yuvarlak ekran).
Protokol: [docs/ble-protocol.md](../../docs/ble-protocol.md)

Telefon kalan durakları metre ofseti olarak yollar; kart bunları mini harita olarak çizer:
merkezde kullanıcı, turuncu çizgi sıradaki durağa, gri çizgi sonraki duraklara, altta kalan mesafe.
Harita, telefonun gönderdiği hareket yönü yukarı gelecek şekilde döner.

## Yükleme

[PlatformIO](https://platformio.org/install/cli) gerekir. Kartı USB-C ile bağla (CH343P USB-UART):

```bash
pio run -d firmware/rovia-compass -t upload
```

Yükleme başlamazsa BOOT'a basılı tutarken RESET'e bas, sonra BOOT'u bırak.

## Kullanım

- Açılışta "Telefon bekleniyor" yazar ve `ROVIA-XXXX` adıyla reklam yapar.
- Uygulamada yürüyüş ekranında "pusulayı bağla"ya bas.
- BOOT düğmesi: kısa basış sıradaki durağı geçer, uzun basış (0,7 sn) duraklatır/devam ettirir.
- Dönüş ve varış uyarıları ekran kenarında renkli halka olarak görünür (kartta titreşim motoru yok).

## Pinler

| İşlev | GPIO |
|---|---|
| LCD DC / CS / CLK / MOSI | 8 / 9 / 10 / 11 |
| LCD RST / arka ışık | 12 / 40 |
| BOOT düğmesi | 0 |

Renkler ters görünürse `src/main.cpp` içinde `cfg.invert` değerini değiştir.
