# ROVIA Pusula — BLE Protokolü (v0)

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

Örnek: yön 135°, mesafe 420 m → `01 87 00 A4 01`

## BUTTON bildirimleri

Tek bayt: `1` onay · `2` geç · `3` duraklat/devam

## Pusula tarafı notları

- Ok açısı = `bearing − cihaz_başı` (manyetometre + sapma düzeltmesi).
- Ok ±60°'den fazla saparsa kısa titreşim (dönüş uyarısı) pusulada yerel olarak üretilebilir.
- Sofra modu hoparlörü: v0'da çeviri telefonun hoparlöründen okunur; pusulaya ses aktarımı sonraki sürüm.
