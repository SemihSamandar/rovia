// ROVIA pusula — Waveshare ESP32-S3-LCD-1.28 (dokunmatiksiz)
// Protokol: docs/ble-protocol.md
//
// Navigasyon ekranı. Telefon sıradaki durağa giden yürüme rotasını (Route), konumunu (Pose),
// renk temasını (Theme) ve sıradaki manevrayı (Guide) yollar. Kartta harita yoktur: harita
// ayrıca eklenecek ve drawMap() içine çizilecek; rota ve konum orada hazır bekler. Ekranda
// ortada kullanıcı oku, üstte manevra oku ve mesafesi, altta durağa kalan mesafe gösterilir.
// Kartta titreşim motoru yoktur: Haptic mesajı ekran kenarında renkli halka olarak gösterilir.

#include <Arduino.h>
#include <BLE.h>  // Arduino-ESP32 4.x BLE API'si

#define LGFX_USE_V1
#include <LovyanGFX.hpp>

// ---- Donanım (Waveshare wiki, ESP32-S3-LCD-1.28) ---------------------------
static const int PIN_LCD_DC = 8;
static const int PIN_LCD_CS = 9;
static const int PIN_LCD_CLK = 10;
static const int PIN_LCD_MOSI = 11;
static const int PIN_LCD_RST = 12;
static const int PIN_LCD_BL = 40;
static const int PIN_BUTTON = 0;  // BOOT

class Display : public lgfx::LGFX_Device {
  lgfx::Panel_GC9A01 _panel;
  lgfx::Bus_SPI _bus;
  lgfx::Light_PWM _light;

 public:
  Display() {
    {
      auto cfg = _bus.config();
      cfg.spi_host = SPI2_HOST;
      cfg.spi_mode = 0;
      cfg.freq_write = 40000000;
      cfg.freq_read = 16000000;
      cfg.spi_3wire = true;
      cfg.use_lock = true;
      cfg.dma_channel = SPI_DMA_CH_AUTO;
      cfg.pin_sclk = PIN_LCD_CLK;
      cfg.pin_mosi = PIN_LCD_MOSI;
      cfg.pin_miso = -1;
      cfg.pin_dc = PIN_LCD_DC;
      _bus.config(cfg);
      _panel.setBus(&_bus);
    }
    {
      auto cfg = _panel.config();
      cfg.pin_cs = PIN_LCD_CS;
      cfg.pin_rst = PIN_LCD_RST;
      cfg.pin_busy = -1;
      cfg.panel_width = 240;
      cfg.panel_height = 240;
      cfg.readable = false;
      cfg.invert = true;  // Renkler ters çıkarsa false yap.
      cfg.rgb_order = false;
      cfg.bus_shared = false;
      _panel.config(cfg);
    }
    {
      auto cfg = _light.config();
      cfg.pin_bl = PIN_LCD_BL;
      cfg.invert = false;
      cfg.freq = 20000;
      cfg.pwm_channel = 7;
      _light.config(cfg);
      _panel.setLight(&_light);
    }
    setPanel(&_panel);
  }
};

static Display lcd;
static LGFX_Sprite canvas(&lcd);  // tüm kare burada çizilir, ekrana tek seferde basılır

// ---- Protokol ---------------------------------------------------------------
static const BLEUUID SERVICE_UUID("7a1e0001-5f3c-4b8e-9d2a-0c0f0a0b0001");
static const BLEUUID NAV_CHAR_UUID("7a1e0002-5f3c-4b8e-9d2a-0c0f0a0b0001");
static const BLEUUID BUTTON_CHAR_UUID("7a1e0003-5f3c-4b8e-9d2a-0c0f0a0b0001");

enum : uint8_t {
  MSG_NAV = 0x01,
  MSG_HAPTIC = 0x02,
  MSG_IDLE = 0x03,
  MSG_GUIDE = 0x07,
  MSG_HEADING = 0x08,
  MSG_ROUTE_BEGIN = 0x09,
  MSG_ROUTE_DATA = 0x0A,
  MSG_POSE = 0x0B,
  MSG_THEME = 0x0C,
};
static const int MAX_ROUTE = 320;
static const float ROUTE_UNIT = 0.25f;  // rota ve konum birimi: metre
enum : uint8_t { THEME_DUSK = 0, THEME_NIGHT = 1, THEME_DAY = 2 };
enum : uint8_t {
  TURN_NONE = 0,
  TURN_STRAIGHT,
  TURN_SLIGHT_LEFT,
  TURN_LEFT,
  TURN_SHARP_LEFT,
  TURN_SLIGHT_RIGHT,
  TURN_RIGHT,
  TURN_SHARP_RIGHT,
  TURN_UTURN,
  TURN_ARRIVE,
};
enum : uint8_t { HAPTIC_LEFT = 1, HAPTIC_RIGHT = 2, HAPTIC_ARRIVED = 3 };
enum : uint8_t { BTN_SKIP = 2, BTN_PAUSE = 3 };

struct State {
  bool idle = false;
  bool hasNav = false;
  uint16_t navDistance = 0;
  uint8_t haptic = 0;
  uint32_t hapticSeq = 0;
  uint16_t heading = 0;
  bool hasGuide = false;
  uint8_t turn = TURN_NONE;
  uint16_t guideDistance = 0;
  uint8_t theme = THEME_DAY;
  uint8_t poseOrigin = 0;
  int16_t poseX = 0, poseZ = 0;
  uint32_t poseSeq = 0;
};

// Rota alımı (BLE görevi). Tamamlanınca readyRoute'a kopyalanır, loop() sahneyi kurar.
struct RouteBuf {
  uint8_t origin = 0;
  uint16_t count = 0;
  int16_t stopX = 0, stopZ = 0;
  int16_t x[MAX_ROUTE], z[MAX_ROUTE];
};
static RouteBuf rxRoute, readyRoute;
static uint16_t rxRouteGot = 0;
static volatile bool routeReady = false;

// BLE görevi yazar, loop() okur.
static State shared;
static portMUX_TYPE stateMux = portMUX_INITIALIZER_UNLOCKED;
static volatile bool connected = false;

static BLECharacteristic navChar;
static BLECharacteristic buttonChar;

static inline uint16_t rdU16(const uint8_t* p) { return (uint16_t)(p[0] | (p[1] << 8)); }
static inline int16_t rdI16(const uint8_t* p) { return (int16_t)rdU16(p); }

static void onNavWrite(BLECharacteristic& chr, const BLEConnInfo&) {
  size_t len = 0;
  const uint8_t* d = chr.getValue(&len);
  if (d == nullptr || len < 1) return;

  switch (d[0]) {
    case MSG_ROUTE_BEGIN:
      if (len >= 8) {
        rxRoute.origin = d[1];
        rxRoute.count = rdU16(d + 2) > MAX_ROUTE ? MAX_ROUTE : rdU16(d + 2);
        rxRoute.stopX = rdI16(d + 4);
        rxRoute.stopZ = rdI16(d + 6);
        rxRouteGot = 0;
      }
      return;
    case MSG_ROUTE_DATA:
      if (len >= 4 && d[1] == rxRoute.origin && rxRoute.count > 0) {
        const uint16_t start = rdU16(d + 2);
        const size_t n = (len - 4) / 4;
        for (size_t i = 0; i < n && start + i < rxRoute.count; i++) {
          rxRoute.x[start + i] = rdI16(d + 4 + i * 4);
          rxRoute.z[start + i] = rdI16(d + 6 + i * 4);
          rxRouteGot++;
        }
        if (rxRouteGot >= rxRoute.count && !routeReady) {
          readyRoute = rxRoute;
          routeReady = true;
          rxRoute.count = 0;
        }
      }
      return;
  }

  portENTER_CRITICAL(&stateMux);
  switch (d[0]) {
    case MSG_NAV:
      if (len >= 5) {
        shared.navDistance = rdU16(d + 3);
        shared.hasNav = true;
        shared.idle = false;
      }
      break;
    case MSG_HAPTIC:
      if (len >= 2) {
        shared.haptic = d[1];
        shared.hapticSeq++;
        shared.idle = false;
      }
      break;
    case MSG_IDLE:
      shared.idle = true;
      shared.hasNav = false;
      shared.hasGuide = false;
      break;
    case MSG_GUIDE:
      if (len >= 4) {
        shared.turn = d[1];
        shared.guideDistance = rdU16(d + 2);
        shared.hasGuide = d[1] != TURN_NONE;
      }
      break;
    case MSG_HEADING:
      if (len >= 3) shared.heading = rdU16(d + 1) % 360;
      break;
    case MSG_POSE:
      if (len >= 6) {
        shared.poseOrigin = d[1];
        shared.poseX = rdI16(d + 2);
        shared.poseZ = rdI16(d + 4);
        shared.poseSeq++;
        shared.idle = false;
      }
      break;
    case MSG_THEME:
      if (len >= 2 && d[1] <= THEME_DAY) shared.theme = d[1];
      break;
  }
  portEXIT_CRITICAL(&stateMux);
}

static void resetState() {
  portENTER_CRITICAL(&stateMux);
  shared.hasNav = false;
  shared.hasGuide = false;
  shared.idle = false;
  portEXIT_CRITICAL(&stateMux);
}

static bool setupBle() {
  char name[16];
  snprintf(name, sizeof(name), "ROVIA-%04X", (unsigned)((ESP.getEfuseMac() >> 32) & 0xFFFF));

  if (!BLE.begin(name)) return false;
  BLE.setMTU(185);

  BLEServer server = BLE.createServer();
  if (!server) return false;
  server.onConnect([](BLEServer, const BLEConnInfo&) { connected = true; });
  server.onDisconnect([](BLEServer, const BLEConnInfo&, uint8_t) {
    connected = false;
    resetState();
    BLE.startAdvertising();
  });

  BLEService service = server.createService(SERVICE_UUID);
  if (!service) return false;
  navChar = service.createCharacteristic(NAV_CHAR_UUID, BLEProperty::Write | BLEProperty::WriteNR,
                                         BLEPermission::WriteOpen);
  buttonChar = service.createCharacteristic(BUTTON_CHAR_UUID, BLEProperty::Notify, BLEPermission::None);
  if (!navChar || !buttonChar) return false;
  navChar.onWrite(onNavWrite);
  if (!server.start()) return false;

  // 128 bit servis UUID'si reklam paketinde, cihaz adı tarama yanıtında.
  BLEAdvertising adv = BLE.getAdvertising();
  adv.addServiceUUID(SERVICE_UUID);
  adv.setName(name);
  adv.setScanResponse(true);
  return (bool)adv.start();
}

// ---- Düğme: kısa basış = geç, uzun basış = duraklat/devam ------------------
static void pollButton() {
  static bool wasDown = false;
  static uint32_t downAt = 0;
  const bool down = digitalRead(PIN_BUTTON) == LOW;
  const uint32_t now = millis();

  if (down && !wasDown) downAt = now;
  if (!down && wasDown) {
    const uint32_t held = now - downAt;
    if (held > 30 && connected && buttonChar) {
      const uint8_t code = held >= 700 ? BTN_PAUSE : BTN_SKIP;
      buttonChar.notify(&code, 1);
    }
  }
  wasDown = down;
}

// ---- Çizim -------------------------------------------------------------------
static const int CX = 120;
static const int CY = 120;

static const uint32_t C_BG = 0x10141AU;
static const uint32_t C_RING = 0x2A323CU;
static const uint32_t C_TEXT = 0xFFFFFFU;
static const uint32_t C_MUTED = 0x8A96A3U;
static const uint32_t C_INK = 0x1F2328U;
static const uint32_t C_NEXT = 0xE5402EU;   // sıradaki durak
static const uint32_t C_STOP = 0x5F6B78U;   // sonraki duraklar
static const uint32_t C_USER = 0x1A73E8U;   // kullanıcı noktası (rota çizgisiyle aynı mavi)
static const uint32_t C_ACCENT = 0xFF5A36U;
static const uint32_t C_OK = 0x35C46AU;

static uint32_t flashSeq = 0;
static uint32_t flashUntil = 0;
static uint8_t flashKind = 0;

static void formatDistance(char* out, size_t size, float m) {
  if (m < 1000) snprintf(out, size, "%d m", (int)lroundf(m));
  else snprintf(out, size, "%.1f km", m / 1000.0f);
}

static void drawMessage(const char* title, const char* sub) {
  canvas.fillScreen(C_BG);
  canvas.drawCircle(CX, CY, 118, C_RING);
  canvas.setTextDatum(textdatum_t::middle_center);
  canvas.setFont(&fonts::Font4);
  canvas.setTextColor(C_TEXT);
  canvas.drawString(title, CX, CY - 12);
  canvas.setFont(&fonts::Font2);
  canvas.setTextColor(C_MUTED);
  canvas.drawString(sub, CX, CY + 18);
}

// Manevra simgesi: (cx, cy) merkezli ~36 px'lik ok. Düz gövde aşağıdan gelir, uç dönüş yönüne bakar.
static void drawTurnIcon(int cx, int cy, uint8_t turn, uint32_t color) {
  if (turn == TURN_ARRIVE) {
    canvas.fillCircle(cx, cy, 11, color);
    canvas.fillCircle(cx, cy, 6, C_NEXT);
    return;
  }
  float ang;  // ucun yönü, derece; 0 yukarı, pozitif sağa
  switch (turn) {
    case TURN_SLIGHT_LEFT: ang = -45; break;
    case TURN_LEFT: ang = -90; break;
    case TURN_SHARP_LEFT: ang = -135; break;
    case TURN_SLIGHT_RIGHT: ang = 45; break;
    case TURN_RIGHT: ang = 90; break;
    case TURN_SHARP_RIGHT: ang = 135; break;
    case TURN_UTURN: ang = 180; break;
    default: ang = 0; break;
  }
  const int bx = cx, by = cy + 16;            // gövdenin altı
  const int jx = cx, jy = ang == 0 ? cy - 4 : cy + 2;  // dönüş noktası
  canvas.fillRect(bx - 3, jy, 7, by - jy, color);
  const float r = ang * DEG_TO_RAD;
  const float dx = sinf(r), dy = -cosf(r);
  const int len = ang == 0 ? 0 : (turn == TURN_UTURN ? 10 : 12);
  const int tx = jx + (int)lroundf(dx * len), ty = jy + (int)lroundf(dy * len);
  if (len > 0) {
    if (turn == TURN_UTURN) {
      canvas.fillRect(jx - 12, jy - 3, 15, 7, color);
      canvas.fillRect(jx - 12, jy, 7, 10, color);
    } else {
      canvas.drawWideLine(jx, jy, tx, ty, 3.5f, color);
    }
  }
  // Ok ucu (üçgen), (tx, ty)'den dışarı doğru.
  const float hx = turn == TURN_UTURN ? 0 : dx, hy = turn == TURN_UTURN ? 1 : dy;
  const int ox = turn == TURN_UTURN ? jx - 9 : tx, oy = turn == TURN_UTURN ? jy + 10 : ty;
  const float px = -hy, py = hx;  // dik
  canvas.fillTriangle(ox + (int)lroundf(hx * 12), oy + (int)lroundf(hy * 12),
                      ox + (int)lroundf(px * 9), oy + (int)lroundf(py * 9),
                      ox - (int)lroundf(px * 9), oy - (int)lroundf(py * 9), color);
}

static void drawHud(const State& s) {
  char text[16];
  canvas.setTextDatum(textdatum_t::middle_center);

  // Üst bant: sıradaki manevra.
  if (s.hasGuide) {
    canvas.fillRoundRect(52, 14, 136, 52, 18, C_INK);
    drawTurnIcon(84, 40, s.turn, C_TEXT);
    formatDistance(text, sizeof(text), (float)s.guideDistance);
    canvas.setFont(&fonts::Font4);
    canvas.setTextColor(C_TEXT);
    canvas.drawString(text, 142, 41);
  }

  // Alt hap: durağa kalan mesafe.
  if (s.hasNav) {
    formatDistance(text, sizeof(text), (float)s.navDistance);
    canvas.setFont(&fonts::Font2);
    const int w = canvas.textWidth(text) + 34;
    canvas.fillRoundRect(CX - w / 2, 196, w, 24, 12, C_INK);
    canvas.fillCircle(CX - w / 2 + 12, 208, 4, C_NEXT);
    canvas.setTextColor(C_TEXT);
    canvas.drawString(text, CX + 6, 208);
  }
}

// ---- Harita ------------------------------------------------------------------
// Kartın kendi harita görünümü yok; harita ayrıca eklenecek. Telefonun yolladığı son rota
// (`route`, 0,25 m birim, x doğu z kuzey; durak `stopX/stopZ`) ve konum (`State.poseX/poseZ`)
// burada hazır. Harita düzlemi: docs/ble-protocol.md.
static RouteBuf route;
static bool hasRoute = false;

// Yeni rota tam geldiyse al.
static void takeRoute() {
  if (!routeReady) return;
  route = readyRoute;
  hasRoute = route.count > 0;
  routeReady = false;
  Serial.printf("[rovia] rota %u nokta\n", (unsigned)route.count);
}

// Harita buraya çizilecek (240×240 canvas, kullanıcı ekranın ortasında). Şimdilik düz zemin.
static void drawMap(const State& s, uint32_t now) {
  (void)s;
  (void)now;
  canvas.fillScreen(C_BG);
  canvas.drawCircle(CX, CY, 118, C_RING);
}

static void drawNavFrame(const State& s, uint32_t now) {
  drawMap(s, now);

  // Kullanıcı: ortada yukarı bakan mavi navigasyon oku (beyaz kenarlı).
  const int ux = CX, uy = CY + 10;
  canvas.fillTriangle(ux, uy - 15, ux - 12, uy + 11, ux + 12, uy + 11, C_TEXT);
  canvas.fillTriangle(ux, uy - 11, ux - 9, uy + 8, ux + 9, uy + 8, C_USER);
  canvas.fillTriangle(ux, uy + 3, ux - 9, uy + 9, ux + 9, uy + 9, C_TEXT);

  drawHud(s);
}

static void drawFlash(uint8_t kind) {
  // LovyanGFX yay açıları: 0° saat 3 yönü, saat yönünde artar.
  if (kind == HAPTIC_ARRIVED) canvas.fillArc(CX, CY, 119, 108, 0, 360, C_OK);
  else if (kind == HAPTIC_LEFT) canvas.fillArc(CX, CY, 119, 108, 90, 270, C_ACCENT);
  else if (kind == HAPTIC_RIGHT) canvas.fillArc(CX, CY, 119, 108, 270, 450, C_ACCENT);
}

// Saniyede bir durum satırı (seri port, 115200).
static void logState() {
  static uint32_t last = 0;
  const uint32_t now = millis();
  if (now - last < 1000) return;
  last = now;
  Serial.printf("[rovia] conn=%d route=%u pose=%lu psram=%lu\n", (int)connected,
                hasRoute ? (unsigned)route.count : 0u, (unsigned long)shared.poseSeq,
                (unsigned long)ESP.getFreePsram());
}

static void halt(const char* why) {
  Serial.printf("[rovia] HATA: %s\n", why);
  lcd.fillScreen(TFT_BLACK);
  lcd.setTextDatum(textdatum_t::middle_center);
  lcd.setFont(&fonts::Font4);
  lcd.setTextColor(TFT_RED);
  lcd.drawString(why, CX, CY);
  while (true) delay(1000);
}

void setup() {
  Serial.begin(115200);
  Serial.printf("[rovia] basladi, psram=%lu\n", (unsigned long)ESP.getPsramSize());
  pinMode(PIN_BUTTON, INPUT_PULLUP);

  lcd.init();
  lcd.setRotation(0);
  lcd.setBrightness(200);

  // 240x240x16 bit = 115 KB, PSRAM'de.
  canvas.setPsram(true);
  canvas.setColorDepth(16);
  if (!canvas.createSprite(240, 240)) halt("Bellek yok");

  if (!setupBle()) halt("BLE hata");
}

void loop() {
  static uint32_t lastFrame = 0;
  static bool wasIdle = false;
  static bool dirty = true;

  pollButton();
  logState();
  takeRoute();

  const uint32_t now = millis();
  if (now - lastFrame < 50) {
    delay(2);
    return;
  }
  lastFrame = now;

  State s;
  portENTER_CRITICAL(&stateMux);
  s = shared;
  portEXIT_CRITICAL(&stateMux);

  const bool idle = connected && s.idle;
  if (idle != wasIdle) {
    lcd.setBrightness(idle ? 0 : 200);
    wasIdle = idle;
    dirty = true;
  }
  if (idle) return;

  if (s.hapticSeq != flashSeq) {
    flashSeq = s.hapticSeq;
    flashKind = s.haptic;
    flashUntil = now + 900;
    dirty = true;
  }
  const bool flashing = (int32_t)(flashUntil - now) > 0;

  // 4 Hz'de tazele; uyarı gelince hemen.
  static uint32_t lastPush = 0;
  static bool wasFlashing = false;
  if (!dirty && !flashing && !wasFlashing && now - lastPush < 250) return;
  wasFlashing = flashing;
  dirty = false;
  lastPush = now;

  if (!connected) {
    hasRoute = false;
    drawMessage("ROVIA", "Telefon bekleniyor");
  } else if (!s.hasNav && !s.hasGuide) {
    drawMessage("ROVIA", "Rota bekleniyor");
  } else {
    drawNavFrame(s, now);
  }
  if (connected && flashing) drawFlash(flashKind);

  canvas.pushSprite(0, 0);
}
