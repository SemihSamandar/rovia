// Seyir görünümünü Mac'te 240x240 PPM olarak çizer (karta yüklemeden görmek için).
// Derleme:  c++ -O2 -std=c++17 -I src tools/seyir_preview.cpp src/seyir.cpp -o seyir_preview
// Kullanım: seyir_preview out.ppm lat lng [tema 0|1|2] [rota: lat,lng lat,lng ...]
//           Kamera rotanın yönüne bakar; rota verilmezse kuzeye.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <chrono>

#include "map_data.h"
#include "seyir.h"

static uint8_t img[240 * 240 * 3];

static void span(int y, int x, int w, uint32_t c) {
  for (int i = 0; i < w; i++) {
    uint8_t* p = img + 3 * (y * 240 + x + i);
    p[0] = c >> 16;
    p[1] = c >> 8;
    p[2] = c;
  }
}

static seyir::Pt toMap(double lat, double lng) {
  const double kx = 111320.0 * cos(MAP_LAT0 * M_PI / 180);
  return {(float)((lng - MAP_LNG0) * kx), (float)((lat - MAP_LAT0) * 111320.0)};
}

int main(int argc, char** argv) {
  if (argc < 4) {
    fprintf(stderr, "kullanım: %s out.ppm lat lng [tema] [lat,lng ...]\n", argv[0]);
    return 1;
  }
  const seyir::Pt user = toMap(atof(argv[2]), atof(argv[3]));
  const int theme = argc > 4 ? atoi(argv[4]) : 2;
  seyir::Pt route[64];
  int n = 0;
  route[n++] = user;
  for (int i = 5; i < argc && n < 64; i++) {
    double la, lo;
    if (sscanf(argv[i], "%lf,%lf", &la, &lo) == 2) route[n++] = toMap(la, lo);
  }
  float heading = 0;
  if (n >= 2) {
    seyir::setRoute(route, n, route[n - 1]);
    heading = seyir::headingAt(seyir::along(user) + 10);
  }
  int ux, uy;
  const auto t0 = std::chrono::steady_clock::now();
  seyir::render(span, user, heading, (seyir::Palette)theme, 3.0f, &ux, &uy);
  const auto us = std::chrono::duration_cast<std::chrono::microseconds>(std::chrono::steady_clock::now() - t0).count();
  // Kullanıcı noktası (önizlemede basit bir işaret).
  for (int y = -4; y <= 4; y++)
    for (int x = -4; x <= 4; x++)
      if (x * x + y * y <= 16 && uy + y >= 0 && uy + y < 240 && ux + x >= 0 && ux + x < 240) span(uy + y, ux + x, 1, 0x1A73E8);
  // Yuvarlak ekran maskesi.
  for (int y = 0; y < 240; y++)
    for (int x = 0; x < 240; x++)
      if ((x - 119.5) * (x - 119.5) + (y - 119.5) * (y - 119.5) > 120 * 120) span(y, x, 1, 0x000000);
  FILE* f = fopen(argv[1], "wb");
  fprintf(f, "P6 240 240 255\n");
  fwrite(img, 1, sizeof(img), f);
  fclose(f);
  printf("çizim %lld µs, kullanıcı (%d, %d), rota %d nokta, yön %.0f°\n", (long long)us, ux, uy, n, heading * 57.2958f);
  return 0;
}
