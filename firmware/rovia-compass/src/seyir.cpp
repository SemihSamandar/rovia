// Seyir görünümü. Çizim, Seyir navigasyon simülatörünün yazılım çizicisinden uyarlandı
// (yatay tarama doldurma, ressam algoritması, yakın düzlem kırpma). Sahne Tarihi Yarımada'nın
// gömülü haritasından kurulur: parklar ve meydanlar, yollar, telefondan gelen rota şeridi,
// gerçek bina tabanlarından yükseltilmiş binalar ve kubbeli yapılar (cami, kilise).
#include "seyir.h"

#include <math.h>

#include "map_data.h"

namespace seyir {

namespace {

struct P3 {
  float x, y, z;
};

struct Seen {
  float k;  // kameraya uzaklığın karesi
  int16_t i;
};

// ---- Rota -------------------------------------------------------------------------
const int MAX_ROUTE = 320;
Pt route[MAX_ROUTE];
float cum[MAX_ROUTE];
int nRoute = 0;
float total = 0;
Pt stopPt = {0, 0};

// ---- Çizim durumu -------------------------------------------------------------------
const int MAX_SEEN = 700;
const int MAX_VERT = 260;
Seen seen[MAX_SEEN];
int nSeen = 0;
int16_t visRoads[600];
int nVisRoads = 0;

SpanFn out = nullptr;
P3 poly[MAX_VERT], cutv[MAX_VERT + 8], scr[MAX_VERT + 8];
float camX, camZ, alt, cs, sn, sp, cp, horizon, scale, seconds, az;
int mode;

const float U = MAP_UNIT;
const float ROAD_R = 230;   // yollar ve alanlar bu yarıçapta çizilir (metre)
const float BUILD_R = 190;  // binalar

inline float clamp1(float f) { return f < 0 ? 0 : (f > 1 ? 1 : f); }
inline float ease(float t) {
  t = clamp1(t);
  return t * t * (3 - 2 * t);
}
inline uint32_t tone(uint32_t dusk, uint32_t night, uint32_t day) { return mode == 1 ? night : (mode == 2 ? day : dusk); }
uint32_t mixC(uint32_t a, uint32_t b, float t) {
  const int m = (int)(clamp1(t) * 256);
  const uint32_t r = (((a >> 16) & 255) * (256 - m) + ((b >> 16) & 255) * m) >> 8;
  const uint32_t g = (((a >> 8) & 255) * (256 - m) + ((b >> 8) & 255) * m) >> 8;
  const uint32_t v = ((a & 255) * (256 - m) + (b & 255) * m) >> 8;
  return (r << 16) | (g << 8) | v;
}
inline int noise(int x) {
  const int a = (x * 149 + 7013) & 32767;
  return ((a * a + 173 * a + 41) >> 5) & 65535;
}

void span(float yf, float lf, float rf, uint32_t col) {
  int y = (int)yf, l = (int)lf, r = (int)rf;
  if (y < 0 || y >= 240 || r < 0 || l >= 240 || r < l) return;
  if (l < 0) l = 0;
  if (r > 239) r = 239;
  out(y, l, r - l + 1, col);
}
void box(float x, float y, float w, float h, uint32_t c) {
  const int a = (int)fmaxf(0, y);
  const float b = fminf(240, y + h);
  for (int i = a; i < b; i++) span(i, x, x + w - 1, c);
}
void disc(int x, int y, int r, uint32_t c) {
  for (int i = (int)fmaxf(-r, -y); i <= fminf(r, 239 - y); i++) {
    const int w = (int)sqrtf(fmaxf(0, r * r - i * i));
    span(y + i, x - w, x + w, c);
  }
}
void line(float x, float y, float u, float v, uint32_t c) {
  const int n = (int)fminf(400, fmaxf(fabsf(x - u), fabsf(y - v)));
  const float d = 1.0f / fmaxf(1, n);
  for (int i = 0; i <= n; i++) {
    const int a = (int)(x + (u - x) * (i * d));
    span(y + (v - y) * (i * d), a, a, c);
  }
}

// Dışbükey çokgen (duvar, şerit parçası): her satırda en sol ve en sağ kesişim arası.
void fillConvex(int n, uint32_t c) {
  float y1 = 240, y2 = 0, x1 = 240, x2 = 0;
  for (int i = 0; i < n; i++) {
    y1 = fminf(y1, scr[i].y);
    y2 = fmaxf(y2, scr[i].y);
    x1 = fminf(x1, scr[i].x);
    x2 = fmaxf(x2, scr[i].x);
  }
  if (y2 <= 0 || y1 >= 240 || x2 <= 0 || x1 >= 240) return;
  const int a = (int)fmaxf(0, ceilf(y1 - 0.5f)), b = (int)fminf(240, ceilf(y2 - 0.5f));
  for (int y = a; y < b; y++) {
    float left = 240, right = 0;
    const float t = y + 0.5f;
    for (int i = 0, j = n - 1; i < n; j = i++) {
      const P3& p = scr[i];
      const P3& q = scr[j];
      if ((p.y > t) != (q.y > t)) {
        const float x = p.x + (t - p.y) * (q.x - p.x) / (q.y - p.y);
        left = fminf(left, x);
        right = fmaxf(right, x);
      }
    }
    span(y, ceilf(left - 0.5f), ceilf(right - 0.5f) - 1, c);
  }
}

// İçbükey olabilen çokgen (park, meydan): tek-çift kuralıyla.
void fillEvenOdd(int n, uint32_t c) {
  float y1 = 240, y2 = 0, x1 = 240, x2 = 0;
  for (int i = 0; i < n; i++) {
    y1 = fminf(y1, scr[i].y);
    y2 = fmaxf(y2, scr[i].y);
    x1 = fminf(x1, scr[i].x);
    x2 = fmaxf(x2, scr[i].x);
  }
  if (y2 <= 0 || y1 >= 240 || x2 <= 0 || x1 >= 240) return;
  const int a = (int)fmaxf(0, ceilf(y1 - 0.5f)), b = (int)fminf(240, ceilf(y2 - 0.5f));
  float xs[48];
  for (int y = a; y < b; y++) {
    int m = 0;
    const float t = y + 0.5f;
    for (int i = 0, j = n - 1; i < n && m < 48; j = i++) {
      const P3& p = scr[i];
      const P3& q = scr[j];
      if ((p.y > t) != (q.y > t)) xs[m++] = p.x + (t - p.y) * (q.x - p.x) / (q.y - p.y);
    }
    for (int i = 1; i < m; i++) {
      const float v = xs[i];
      int j = i;
      while (j > 0 && xs[j - 1] > v) {
        xs[j] = xs[j - 1];
        j--;
      }
      xs[j] = v;
    }
    for (int i = 0; i + 1 < m; i += 2) span(y, ceilf(xs[i] - 0.5f), ceilf(xs[i + 1] - 0.5f) - 1, c);
  }
}

P3 view(float x, float h, float z) {
  const float r = x - camX, f = z - camZ, d = r * sn + f * cs;
  return {r * cs - f * sn, (alt - h) * cp - d * sp, d * cp + (alt - h) * sp};
}
P3 project(const P3& p) {
  const float s = scale / p.z;
  return {120 + s * p.x, 120 + s * p.y, p.z};
}

// poly[0..n) görüş uzayında; yakın düzlemde (z=3) kırp, izdüşür, doldur.
void drawPoly(int n, uint32_t c, bool convex) {
  int m = 0;
  for (int i = 0, j = n - 1; i < n; j = i++) {
    const P3& u = poly[j];
    const P3& v = poly[i];
    if ((u.z < 3) != (v.z < 3)) {
      const float t = (3 - u.z) / (v.z - u.z);
      cutv[m++] = {u.x + t * (v.x - u.x), u.y + t * (v.y - u.y), 3};
    }
    if (v.z >= 3) cutv[m++] = v;
  }
  if (m < 3) return;
  for (int i = 0; i < m; i++) scr[i] = project(cutv[i]);
  if (convex) fillConvex(m, c);
  else fillEvenOdd(m, c);
}
void quad(const P3& p, const P3& q, const P3& r, const P3& s, uint32_t c) {
  poly[0] = p;
  poly[1] = q;
  poly[2] = r;
  poly[3] = s;
  drawPoly(4, c, true);
}
void plane(float x, float z, float u, float w, uint32_t color) {
  quad(view(x, 0, z), view(x, 0, w), view(u, 0, w), view(u, 0, z), color);
}

inline Pt mapPt(uint32_t i) { return {MAP_POINTS[2 * i] * U, MAP_POINTS[2 * i + 1] * U}; }

// Şeklin sınır kutusu kameraya r metreden yakın mı?
bool near(const MapShape& s, float r) {
  const float x = fminf(fmaxf(camX, s.minx * U), s.maxx * U);
  const float z = fminf(fmaxf(camZ, s.minz * U), s.maxz * U);
  const float dx = x - camX, dz = z - camZ;
  if (dx * dx + dz * dz > r * r) return false;
  // Tamamen kameranın arkasında olanları at.
  const float fx[2] = {s.minx * U, s.maxx * U}, fz[2] = {s.minz * U, s.maxz * U};
  for (int i = 0; i < 2; i++)
    for (int j = 0; j < 2; j++)
      if ((fx[i] - camX) * sn + (fz[j] - camZ) * cs > -8) return true;
  return false;
}

// ---- Rota geometrisi ---------------------------------------------------------------
struct Sample {
  float x, z, a;
};

Sample sample(float s) {
  if (nRoute < 2) return {0, 0, 0};
  if (s <= 0) s = 0;
  if (s >= total) s = total;
  int i = 1;
  while (i < nRoute - 1 && cum[i] < s) i++;
  const Pt& a = route[i - 1];
  const Pt& b = route[i];
  const float seg = cum[i] - cum[i - 1];
  const float f = seg > 0 ? (s - cum[i - 1]) / seg : 0;
  return {a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f, atan2f(b.x - a.x, b.z - a.z)};
}

// Rotanın [from, to] aralığında, yarı genişliği w olan şerit.
void strip(float from, float to, float w, uint32_t c, float step) {
  from = fmaxf(0, from);
  to = fminf(total, to);
  if (to <= from) return;
  Sample a = sample(from);
  float dx = w * cosf(a.a), dz = -w * sinf(a.a);
  P3 left = view(a.x - dx, 0.05f, a.z - dz), right = view(a.x + dx, 0.05f, a.z + dz);
  for (float s = from + step;; s += step) {
    if (s > to) s = to;
    const Sample b = sample(s);
    dx = w * cosf(b.a);
    dz = -w * sinf(b.a);
    const P3 l = view(b.x - dx, 0.05f, b.z - dz), r = view(b.x + dx, 0.05f, b.z + dz);
    if (l.z > 2 || left.z > 2) quad(left, l, r, right, c);
    left = l;
    right = r;
    if (s >= to) break;
  }
}

// ---- Çizim parçaları ---------------------------------------------------------------
void sky() {
  const uint32_t top = tone(0x4d56ac, 0x090e2d, 0x178acf), middle = tone(0xf68892, 0x252e64, 0x69cdf5);
  const uint32_t base = tone(0xffce8a, 0x47578d, 0xfff6cf);
  const uint32_t far = tone(0x6f5d8a, 0x1a2147, 0x8fb7c4);
  const float h = fmaxf(10, horizon);
  const float cycle = az / 6.2831853f;
  const int sx = (int)(120 + scale * sinf(-0.32f - az)), sy = (int)(h - 23);
  const bool sun = cosf(-0.32f - az) > 0;
  for (int y = 0; y < 240; y++) {
    const float t = y / h;
    uint32_t c = t < 0.68f ? mixC(top, middle, t / 0.68f) : mixC(middle, base, (t - 0.68f) / 0.32f);
    if (y >= horizon) c = far;
    span(y, 0, 239, c);
  }
  if (horizon <= -1) return;
  if (mode == 1) {
    for (int i = 0; i < 66; i++) {
      const int x = (noise(i) + (int)(1300.5f - cycle * 260)) % 260, y = noise(i + 332) % 74;
      span(y, x, x, 0xaaaed9);
    }
  }
  if (sun) {
    disc(sx, sy, mode == 1 ? 8 : 14, tone(0xffefd0, 0xfff7de, 0xfff9ce));
    if (mode == 1) disc(sx + 4, sy - 2, 7, 0x212959);
    if (mode == 0) {
      span(sy + 6, sx - 12, sx + 12, 0xffb486);
      span(sy + 10, sx - 10, sx + 10, 0xffb486);
    }
  }
  for (int j = 0; j < 2; j++) {
    const uint32_t c = j == 0 ? tone(0xaf7296, 0x323d74, 0x89b9cf) : tone(0x745f91, 0x1b2550, 0x508da9);
    for (int x = 0; x < 240; x++) {
      const float a = az + (x - 120) * 0.0057f;
      const int k = (int)(h - (j == 0 ? 10 : 5) - 3 * sinf(12 * a + 3 * j) - 2 * sinf(27 * a + j) - sinf(55 * a + j));
      box(x, k, 1, (int)h - k + 1, c);
    }
  }
  const int y = (int)h - 1;
  const uint32_t c = tone(0x585782, 0x121b42, 0x437899);
  for (int i = 0; i < 62; i++) {
    const int a = noise(i + 11);
    const int x = (a + (int)(4200.5f - cycle * 900)) % 300 - 30;
    const int f = (int)(2 + ((a >> 8) % 12) * fabsf(sinf((x - 63) * 0.02f)));
    box(x, y - f, 2 + a % 5, f + 2, c);
    if (i % 4 == 0) box(x + 1, y - f - 3, 1, 4, c);
    if (mode != 2 && i % 3 == 0) span(y - f + 2, x, x + 1, 0xffb465);
  }
}

void areas() {
  const uint32_t park = tone(0x327e7f, 0x10494e, 0x5cb289);
  const uint32_t plaza = tone(0xa88a96, 0x3a3f68, 0xd8d3c6);
  const uint32_t water = tone(0x2277a0, 0x122955, 0x138baa);
  for (int i = 0; i < MAP_AREAS_COUNT; i++) {
    const MapShape& s = MAP_AREAS[i];
    if (!near(s, ROAD_R) || s.n > MAX_VERT) continue;
    for (int k = 0; k < s.n; k++) {
      const Pt p = mapPt(s.first + k);
      poly[k] = view(p.x, 0, p.z);
    }
    drawPoly(s.n, s.a == 0 ? park : (s.a == 1 ? plaza : water), false);
  }
}

// Bir yol çizgisini yarı genişliği w olan parçalar olarak çiz (uçlar w kadar uzatılır: kavşaklar dolu).
void roadLine(const MapShape& s, float w, uint32_t c) {
  for (int k = 1; k < s.n; k++) {
    const Pt a = mapPt(s.first + k - 1), b = mapPt(s.first + k);
    const float dx = b.x - a.x, dz = b.z - a.z;
    const float len = sqrtf(dx * dx + dz * dz);
    if (len < 0.1f) continue;
    const float ax = a.x - camX, az_ = a.z - camZ, bx = b.x - camX, bz = b.z - camZ;
    if (ax * ax + az_ * az_ > ROAD_R * ROAD_R && bx * bx + bz * bz > ROAD_R * ROAD_R) continue;
    if (ax * sn + az_ * cs < -10 && bx * sn + bz * cs < -10) continue;
    const float fx = dx / len * w, fz = dz / len * w;  // ileri
    const float rx = fz, rz = -fx;                     // sağ
    quad(view(a.x - fx - rx, 0, a.z - fz - rz), view(b.x + fx - rx, 0, b.z + fz - rz),
         view(b.x + fx + rx, 0, b.z + fz + rz), view(a.x - fx + rx, 0, a.z - fz + rz), c);
  }
}

void roads() {
  nVisRoads = 0;
  for (int i = 0; i < MAP_ROADS_COUNT && nVisRoads < 600; i++)
    if (near(MAP_ROADS[i], ROAD_R)) visRoads[nVisRoads++] = i;
  const uint32_t path = tone(0xb2909c, 0x3e4470, 0xe2d6c4);
  const uint32_t pedestrian = tone(0x9c7f92, 0x333a66, 0xd2c8b8);
  const uint32_t curb = tone(0xc797a0, 0x475180, 0xf7d7af);
  const uint32_t road = tone(0x343152, 0x151a34, 0x51657a);
  // Arka plana yakın olanlar önce: patikalar, yaya yolları, bordürler, asfalt.
  for (int i = 0; i < nVisRoads; i++)
    if (MAP_ROADS[visRoads[i]].a == 3) roadLine(MAP_ROADS[visRoads[i]], 1.1f, path);
  for (int i = 0; i < nVisRoads; i++)
    if (MAP_ROADS[visRoads[i]].a == 2) roadLine(MAP_ROADS[visRoads[i]], 3.2f, pedestrian);
  for (int i = 0; i < nVisRoads; i++) {
    const MapShape& s = MAP_ROADS[visRoads[i]];
    if (s.a <= 1) roadLine(s, s.a == 0 ? 6.0f : 3.7f, curb);
  }
  for (int i = 0; i < nVisRoads; i++) {
    const MapShape& s = MAP_ROADS[visRoads[i]];
    if (s.a <= 1) roadLine(s, s.a == 0 ? 5.4f : 3.2f, road);
  }
}

void ribbon(float distance) {
  const float from = distance - 34, to = distance + 178;
  strip(from, to, 2.35f, 0x113073, 4);
  strip(from, to, 1.88f, 0x168cff, 4);
  strip(from, to, 1.04f, 0x62faff, 4);
  for (int j = 0; j < 6; j++) {
    const float u = distance + 6 + j * 13 + fmodf(seconds * 2.5f, 13);
    if (u + 1.5f > total) break;
    const Sample p = sample(u), q = sample(u + 1.5f);
    const float dx = 1.22f * cosf(p.a), dz = -1.22f * sinf(p.a);
    quad(view(p.x - dx, 0.1f, p.z - dz), view(q.x, 0.1f, q.z), view(p.x + dx, 0.1f, p.z + dz), view(p.x, 0.1f, p.z),
         0xfaffff);
  }
}

void collectBuildings() {
  nSeen = 0;
  for (int i = 0; i < MAP_BUILDINGS_COUNT && nSeen < MAX_SEEN; i++) {
    const MapShape& s = MAP_BUILDINGS[i];
    if (!near(s, BUILD_R)) continue;
    const float cx = (s.minx + s.maxx) * 0.5f * U, cz = (s.minz + s.maxz) * 0.5f * U;
    // Görüş açısının dışında kalanları at (bina yarı genişliği kadar pay bırak).
    const P3 v = view(cx, 0, cz);
    const float half = fmaxf(s.maxx - s.minx, s.maxz - s.minz) * U * 0.7f;
    if (v.z < -half || fabsf(v.x) > v.z * 0.9f + half + 6) continue;
    const float dx = cx - camX, dz = cz - camZ;
    seen[nSeen++] = {dx * dx + dz * dz, (int16_t)i};
  }
  for (int i = 1; i < nSeen; i++) {
    const Seen tmp = seen[i];
    int j = i;
    while (j > 0 && seen[j - 1].k < tmp.k) {
      seen[j] = seen[j - 1];
      j--;
    }
    seen[j] = tmp;
  }
}

void windows(const Pt& a, const Pt& b, float len, float h, uint32_t c, int id, float haze) {
  const int cols = (int)fminf(6, len / 3.4f), rows = (int)fminf(6, (h - 1.5f) / 3.1f);
  if (cols < 1 || rows < 1) return;
  const uint32_t dark = mixC(c, tone(0x352962, 0x0c1233, 0x295a78), 0.55f);
  const uint32_t glow = mixC(tone(0xffcc83, 0xffbb61, 0xaeecf4), c, haze);
  for (int j = 0; j < rows; j++) {
    const float ht = h - 1.7f - 3.1f * j;
    for (int k = 0; k < cols; k++) {
      const float left = (k + 0.3f) / cols, right = (k + 0.7f) / cols;
      const float x1 = a.x + (b.x - a.x) * left, z1 = a.z + (b.z - a.z) * left;
      const float x2 = a.x + (b.x - a.x) * right, z2 = a.z + (b.z - a.z) * right;
      const int v = noise(id + j * 17 + k * 53) % 11;
      const uint32_t col = v < (mode == 1 ? 5 : 2) ? glow : dark;
      quad(view(x1, ht, z1), view(x2, ht, z2), view(x2, ht - 1.4f, z2), view(x1, ht - 1.4f, z1), col);
    }
  }
}

void building(int idx, float k) {
  const MapShape& s = MAP_BUILDINGS[idx];
  const int id = noise(idx);
  const float d = sqrtf(k);
  const float cx = (s.minx + s.maxx) * 0.5f * U, cz = (s.minz + s.maxz) * 0.5f * U;
  float h = s.a * 0.25f;
  const float haze = ease((d - 42) / 150);
  h *= 1 - ease((d - 160) / 30);
  // Kamerayla kullanıcı arasındaki cepheleri alçalt (görüşü kapatmasın).
  const float fwd = (cx - camX) * sn + (cz - camZ) * cs;
  const float side = fabsf((cx - camX) * cs - (cz - camZ) * sn);
  const float halfW = fmaxf(s.maxx - s.minx, s.maxz - s.minz) * U * 0.5f;
  h *= fmaxf(ease((side - halfW - 3) / 8), ease((fwd - halfW - 14) / 14));
  if (h < 0.4f) return;

  const uint32_t farC = tone(0x9b7396, 0x262c60, 0x8bbdce);
  uint32_t light = tone(0xc47986, 0x343b70, 0xeaccaa);
  uint32_t shade = tone(0x594d80, 0x162245, 0x7497b5);
  if (s.b) {
    light = tone(0xd8a7a0, 0x55608f, 0xefe6d8);
    shade = tone(0x7e6a90, 0x283357, 0xa9a89f);
  } else if ((id % 3) == 1) {
    light = tone(0x7d77ad, 0x314d79, 0xa9cdd3);
    shade = tone(0x43467a, 0x122040, 0x6287a1);
  } else if ((id % 3) == 2) {
    light = tone(0xde8e80, 0x574266, 0xe2aa8e);
    shade = tone(0x744671, 0x242040, 0xb67368);
  }
  light = mixC(light, farC, haze);
  shade = mixC(shade, farC, haze);

  for (int e = 0; e < s.n; e++) {
    const Pt a = mapPt(s.first + e), b = mapPt(s.first + (e + 1) % s.n);
    const float dx = b.x - a.x, dz = b.z - a.z;
    // Saat yönünün tersine sıralı tabanda dış normal (dz, -dx); kameraya bakan duvarlar çizilir.
    const float nx = dz, nz = -dx;
    if (nx * (camX - a.x) + nz * (camZ - a.z) <= 0) continue;
    const float len = sqrtf(dx * dx + dz * dz);
    // Güneybatıdan gelen ışık.
    const float lit = clamp1(0.5f + 0.5f * (-nx * 0.6f - nz * 0.8f) / fmaxf(0.01f, len));
    const uint32_t c = mixC(shade, light, lit);
    quad(view(a.x, 0, a.z), view(b.x, 0, b.z), view(b.x, h, b.z), view(a.x, h, a.z), c);
    if (d < 75 && len > 4 && h > 5 && !s.b) windows(a, b, len, h, c, id + e * 31, haze);
  }

  if (s.b) {
    // Kubbe: tabanın kısa kenarına göre.
    const float R = fminf(18, fmaxf(3, fminf(s.maxx - s.minx, s.maxz - s.minz) * U * 0.33f));
    const P3 p = view(cx, h + R * 0.25f, cz);
    if (p.z > 4) {
      const P3 q = project(p);
      const int r = (int)fminf(120, scale / p.z * R);
      const uint32_t dome = mixC(tone(0x8a7fa6, 0x3a4777, 0xb9c4c8), farC, haze);
      disc((int)q.x, (int)q.y, r, dome);
      disc((int)q.x - r / 4, (int)q.y - r / 3, r / 2, mixC(dome, 0xffffff, 0.18f));
      const P3 t = view(cx, h + R * 1.35f, cz);
      if (t.z > 4) {
        const P3 tq = project(t);
        line(q.x, q.y - r, tq.x, tq.y, tone(0xffd08a, 0xd8c27a, 0xc9a44e));
      }
    }
  }
}

void stopMarker() {
  const P3 g = view(stopPt.x, 0, stopPt.z), t = view(stopPt.x, 12, stopPt.z);
  if (g.z < 4 || t.z < 4) return;
  const P3 a = project(g), b = project(t);
  if (b.x < -20 || b.x > 260 || b.y > 260) return;
  const int r = (int)fminf(12, fmaxf(3, scale / t.z * 1.8f));
  line(a.x, a.y, b.x, b.y, 0xffffff);
  line(a.x + 1, a.y, b.x + 1, b.y, 0xffffff);
  disc((int)b.x, (int)b.y, r + 2, 0xffffff);
  disc((int)b.x, (int)b.y, r, 0xe5402e);
}

}  // namespace

void setRoute(const Pt* pts, int n, Pt stop) {
  if (n > MAX_ROUTE) n = MAX_ROUTE;
  nRoute = 0;
  for (int i = 0; i < n; i++) {
    if (nRoute > 0) {
      const float dx = pts[i].x - route[nRoute - 1].x, dz = pts[i].z - route[nRoute - 1].z;
      if (dx * dx + dz * dz < 0.25f) continue;
    }
    route[nRoute++] = pts[i];
  }
  cum[0] = 0;
  for (int i = 1; i < nRoute; i++) {
    const float dx = route[i].x - route[i - 1].x, dz = route[i].z - route[i - 1].z;
    cum[i] = cum[i - 1] + sqrtf(dx * dx + dz * dz);
  }
  total = nRoute > 0 ? cum[nRoute - 1] : 0;
  stopPt = stop;
}

bool hasRoute() { return nRoute >= 2; }

float along(Pt u) {
  float best = 1e9f, at = 0;
  for (int i = 1; i < nRoute; i++) {
    const Pt& a = route[i - 1];
    const Pt& b = route[i];
    const float dx = b.x - a.x, dz = b.z - a.z;
    const float l2 = dx * dx + dz * dz;
    float t = l2 > 0 ? ((u.x - a.x) * dx + (u.z - a.z) * dz) / l2 : 0;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    const float ex = a.x + dx * t - u.x, ez = a.z + dz * t - u.z;
    const float d = ex * ex + ez * ez;
    if (d < best) {
      best = d;
      at = cum[i - 1] + (cum[i] - cum[i - 1]) * t;
    }
  }
  return at;
}

float headingAt(float s) { return sample(s).a; }

void render(SpanFn fn, Pt user, float heading, Palette palette, float clock, int* ux, int* uy) {
  out = fn;
  mode = palette;
  seconds = clock;
  az = heading;
  // Yürüyüş kamerası: kullanıcının ~11 m arkasında, ~9 m yükseklikte, hafif aşağı bakar.
  const float angle = 0.36f;
  sp = sinf(angle);
  cp = cosf(angle);
  sn = sinf(az);
  cs = cosf(az);
  scale = 146;
  const float length = 15;
  const float target = angle + 0.28f;
  alt = length * sinf(target);
  const float back = length * cosf(target);
  camX = user.x - back * sn;
  camZ = user.z - back * cs;
  horizon = 120 - scale * sp / cp;

  const uint32_t ground = tone(0x6a5a80, 0x1d2347, 0xb9b4a6);
  sky();
  plane(camX - 300, camZ - 300, camX + 300, camZ + 300, ground);
  areas();
  roads();
  if (nRoute >= 2) ribbon(along(user));
  collectBuildings();
  for (int i = 0; i < nSeen; i++) building(seen[i].i, seen[i].k);
  stopMarker();

  const P3 p = project(view(user.x, 0, user.z));
  *ux = (int)(p.x + 0.5f);
  *uy = (int)(p.y + 0.5f);
}

}  // namespace seyir
