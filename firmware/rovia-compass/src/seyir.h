// Seyir görünümü: Tarihi Yarımada'nın gerçek sokakları ve binaları üzerinde, kartın kendi
// çizdiği 3D yürüyüş sahnesi. Çizim Seyir navigasyon simülatöründen (yazılım çizici, 240x240)
// uyarlandı; harita OpenStreetMap verisinden üretilip firmware'e gömüldü (map_data.h).
// Çizici ekran kütüphanesinden bağımsızdır: yatay çizgi çizen bir işlev alır (Mac'te önizleme için).
#pragma once

#include <stdint.h>

namespace seyir {

// Harita düzleminde konum, metre: x doğu, z kuzey (başlangıç noktası MAP_LAT0/MAP_LNG0).
struct Pt {
  float x, z;
};

enum Palette : uint8_t { DUSK = 0, NIGHT = 1, DAY = 2 };

// y satırında x'ten başlayan w piksellik yatay çizgi, renk 0xRRGGBB.
typedef void (*SpanFn)(int y, int x, int w, uint32_t rgb);

// Telefondan gelen rota (sıradaki durağa) ve durak.
void setRoute(const Pt* pts, int n, Pt stop);
bool hasRoute();

// Konuma en yakın rota noktasının rota boyunca uzaklığı (metre) ve rotanın o noktadaki yönü.
float along(Pt user);
float headingAt(float s);

// Sahneyi çizer. `heading` kamera yönü (radyan, kuzeyden saat yönünde). Kullanıcının ekrandaki
// yeri ux/uy'ye yazılır.
void render(SpanFn span, Pt user, float heading, Palette palette, float seconds, int* ux, int* uy);

}  // namespace seyir
