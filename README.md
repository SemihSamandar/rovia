# ROVIA

**Başını kaldır. Şehri keşfet.**
Yapay zekâ destekli kültür ve keşif pusulası — *SOFRAM ekibi*.

Telefon düşünür, pusula gösterir, kulak dinler:

- **Telefon (bu depo):** ilgi alanlarını öğrenir, gün gün kişisel rota çizer; konum, çeviri ve onay burada.
- **Pusula (ESP32):** yön, mesafe, küçük harita; dönüşte ve varışta titreşir. Telefon cepte kalır.
- **Kulaklık:** yapıya yaklaşınca hikâye kendi dilinde başlar. Arama yok, dokunma yok.

## Kullanıcı yolculuğu → ekranlar

| Adım | Ekran | Dosya |
|---|---|---|
| Dil seçimi | Önce dil | `src/app/index.tsx` |
| 01 Planla | Kısa profil: tarih, konaklama, ilgi alanları | `src/app/profile.tsx` |
| 01 Planla | Hazır semt rotaları (gün başına bir semt); kendi rotasını isteyen ilgi alanlarıyla devam eder | `src/app/trip/districts.tsx`, `src/data/readyRoutes.ts` |
| 01 Planla | Önerilen rota + gün onayı (onay olmadan ödeme yok) | `src/app/plan.tsx` |
| 02 Yürü · 03 Dinle | Pusula bağlantısı, yön/mesafe, yaklaşınca sesli hikâye | `src/app/walk.tsx` |
| 04 Sofraya otur | Sofra modu: esnafın sözü çevrilir ve sesli okunur | `src/app/sofra.tsx` |

## Mimari

```
src/
  app/            Expo Router ekranları
  lib/
    offlineRoutes.ts  Yürüme yolları telefonda: internet yokken yol tarifi
    planner.ts    Rota planlayıcı (RoutePlanner arayüzü + yerel sezgisel)
    compass.ts    ESP32 pusula BLE istemcisi
    translator.ts Çeviri arayüzü + çevrimdışı ifade sözlüğü
    geo.ts        Mesafe, yön, yürüme süresi
  data/pois.ts    Pilot bölge (Sultanahmet) durakları ve hikâyeleri
  data/narration.ts Mevsimlik, yöne duyarlı durak anlatımları (TR)
  i18n/           TR / EN arayüz metinleri
  state/          Uygulama durumu (cihazda saklanır)
docs/
  ble-protocol.md Telefon ↔ pusula protokolü
firmware/
  pusula-seyir/   Kart: 3B Tarihi Yarımada haritası + Rovia rotası (önerilen)
  rovia-compass/  Kart: haritasız navigasyon ekranı (ilk sürüm)
```

**Sıfırdan model eğitmiyoruz.** Rota planlayıcı ve çevirmen birer arayüzdür; hazır YZ, harita ve
çeviri servisleri bu arayüzlerin arkasına takılır. Varsayılan uygulamalar internetsiz çalışır.

## Çalıştırma

Bluetooth (pusula) yerel modül gerektirdiği için **development build** kullanılır (Expo Go'da BLE çalışmaz):

```bash
npm install
npx expo run:android     # veya: npx expo run:ios
# ya da bulutta: npx eas-cli@latest build --profile development
```

Pusula olmadan da uygulama çalışır; yön oku telefon ekranında gösterilir.

```bash
npm run typecheck
```

### iPhone'a kurulum (EAS bulut derlemesi)

```bash
npm install
npx eas-cli@latest login                 # Expo hesabı
npx eas-cli@latest init                  # projeyi Expo'ya bağlar (app.json'a projectId ekler)
npx eas-cli@latest device:create         # iPhone'u kaydet: çıkan bağlantıyı iPhone'da açıp profili yükle
npx eas-cli@latest build -p ios --profile preview
```

Derleme bitince EAS'ın verdiği bağlantıyı/QR kodu iPhone'da açıp yükleyin.
iPhone'da **Ayarlar → Gizlilik ve Güvenlik → Geliştirici Modu** açık olmalı.
Apple Developer hesabı (ücretli) gerekir; sertifika ve profil EAS tarafından otomatik oluşturulur.

## 10 günlük plan

| Gün | İş |
|---|---|
| G1–G2 | Tasarım, kapsam, iskelet ✅ |
| G2–G3 | Yapay zekâ rotası ve onay |
| G4–G5 | Pusula ve Bluetooth |
| G5–G6 | Hikâye ve çeviri, sofra modu |
| G7–G8 | Entegrasyon, TR–EN testi |
| G9 | Kullanıcı testi |
| G10 | Final gösterimi |

**Ölçüt:** aynı rota telefonla ve pusulayla yürünür; ekrana kaç kez bakıldığı karşılaştırılır.

## Yapılacaklar

- [ ] Hazır LLM ile `RoutePlanner` uygulaması
- [ ] Konuşma tanıma (STT) + bulut çeviri ile `Translator` uygulaması
- [ ] Hikâyeler için önceden indirilen ses dosyaları (TTS yerine)
- [ ] Pusula hoparlörüne ses aktarımı (sofra modu)
- [ ] Ekrana bakma sayacı (ölçüt için)

> `src/data/pois.ts` içindeki açılış saatleri ve sofra işletmeleri **örnek veridir**.
