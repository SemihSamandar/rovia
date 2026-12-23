// Pusula firmware: offline Istanbul walk on the Waveshare 1.28" round LCD.
// Linked to the Rovia phone app over Bluetooth LE: Rovia's GATT service and
// binary messages (rovia/docs/ble-protocol.md v0.5, plus 0x0D View).
#include <Arduino.h>
#include <BLE.h>
#include <Wire.h>
#include <Preferences.h>
#include "driver/spi_master.h"
#include "esp_lcd_panel_io.h"
#include "esp_lcd_io_spi.h"
#include "esp_psram.h"
// From esp_private/esp_psram_extram.h, whose other declarations clash with Arduino.
extern "C" esp_err_t esp_psram_extram_add_to_heap_allocator(void);
#include "esp_private/startup_internal.h"
// PSRAM has to start while only core 0 runs: esp_psram_init() turns the cache off,
// and in setup() the other core may then fetch code from flash and panic (cache
// error, or the interrupt watchdog). The Arduino libraries here do not start it
// themselves (no CONFIG_SPIRAM_BOOT_INIT), so it is done in the core init stage,
// where the second core waits in IRAM. panel::beginFront() adds it to the heap.
ESP_SYSTEM_INIT_FN(pusula_psram,CORE,BIT(0),99){
  if(!esp_psram_is_initialized())esp_psram_init();
  return ESP_OK;
}
#include "esp_cache.h"
#include "esp_heap_caps.h"
#include "atlas.h"
#include "captions.h"
#include "overlay.h"
#include "turn.h"
#include "link.h"
static city::Raster<240> device;
extern "C" const unsigned char maket_data[],yapi_data[];
#include "step.h"
#include "keys.h"
#include "audio.h"
#include "maket.h"
#include "birth.h"

namespace panel {
constexpr int dc=8, cs=9, clk=10, mosi=11;
#if SEYIR_TOUCH_BOARD
constexpr int rst=14, bl=2;
#else
constexpr int rst=12, bl=40;
#endif
// SPI clock for the GC9A01A. 80 MHz is what the panel and the ESP32-S3 GPSPI
// support here; drop to 40000000 if the image ever shows noise.
constexpr unsigned clockHz=80000000;
constexpr size_t chunk=240*64*2;  // below the 32 KB GPSPI DMA transaction limit
esp_lcd_panel_io_handle_t io=nullptr;
SemaphoreHandle_t flushed=nullptr;
bool IRAM_ATTR onFlushed(esp_lcd_panel_io_handle_t,esp_lcd_panel_io_event_data_t*,void*){
  BaseType_t woken=pdFALSE;
  xSemaphoreGiveFromISR(flushed,&woken);
  return woken==pdTRUE;
}
void cmd(uint8_t reg, std::initializer_list<uint8_t> args={}){
  esp_lcd_panel_io_tx_param(io,reg,args.size()?args.begin():nullptr,args.size());
}
// Front buffer in the on-chip 2 MB PSRAM (ESP32-S3R2). DMA sends it to the panel
// while both cores already draw the next frame into device.pixels.
uint16_t* front=nullptr;
constexpr bool useFront=false;
void measureCircle();
bool beginFront(){
  if(!esp_psram_is_initialized()&&esp_psram_init()!=ESP_OK)return false;
  if(esp_psram_extram_add_to_heap_allocator()!=ESP_OK)return false;
  // With Bluetooth on, the depth buffer lives in PSRAM. The panel DMA then reads
  // straight from device.pixels (internal RAM): DMA from PSRAM while both cores
  // also use PSRAM underflows and stalls the SPI queue.
  if(!useFront)return false;
  auto* buf=static_cast<uint16_t*>(heap_caps_aligned_alloc(64,sizeof(device.pixels),MALLOC_CAP_SPIRAM));
  if(!buf)return false;
  for(int i=0;i<240*240;i++)buf[i]=uint16_t(i*40503u>>3);
  for(int i=0;i<240*240;i++)if(buf[i]!=uint16_t(i*40503u>>3)){heap_caps_free(buf);return false;}
  std::fill(buf,buf+240*240,0);
  front=buf;measureCircle();return true;
}
// The panel wants big-endian RGB565.
inline void swapRows(const uint16_t* src,uint16_t* dst,int y0,int y1){
  auto s=reinterpret_cast<const uint32_t*>(src+y0*240);
  auto d=reinterpret_cast<uint32_t*>(dst+y0*240);
  for(int i=0,n=(y1-y0)*120;i<n;i++){uint32_t v=s[i];d[i]=((v&0xff00ff00u)>>8)|((v&0x00ff00ffu)<<8);}
}
// Pixel pairs [first,last) per row that lie on the round 240 px glass. The
// corners are never visible, so the copy to PSRAM skips them.
uint8_t visible[240][2];
void measureCircle(){
  for(int y=0;y<240;y++){
    float dy=y+.5f-120,half=sqrtf(fmaxf(0,120.f*120-dy*dy))+1;
    int a=std::max(0,int(120-half))/2,b=std::min(240,int(ceilf(120+half))+1)/2;
    visible[y][0]=a;visible[y][1]=b;
  }
}
inline void copyVisible(int y0,int y1){
  uint16_t* dst=front?front:device.pixels;  // without a front buffer: swap in place
  for(int y=y0;y<y1;y++){
    auto s=reinterpret_cast<const uint32_t*>(device.pixels+y*240);
    auto d=reinterpret_cast<uint32_t*>(dst+y*240);
    for(int i=visible[y][0];i<visible[y][1];i++){uint32_t v=s[i];d[i]=((v&0xff00ff00u)>>8)|((v&0x00ff00ffu)<<8);}
  }
}
// Wait for the previous frame's DMA. Returns at once when drawing was slower.
void ready(){xSemaphoreTake(flushed,portMAX_DELAY);}
// Start sending. With a front buffer this returns right away; the caller has
// already copied the frame with swapRows. Without one, swap in place and wait.
void send(){
  if(front){
    esp_cache_msync(front,sizeof(device.pixels),ESP_CACHE_MSYNC_FLAG_DIR_C2M);
    esp_lcd_panel_io_tx_color(io,0x2C,front,sizeof(device.pixels));
  }else{
    // Caller already swapped the visible pixels with copyVisible.
    esp_lcd_panel_io_tx_color(io,0x2C,device.pixels,sizeof(device.pixels));
    xSemaphoreTake(flushed,portMAX_DELAY);xSemaphoreGive(flushed);
  }
}
void present(){ready();if(front)swapRows(device.pixels,front,0,240);else swapRows(device.pixels,device.pixels,0,240);send();}
// Screen orientation, fixed (GC9A01 memory access control, BGR panel). In the
// Pusula case the USB socket is on the left and the name is below the screen:
// 0xA8 puts the bottom of the picture toward the name. 0x08 = bottom toward the
// USB socket, 0x68 = bottom away from the name, 0xC8 = bottom away from the socket.
constexpr uint8_t screenTurn=0xA8;
void begin(){
  bool async=beginFront();
  measureCircle();
  for(int pin:{rst,bl})pinMode(pin,OUTPUT);
  digitalWrite(bl,LOW);
  spi_bus_config_t buscfg={};
  buscfg.sclk_io_num=clk;buscfg.mosi_io_num=mosi;buscfg.miso_io_num=-1;
  buscfg.quadwp_io_num=-1;buscfg.quadhd_io_num=-1;buscfg.max_transfer_sz=chunk;
  ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST,&buscfg,SPI_DMA_CH_AUTO));
  flushed=xSemaphoreCreateBinary();
  esp_lcd_panel_io_spi_config_t cfg={};
  cfg.cs_gpio_num=gpio_num_t(cs);cfg.dc_gpio_num=gpio_num_t(dc);
  cfg.spi_mode=0;cfg.pclk_hz=clockHz;cfg.trans_queue_depth=8;
  cfg.on_color_trans_done=onFlushed;cfg.lcd_cmd_bits=8;cfg.lcd_param_bits=8;
  cfg.flags.psram_dma_direct=async;
  ESP_ERROR_CHECK(esp_lcd_new_panel_io_spi(esp_lcd_spi_bus_handle_t(SPI2_HOST),&cfg,&io));
  digitalWrite(rst,HIGH);delay(10);digitalWrite(rst,LOW);delay(20);digitalWrite(rst,HIGH);delay(125);
  // GC9A01A power, timing, gamma and color registers, RGB565 input.
  cmd(0xef);cmd(0xeb,{0x14});cmd(0xfe);cmd(0xef);cmd(0xeb,{0x14});
  cmd(0x84,{0x40});cmd(0x85,{0xff});cmd(0x86,{0xff});cmd(0x87,{0xff});
  cmd(0x88,{0x0a});cmd(0x89,{0x21});cmd(0x8a,{0x00});cmd(0x8b,{0x80});
  cmd(0x8c,{0x01});cmd(0x8d,{0x01});cmd(0x8e,{0xff});cmd(0x8f,{0xff});
  cmd(0xb6,{0x00,0x20});cmd(0x36,{screenTurn});cmd(0x3a,{0x05});
  cmd(0x90,{0x08,0x08,0x08,0x08});cmd(0xbd,{0x06});cmd(0xbc,{0x00});
  cmd(0xff,{0x60,0x01,0x04});cmd(0xc3,{0x13});cmd(0xc4,{0x13});cmd(0xc9,{0x22});
  cmd(0xbe,{0x11});cmd(0xe1,{0x10,0x0e});cmd(0xdf,{0x21,0x0c,0x02});
  for(int reg:{0xf0,0xf2})cmd(reg,{0x45,0x09,0x08,0x08,0x26,0x2a});
  for(int reg:{0xf1,0xf3})cmd(reg,{0x43,0x70,0x72,0x36,0x37,0x6f});
  cmd(0xed,{0x1b,0x0b});cmd(0xae,{0x77});cmd(0xcd,{0x63});
  cmd(0x70,{0x07,0x07,0x04,0x0e,0x0f,0x09,0x07,0x08,0x03});cmd(0xe8,{0x34});
  cmd(0x62,{0x18,0x0d,0x71,0xed,0x70,0x70,0x18,0x0f,0x71,0xef,0x70,0x70});
  cmd(0x63,{0x18,0x11,0x71,0xf1,0x70,0x70,0x18,0x13,0x71,0xf3,0x70,0x70});
  cmd(0x64,{0x28,0x29,0xf1,0x01,0xf1,0x00,0x07});
  cmd(0x66,{0x3c,0x00,0xcd,0x67,0x45,0x45,0x10,0x00,0x00,0x00});
  cmd(0x67,{0x00,0x3c,0x00,0x00,0x00,0x01,0x54,0x10,0x32,0x98});
  cmd(0x74,{0x10,0x85,0x80,0x00,0x00,0x4e,0x00});cmd(0x98,{0x3e,0x07});
  cmd(0x21);cmd(0x11);delay(125);cmd(0x29);delay(25);
  // Full-screen window, set once. Each 0x2C (RAMWR) restarts at its corner.
  cmd(0x2A,{0,0,0,239});cmd(0x2B,{0,0,0,239});
  xSemaphoreGive(flushed);
  present();digitalWrite(bl,HIGH);
}
}
namespace motion {
using Vec=city::V;
uint8_t addr=0;
uint32_t movedAt=0;   // last time the card was turned or shaken
Vec gravity,ref,bias;
float roll=0,pitch=0;
StepDetector detector;
bool stepped=false;
bool put(uint8_t reg,uint8_t val){
  Wire.beginTransmission(addr);Wire.write(reg);Wire.write(val);
  return Wire.endTransmission()==0;
}
bool get(uint8_t reg,uint8_t* data,size_t len){
  Wire.beginTransmission(addr);Wire.write(reg);
  if(Wire.endTransmission(false)!=0||Wire.requestFrom(addr,len)!=len)return false;
  for(size_t i=0;i<len;i++)data[i]=Wire.read();
  return true;
}
Vec add(Vec a,Vec b){return Vec(a.x+b.x,a.y+b.y,a.z+b.z);}
Vec mul(Vec a,float f){return Vec(a.x*f,a.y*f,a.z*f);}
float dot(Vec a,Vec b){return a.x*b.x+a.y*b.y+a.z*b.z;}
Vec unit(Vec a){return mul(a,1.0f/sqrtf(fmaxf(dot(a,a),1.0e-9f)));}
Vec cross(Vec a,Vec b){return Vec(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);}
bool sample(Vec& a,Vec& w){
  uint8_t b[12];
  if(!get(0x35,b,sizeof b))return false;
  auto wordAt=[&](int i){return int16_t(b[i]|(b[i+1]<<8));};
  a=mul(Vec(wordAt(0),wordAt(2),wordAt(4)),1.0f/8192);
  w=mul(Vec(wordAt(6),wordAt(8),wordAt(10)),0.01745329252f/128);
  return true;
}
bool calibrate(){
  Vec sum,spin,a,w;
  for(int i=0;i<48;i++){
    if(!sample(a,w))return false;
    sum=add(sum,a);spin=add(spin,w);delay(9);
  }
  if(dot(sum,sum)<32*32)return false;
  ref=gravity=unit(sum);bias=mul(spin,1.0f/48);roll=pitch=0;
  return true;
}
bool begin(){
  if(!Wire.begin(6,7,400000))return false;
  for(uint8_t candidate:{0x6a,0x6b}){
    addr=candidate;
    uint8_t who=0;
    if(!get(0,&who,1)||who!=5)continue;
    // Auto-increment, little endian. 4 g, 256 dps, 117.5 Hz.
    if(!put(8,0)||!put(2,0x40)||!put(3,0x16)||!put(4,0x46)||!put(8,3))continue;
    delay(160);
    if(calibrate())return true;
  }
  addr=0;return false;
}
void update(float dt){
  stepped=false;
  if(!addr)return;
  Vec a,w;
  if(!sample(a,w)){roll*=0.9f;pitch*=0.9f;return;}
  w=add(w,mul(bias,-1));
  Vec pred=unit(add(gravity,mul(cross(gravity,w),dt)));
  // Compared with their own recent average: a gyro offset measured while the card
  // was in the hand at power-on must not look like movement for ever.
  static Vec calm,calmSpin;
  Vec swing=add(w,mul(calmSpin,-1));calmSpin=add(calmSpin,mul(swing,fminf(1,dt*2)));
  Vec jolt=add(a,mul(calm,-1));calm=add(calm,mul(jolt,fminf(1,dt*2)));
  if(dot(swing,swing)>.12f*.12f||dot(jolt,jolt)>.05f*.05f)movedAt=millis();
  float mag=dot(a,a),alpha=(mag>0.70f&&mag<1.36f)?dt/(0.24f+dt):0;
  stepped=detector.update(sqrtf(mag),dt,millis());
  gravity=unit(add(mul(pred,1-alpha),mul(unit(a),alpha)));
  // Only the direction of gravity adjusts the camera. No yaw integration.
  Vec helper=fabsf(ref.x)<0.93f?Vec(1,0,0):Vec(0,0,1);
  Vec right=unit(add(helper,mul(ref,-dot(ref,helper))));
  Vec up=cross(ref,right);
  float gain=dt/(0.070f+dt);
  roll+=gain*(constrain(dot(gravity,right)*2.366f,-1.0f,1.0f)-roll);
  pitch+=gain*(constrain(dot(gravity,up)*2.366f,-1.0f,1.0f)-pitch);
}
}
// Second core. Loop runs on core 1; this task takes half of each frame on core 0.
namespace worker {
TaskHandle_t task=nullptr,owner=nullptr;
void (*job)()=nullptr;
uint32_t busy=0;
void run(void*){
  for(;;){
    ulTaskNotifyTake(pdTRUE,portMAX_DELAY);
    uint32_t t=micros();job();busy=micros()-t;
    xTaskNotifyGive(owner);
  }
}
void begin(){
  owner=xTaskGetCurrentTaskHandle();
  xTaskCreatePinnedToCore(run,"render0",6144,nullptr,3,&task,0);
}
void start(void (*fn)()){job=fn;xTaskNotifyGive(task);}
void wait(){ulTaskNotifyTake(pdTRUE,portMAX_DELAY);}
}
static float pos=0,tempo=108,sceneTime=0,goal=0;
static bool paused=false,measured=false;
static int theme=0,zoomIndex=0,dir=1;
static uint32_t lastFrame=0;
static int split=120;  // first row of the bottom band, moved to balance the cores
static uint32_t prof[3]={0};  // ms per frame: draw, smooth+overlays, display
static bool grabNext=false;
// ---- Rovia link -------------------------------------------------------------
// source: demo = the device walks by itself; phone = position comes from Rovia.
enum Source {demoWalk,phoneWalk};
static Source source=demoWalk;
static volatile bool linked=false;
static uint32_t lastFix=0,arrivedAt=0,holdUntil=0,lastStatus=0;
static int arrivedStop=-1;      // label of the stop (0-5) or -1 when unnamed
static bool arrivedShow=false;
static uint8_t announced=0;   // bit i: stop i already announced on this walk
static bool hold=false;       // demo walk waits at a stop while Rovia narrates
static float offRoute=0,lastFps=0;
static int flashSide=0;static uint32_t flashAt=0;  // turn alert (Haptic): edge glow
static const char* const stopNames[]={"Ayasofya","Gülhane Parkı","Sirkeci Garı","Yeni Cami","Galata Köprüsü","Galata Kulesi"};
// One event line to the phone (if linked) and to USB serial as "EV tx ...".
static void emit(const char* fmt,...){
  char buf[640];
  va_list ap;va_start(ap,fmt);int n=vsnprintf(buf,sizeof buf-2,fmt,ap);va_end(ap);
  if(n<0)return;
  n=std::min(n,int(sizeof buf)-2);
  Serial.print("EV tx ");Serial.println(buf);
}
// One map (maket.h) with three framings; BOOT, double press, goes round them.
enum View{walkView,portraitView,planView,viewCount};
static bool storyOn=false;static uint32_t storyAt=0;   // Rovia reads the story on the phone (0x15)
static const char* viewName(){return zoomIndex==planView?"genel":zoomIndex==portraitView?"yakin":"yuruyus";}
// A word on the screen after a button press.
static const char* note=nullptr;static uint32_t noteAt=0;
static void say(const char* s){note=s;noteAt=millis();}
static void sendHello(){
  char list[520];int n=0;
  for(int i=0;i<6;i++){
    city::V p=city::sample(city::stops[i]);
    double lat,lon;rovia::toGeo(p.x,p.y,lat,lon);
    n+=snprintf(list+n,sizeof list-n,"%s{\"i\":%d,\"ad\":\"%s\",\"m\":%.0f,\"lat\":%.6f,\"lon\":%.6f}",
      i?",":"",i,stopNames[i],city::stops[i],lat,lon);
  }
  emit("{\"t\":\"hello\",\"dev\":\"Pusula\",\"fw\":\"seyir-ble-1\",\"len\":%.0f,\"stops\":[%s]}",city::length,list);
}
static void sendStatus(float fps){
  int z=city::zone(pos),next=-1;
  for(int i=0;i<6;i++)if(city::stops[i]>pos+1){next=i;break;}
  emit("{\"t\":\"status\",\"m\":%.1f,\"zone\":%d,\"next\":%d,\"toNext\":%.0f,\"src\":\"%s\",\"view\":\"%s\",\"hold\":%d,\"paused\":%d,\"fps\":%.1f,\"off\":%.0f}",
    pos,z,next,next>=0?city::stops[next]-pos:0.f,source==phoneWalk?"phone":"demo",viewName(),hold,paused,fps,offRoute);
}
static void showStop(int i);   // the portrait of pilot stop i, or of the stop walked to (-1)
// Announce stop i: its portrait on the round screen, event to Rovia, which reads the
// narration aloud. In the demo walk the device waits until Rovia says "go".
static void arrive(int i,const char* by){
  announced|=1<<i;arrivedStop=i;showStop(i);arrivedShow=true;arrivedAt=millis();
  emit("{\"t\":\"arrive\",\"i\":%d,\"ad\":\"%s\",\"m\":%.0f,\"by\":\"%s\"}",i,stopNames[i],pos,by);
  if(source==demoWalk){hold=true;holdUntil=millis()+(linked?90000:5000);}
}
// After a jump (first GPS fix, "jump", big GPS correction) stops already behind
// the new position count as visited, so nothing is announced while gliding there.
static void resync(float m){
  announced=0;
  for(int i=0;i<6;i++)if(city::stops[i]<m-12)announced|=1<<i;
}
static void watchStops(){
  static float last=0;
  bool forward=pos>last+.001f;last=pos;
  if(!forward||!city::pilot())return;   // announce only walking on; Rovia routes: the app decides
  for(int i=0;i<6;i++){
    float d=pos-city::stops[i];
    if(d<-40)announced&=~(1<<i);   // walked back before the stop: may announce again
    else if(!(announced>>i&1)&&d>-12&&d<45)arrive(i,"rota");
  }
}
static void restart(){pos=goal=dir>0?0:city::length;sceneTime=0;paused=false;announced=0;hold=false;}
static bool atEnd(){return dir>0?pos>=city::length:pos<=0;}
static void toggle(){if(atEnd())restart();else paused=!paused;}
static void nextScene(){
  int n=(city::zone(pos)+dir+6)%6;
  pos=goal=city::stops[n];sceneTime=0;paused=atEnd();
}
static void sensorMode(){
  if(!motion::addr){Serial.println("IMU offline");return;}
  measured=!measured;motion::detector=StepDetector();
  goal=pos;paused=false;
  Serial.println(measured?"QMI8658 step input":"Simulated steps");
}
static void queueOne(){
  goal=city::clamp(goal+dir*city::stride,0,city::length);
}
struct KeyEdge {uint32_t time;bool pressed;};
static volatile KeyEdge edges[16];
static volatile uint8_t head=0;
static uint8_t tail=0;
static void ARDUINO_ISR_ATTR onButton(){
  uint8_t k=head;
  edges[k].time=millis();
  edges[k].pressed=digitalRead(0)==LOW;
  head=(k+1)&15;
}
static void setView(int v){
  zoomIndex=v;
  say(v==planView?"Bütün rota":v==portraitView?"Yakından":"Yürüyüş");
  Serial.printf("View: %s\n",viewName());
}
// BOOT double press: walking -> the whole way -> the stop close up -> walking.
static void buttonMap(){setView(zoomIndex==walkView?planView:zoomIndex==planView?portraitView:walkView);}
namespace rv{void button(uint8_t code);}
static void handleAction(WalkButton::Action a){
  static const char* const names[]={"","pause","zoom","next","sensor"};
  if(a!=WalkButton::none)emit("{\"t\":\"button\",\"a\":\"%s\"}",names[a]);
  // Rovia: single press = pause/resume the story (3), long press = skip the stop (2).
  if(a==WalkButton::pause){
    rv::button(3);audio::hold(!audio::held);
    if(source==phoneWalk){static bool held=false;held=!held;say(held?"Anlatım durdu":"Anlatım sürüyor");}
  }
  if(a==WalkButton::next&&source==phoneWalk){rv::button(2);say("Sıradaki durak");return;}
  if(a==WalkButton::pause&&hold){hold=false;return;}
  switch(a){
    case WalkButton::pause:toggle();if(source!=phoneWalk)say(paused?"Durdu":"Devam");break;
    case WalkButton::zoom:buttonMap();break;
    case WalkButton::next:nextScene();break;
    case WalkButton::sensor:sensorMode();break;
    default:break;
  }
}
// Without a phone the card shows only its eyes (eyes.h, reel.h), never a map. They
// flow by on their own, quickly after the start-up film and then slower and slower.
// BOOT: a press brings the next one, a long press stops the flow on the one that
// shows, or lets it go on. Both are remembered over a restart.
// `standalone` is for development only: the USB key 'h' shows the demo map.
static bool standalone=false;
static float irisOpen=0;
static uint32_t linkAt=0;
namespace look {
namespace reel=city::reel;
constexpr uint32_t still=300000;                 // the eyes doze off after lying still this long
int place=0;                                     // in reel::row
int mood=reel::row[0],from=reel::row[0],hintKind=0;
bool automatic=true,unsaved=false;
uint32_t changedAt=0,usedAt=0,shownAt=0,sleptAt=0,wokeAt=0,flowFrom=0;
int flown=99;                                    // changes since the film
bool hinted=false,asleep=false,woken=false,doze=false;
bool isFlat(int m){return m>=reel::flat;}
bool isScene(int m){return !isFlat(m)&&city::eyes::scenic(m);}
void go(int p){place=(p+reel::rowCount)%reel::rowCount;from=mood;mood=reel::row[place];changedAt=millis();}
// How long the one that shows stays.
uint32_t stay(){
  static const uint16_t first[]={1100,1500,2100,2900,4000,5500};
  return flown<6?first[flown]:isScene(mood)?13000:isFlat(mood)?9000:8000;
}
// After the film: the flow, or the face it was stopped on.
void start(){
  const uint32_t now=millis();
  flowFrom=now;shownAt=now;asleep=woken=false;
  if(automatic){place=0;mood=from=reel::row[0];changedAt=now-2000;flown=0;usedAt=now;}
  else if(place){const int p=place;place=0;mood=reel::row[0];go(p);Serial.printf("Eyes: stopped on %d\n",place+1);}
  else{mood=from=reel::row[0];changedAt=now-2000;}
}
void flow(){
  if(!automatic||linked||asleep)return;
  const uint32_t shown=millis()-std::max(changedAt,flown?0u:shownAt);
  if(shown>=stay()){go(place+1);if(flown<99)flown++;Serial.printf("Eyes: flows to %d\n",place+1);}
}
void used(int kind){hintKind=kind;hinted=true;usedAt=millis();unsaved=true;}
void wake(){
  if(!asleep)return;
  asleep=false;woken=true;wokeAt=millis();from=city::eyes::sleepy;changedAt=wokeAt-(isFlat(mood)?0:200);
  Serial.println("Eyes: awake");
}
// A nap when the card has not been touched for a while. Scenes play on.
void rest(){
  const uint32_t now=millis(),since=std::max(motion::movedAt,std::max(usedAt,shownAt));
  if(!asleep&&motion::addr&&!linked&&!isScene(mood)&&(doze||now-since>still)&&now-changedAt>1000){
    asleep=true;doze=false;sleptAt=now;from=mood;changedAt=now;Serial.println("Eyes: asleep");
  }else if(asleep&&(linked||int32_t(motion::movedAt-sleptAt)>0))wake();
}
void next(){if(asleep)wake();go(place+1);flown=99;used(0);Serial.printf("Eyes: %d of %d\n",place+1,reel::rowCount);}
void toggle(){automatic=!automatic;changedAt=std::min(changedAt,millis());flown=99;used(automatic?1:2);Serial.printf("Eyes: flow %s\n",automatic?"on":"off");}
void load(){
  Preferences store;
  if(store.begin("akis",true)){place=store.getUChar("yer",0)%reel::rowCount;automatic=store.getBool("akar",true);store.end();}
  mood=from=reel::row[place];
}
// One flash write, two seconds after the last press.
void save(){
  if(!unsaved||millis()-usedAt<2000)return;
  unsaved=false;
  Preferences store;
  if(store.begin("akis",false)){store.putUChar("yer",uint8_t(place));store.putBool("akar",automatic);store.end();}
}
}
static bool filmRuns();static void filmSkip();
static void readButton(){
  static WalkButton key;
  static uint32_t last=0,start=0;
  static bool down=false;
  while(tail!=head){
    uint32_t t=edges[tail].time;bool active=edges[tail].pressed;
    tail=(tail+1)&15;
    if(t-last<25||active==down)continue;
    last=t;down=active;
    // A press counts for the screen it began on, so one that spans a connection does nothing odd.
    static bool eyesUp=false;
    const bool eyesNow=!linked&&!standalone;
    if(active){start=t;eyesUp=eyesNow;}
    else if(eyesUp!=eyesNow)continue;
    else if(!eyesNow)handleAction(key.release(t,t-start));
    else if(filmRuns()){if(t-start>=35)filmSkip();}
    else if(t-start>=750)look::toggle();
    else if(t-start>=35)look::next();
  }
  if(linked||standalone)handleAction(key.poll(millis()));
  else key.pending=false;
}
// Screenshot (tools/ekran.py reads it): the line "SEYIR-SHOT 240 240 <metre>
// RLE <bytes>", then the frame in runs of 3 bytes: count (1..255) and an
// RGB565 colour, little-endian. The USB serial port here moves only ~12 KB/s
// and the map is mostly flat colour, so runs make the shot several times smaller.
// Written only as fast as the USB buffer drains and given up after 20 s, so a
// slow or absent reader never blocks the walk for long; a blocking write that
// timed out would also make the USB driver drop later output.
static size_t encodeShot(uint8_t* out){
  size_t n=0;
  const uint16_t* px=device.pixels;
  // Without a front buffer the visible pixels were byte-swapped in place for the panel.
  const bool swapped=!panel::front;
  for(int i=0;i<240*240;){
    uint16_t c=px[i];int run=1;
    while(i+run<240*240&&run<255&&px[i+run]==c)run++;
    if(swapped)c=uint16_t(c<<8|c>>8);
    if(out){out[n]=uint8_t(run);out[n+1]=uint8_t(c);out[n+2]=uint8_t(c>>8);}
    n+=3;i+=run;
  }
  return n;
}
static void sendShot(){
  size_t total=encodeShot(nullptr);
  auto* buf=static_cast<uint8_t*>(heap_caps_malloc(total,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT));
  if(!buf){Serial.println("SEYIR-SHOT eksik: bellek yok");return;}
  encodeShot(buf);
  Serial.printf("SEYIR-SHOT 240 240 %.1f RLE %u\n",pos,unsigned(total));
  const uint8_t* p=buf;
  size_t left=total;
  uint32_t until=millis()+20000;
  while(left&&int32_t(until-millis())>0){
    size_t room=Serial.availableForWrite();
    if(!room){delayMicroseconds(50);continue;}
    size_t n=Serial.write(p,std::min(room,left));
    p+=n;left-=n;
  }
  heap_caps_free(buf);
  Serial.println();
  if(left)Serial.printf("SEYIR-SHOT eksik: %u bayt gonderilemedi\n",unsigned(left));
}
static float sceneClock(){return millis()*.001f;}
// Frame on both cores: core 0 draws rows [0,split), this core [split,240).
// The eyes show while no phone is connected (see `look` above).
// irisOpen: 0 = eyes only, 1 = map only, between = the map opening or closing.
constexpr float greetSeconds=1.9f;
static float greeting(){return linked?fminf((millis()-linkAt)*.001f/greetSeconds,1):0;}
static int faceSplit=120;
// The start-up film (birth.h). A phone or a press of BOOT ends it at once.
namespace film {
uint32_t from=0;bool on=false;
float time(){return (millis()-from)*.001f;}
void begin(){from=millis();on=true;}
void skip(){if(on)from=millis()-uint32_t(city::birth::length*1000);}
}
static bool filmRuns(){return film::on;}
static void filmSkip(){film::skip();}
static void showFace(){
  const uint32_t t2=micros();
  panel::ready();
  worker::start([]{panel::copyVisible(0,120);});
  panel::copyVisible(120,240);
  worker::wait();
  panel::send();
  prof[2]+=micros()-t2;
  if(grabNext){grabNext=false;sendShot();}
}
static void paintFace(){
  static city::eyes::Pose pose;
  static uint32_t last=0;
  const uint32_t now=millis(),t0=micros();
  if(film::on&&(linked||film::time()>=city::birth::length)){film::on=false;look::start();last=now;Serial.printf("EV film end %.1f s\n",film::time());}
  if(film::on){
    static city::birth::Pose* b=new city::birth::Pose;static city::birth::Pose* shared;shared=b;
    city::birth::pose(*b,film::time());
    worker::start([]{city::birth::draw(device,0,faceSplit,*shared);});
    city::birth::draw(device,faceSplit,240,*b);
    const uint32_t mine=micros()-t0;
    worker::wait();
    prof[0]+=micros()-t0;
    faceSplit=constrain((faceSplit*3+int(240*(mine/float(240-faceSplit))/(worker::busy/float(faceSplit)+mine/float(240-faceSplit)+1e-6f)))/4,60,180);
    showFace();
    last=now;
    return;
  }
  if(now-last>500)look::shownAt=now;   // just back from the map: wake up
  last=now;
  look::rest();
  look::flow();
  // Two kinds of faces take turns: flat ones shut their eyes, the others leave and
  // arrive behind a round curtain.
  const float since=(now-look::changedAt)*.001f;
  const bool greets=greeting()>0;
  const bool swap=!greets&&!look::asleep&&look::from!=look::mood&&(look::isFlat(look::from)||look::isFlat(look::mood));
  const bool before=swap&&since<.15f;
  const int face=before?look::from:look::mood;
  static float curtain,clock;static city::reel::Live live;static int flatFace;
  curtain=1;
  if(look::isFlat(face)&&!greets&&!look::asleep){
    clock=fmodf((now-look::flowFrom)*.001f,3600)+city::birth::handover;flatFace=face-city::reel::flat;
    live=city::reel::life(clock,-motion::pitch*.8f,-motion::roll*.8f);
    if(before)live.open*=1-city::eyes::ease(since/.13f);
    else if(swap){live.open*=city::eyes::ease((since-.17f)/.15f);live.scale*=1+.10f*expf(-(since-.15f)*9)*cosf((since-.15f)*24);}
    static float hint;static int hintKind;
    hint=look::hinted?(now-look::usedAt)*.001f:9;hintKind=look::hintKind;
    pose.time=clock;pose.hint=hint;pose.hintKind=hintKind;pose.place=look::place;pose.count=city::reel::rowCount;pose.lid=0x4060a0;
    auto band=[](int a,int b){city::reel::draw(device,a,b,flatFace,live,clock);city::eyes::Brush<240> brush{device,a,b};city::eyes::footer(brush,pose,false);};
    static decltype(band)* shared;shared=&band;
    worker::start([]{(*shared)(0,faceSplit);});
    band(faceSplit,240);
  }else{
  city::eyes::Look k;
  auto glossy=[](int m){return look::isFlat(m)?int(city::eyes::happy):m;};
  k.mood=glossy(face);k.from=swap||greets?k.mood:glossy(look::from);k.since=since;k.shown=(now-look::shownAt)*.001f;
  if(swap){
    if(before){k.since=9;curtain=1-since/.15f;}
    else{k.since=since-.15f;k.shown=.12f+k.since;curtain=(since-.15f)/.3f;}
  }
  k.place=look::place;k.count=city::reel::rowCount;
  if(look::asleep){k.mood=city::eyes::sleepy;k.sleep=city::eyes::ease((now-look::sleptAt)*.001f/2.5f-.4f);}
  if(look::woken)k.woke=(now-look::wokeAt)*.001f;
  k.greet=greeting();
  if(look::hinted)k.hint=(now-look::usedAt)*.001f;
  k.hintKind=look::hintKind;
  // The case holds the board a quarter turn round (screenTurn), so the sensor's
  // axes swap; it measures the reaction to gravity, and the pupils roll down.
  k.tiltX=-motion::pitch*.8f;k.tiltY=-motion::roll*.8f;
  pose=city::eyes::pose(fmodf(now*.001f,3600),k);
  worker::start([]{city::eyes::draw(device,0,faceSplit,pose);city::reel::curtain(device,0,faceSplit,curtain);});
  city::eyes::draw(device,faceSplit,240,pose);
  city::reel::curtain(device,faceSplit,240,curtain);
  }
  const uint32_t mine=micros()-t0;
  worker::wait();
  prof[0]+=micros()-t0;
  // Same balancing as in paint().
  float top=worker::busy/float(faceSplit),bottom=mine/float(240-faceSplit);
  faceSplit=constrain((faceSplit*3+int(240*bottom/(top+bottom+1e-6f)))/4,60,180);
  showFace();
}
// ---- The map (maket.h) ----------------------------------------------------------
namespace rv{extern bool havePose;extern float poseE,poseN;}
namespace guide {
using namespace city::maket;
Frame* frame=nullptr;          // in PSRAM, both cores read it
uint16_t* kept=nullptr;        // the drawn plan, in PSRAM: only what moves is drawn anew
Target stop,seen;              // the stop walked to; the one whose portrait shows
float x=0,y=0,yaw=0,facing=0;  // the walker and the camera, smoothed
bool placed=false,keptOk=false,stray=false;
float show=0,wipe=1;           // portrait 0..1; 1 = picture open, 0 = closed between two views
int drawn=walkView;            // the framing on the screen, follows zoomIndex
uint32_t keptAt=0,showAt=0,headingAt=0;float heading=0,portraitYaw=0,keptMetre=-1e6f;int keptLight=-1;
city::maket::Cam planCamera;
float turnTo(float a,float b,float w){float d=b-a;d=atan2f(sinf(d),cosf(d));a+=d*w;return atan2f(sinf(a),cosf(a));}
void begin(){
  ground=maket_data;solids=yapi_data;
  frame=new(heap_caps_malloc(sizeof(Frame),MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT))Frame();
  places=static_cast<Place*>(heap_caps_calloc(maxPlaces,sizeof(Place),MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT));
  kept=static_cast<uint16_t*>(heap_caps_aligned_alloc(64,240*240*2,MALLOC_CAP_SPIRAM));
}
// After a new route or new places.
void aim(float e,float n){stop=describe(e,n);keptOk=false;}
void update(float dt){
  if(city::pilot()){
    int next=5;for(int i=0;i<6;i++)if(!(announced>>i&1)&&city::stops[i]>pos-12){next=i;break;}
    if(stop.model!=next){aim(models[next].x,models[next].y);stop.model=next;strncpy(stop.name,models[next].name,sizeof stop.name-1);}
  }
  // The walker stands exactly where the phone says, on or off the route: both maps show one place.
  const bool real=source==phoneWalk&&!city::pilot()&&rv::havePose;
  stray=real&&(stray?offRoute>16:offRoute>26);
  city::V p=city::place(pos);
  if(real)p={rv::poseE,rv::poseN,0};
  if(!placed||hypotf(p.x-x,p.y-y)>150){x=p.x;y=p.y;}
  const float w=1-expf(-dt*5);
  x+=(p.x-x)*w;y+=(p.y-y)*w;
  // Turned like the phone's map: the way it walks, or points when standing. The route's way until it says.
  if(!linked)headingAt=0;
  const bool points=linked&&headingAt;
  const float way=points?heading:stray?atan2f(city::place(pos).x-x,city::place(pos).y-y):city::heading(pos,dir);
  if(!placed)yaw=facing=way;
  placed=true;
  yaw=turnTo(yaw,way,1-expf(-dt*(points?3.2f:1.9f)));
  facing=turnTo(facing,way,1-expf(-dt*6));
  // The stop's portrait: on arrival while its story plays, or chosen with BOOT.
  const bool there=arrivedShow&&(hold||audio::playing||millis()-arrivedAt<9000||(storyOn&&millis()-storyAt<240000));
  const bool want=there||zoomIndex==portraitView;
  if(want&&show<.02f){showAt=millis();portraitYaw=yaw;}
  if(want&&!there)seen=stop;
  frame->s.arrived=there;
  show=want?fminf(1,show+dt*.9f):fmaxf(0,show-dt*1.1f);
  // Between walking and the plan the picture closes and opens again.
  const int next=zoomIndex==planView&&!there?planView:walkView;
  if(next!=drawn){wipe-=dt*4.5f;if(wipe<=0){wipe=0;drawn=next;keptOk=false;}}
  else wipe=fminf(1,wipe+dt*3);
}
void compose(){
  Frame& f=*frame;Scene& s=f.s;
  const bool plan=drawn==planView;
  s.light=theme;s.time=fmodf(millis()*.001f,3600);s.x=x;s.y=y;s.facing=facing;s.beam=true;
  s.metre=pos;s.stray=stray;s.route=true;
  s.left=city::pilot()&&stop.model>=0&&stop.model<6?fmaxf(0,city::stops[stop.model]-pos):city::length-pos;
  if(stray)s.left+=offRoute;
  s.plan=plan;s.show=plan?0:city::eyes::ease(show);
  s.target=s.show>0?seen:stop;
  city::Maneuver t=!city::pilot()&&city::guideValid?city::Maneuver{city::guideDistance,city::guideSide}:city::nextTurn(pos,dir);
  s.side=t.side;s.turnIn=t.distance;
  s.grow=1;
  f.since=(millis()-arrivedAt)*.001f;
  f.note=note&&millis()-noteAt<1600?note:nullptr;
  if(!f.note&&linked&&source==phoneWalk&&(!lastFix||millis()-lastFix>15000)&&!f.s.arrived)f.note="Konum bekleniyor";
  if(plan){
    if(!keptOk)planCamera=planCam(x,y,stop);
    s.cam=planCamera;s.grow=planGrow(planCamera);
  }else{
    s.cam=walkCam(x,y,yaw);
    if(s.show>0)s.cam=between(s.cam,portraitCam(seen,portraitYaw,(millis()-showAt)*.001f),s.show);
  }
  prepare(f,240);
}
}
static void showStop(int i){
  guide::seen=i>=0?city::maket::describe(city::maket::models[i].x,city::maket::models[i].y):guide::stop;
}
static void paint(){
  using namespace city::maket;
  uint32_t t0=micros();
  guide::compose();
  const Frame& f=*guide::frame;
  // The plan stands still: draw it once, keep it, and copy it back every frame.
  const bool plan=f.s.plan;
  if(plan&&(fabsf(pos-guide::keptMetre)>12||guide::keptLight!=theme))guide::keptOk=false;
  if(plan&&guide::keptOk&&guide::kept){
    worker::start([]{memcpy(device.pixels,guide::kept,120*240*2);});
    memcpy(device.pixels+120*240,guide::kept+120*240,120*240*2);
    worker::wait();
  }else{
    worker::start([]{drawBase(device,*guide::frame,0,split,0);});
    drawBase(device,f,split,240,1);
    uint32_t mine=micros()-t0;
    worker::wait();
    // Move the boundary so both bands take about as long next frame.
    if(!plan){
      float top=worker::busy/float(split),bottom=mine/float(240-split);
      split=constrain((split*3+int(240*bottom/(top+bottom+1e-6f)))/4,50,200);
    }else if(guide::kept){
      memcpy(guide::kept,device.pixels,240*240*2);
      guide::keptOk=true;guide::keptMetre=pos;guide::keptLight=theme;
    }
  }
  uint32_t t1=micros();
  static int cut=130;            // balanced like `split`
  worker::start([]{drawTop(device,*guide::frame,0,cut,0);});
  drawTop(device,f,cut,240,1);
  const uint32_t mineTop=micros()-t1;
  worker::wait();
  {
    float top=worker::busy/float(cut),bottom=mineTop/float(240-cut);
    cut=constrain((cut*3+int(240*bottom/(top+bottom+1e-6f)))/4,60,200);
  }
  // Turn alert from Rovia (no vibration motor): a glowing arc on that side.
  uint32_t fl=millis()-flashAt;
  if(flashSide&&fl<1400){
    float w=(1-fl/1400.f)*6+1;
    Ink<240> ink{device,0,240,device.projected[1]};
    for(int i=0;i<16;i++){
      float a0=(flashSide<0?3.1416f:0)+(i-8)*.085f,a1=a0+.085f;
      ink.line({120+113*cosf(a0),120+113*sinf(a0)},{120+113*cosf(a1),120+113*sinf(a1)},w,city::rgb(0xff5a4e));
    }
  }
  city::iris(device,std::min(irisOpen,guide::wipe));
  uint32_t t2=micros();
  panel::ready();
  worker::start([]{panel::copyVisible(0,120);});
  panel::copyVisible(120,240);
  worker::wait();
  panel::send();
  prof[0]+=t1-t0;prof[1]+=t2-t1;prof[2]+=micros()-t2;
  if(grabNext){grabNext=false;sendShot();}
}
// One JSON line from Rovia (BLE) or from USB serial (testing, tools/izle.py).
static void handleLine(char* js,const char* via){
  Serial.printf("EV rx %s %s\n",via,js);
  char t[12]={0};
  if(!rovia::text(js,"t",t,sizeof t)){emit("{\"t\":\"err\",\"e\":\"t yok\"}");return;}
  if(!strcmp(t,"hello")||!strcmp(t,"ping")){
    if(!strcmp(t,"hello"))sendHello();else emit("{\"t\":\"pong\"}");
  }else if(!strcmp(t,"src")){
    char v[8];rovia::text(js,"v",v,sizeof v);
    source=!strcmp(v,"phone")?phoneWalk:demoWalk;
    hold=false;paused=false;goal=pos;dir=1;lastFix=0;
    emit("{\"t\":\"ack\",\"for\":\"src\",\"v\":\"%s\"}",source==phoneWalk?"phone":"demo");
  }else if(!strcmp(t,"pos")){
    double lat,lon;float acc=0;
    if(!rovia::number(js,"lat",lat)||!rovia::number(js,"lon",lon)){emit("{\"t\":\"err\",\"e\":\"pos\"}");return;}
    rovia::number(js,"acc",acc);
    float x,y;rovia::toLocal(lat,lon,x,y);
    auto f=rovia::project(x,y,goal);
    offRoute=f.offset;
    if(source!=phoneWalk){source=phoneWalk;hold=false;paused=false;dir=1;}
    bool first=millis()-lastFix>30000||lastFix==0;
    lastFix=millis();
    if(f.offset<=70&&(first||fabsf(f.metre-goal)>60))resync(f.metre);
    if(f.offset>70)emit("{\"t\":\"offroute\",\"d\":%.0f}",f.offset);
    // Small steps back are GPS noise; a clear move back (over 30 m) is real.
    else if(f.metre>goal||goal-f.metre>30)goal=f.metre;
  }else if(!strcmp(t,"m")){
    float m;
    if(rovia::number(js,"m",m)){
      if(source!=phoneWalk){source=phoneWalk;hold=false;paused=false;dir=1;}
      goal=city::clamp(m,0,city::length);
      if(fabsf(goal-pos)>60)resync(goal);
      lastFix=millis();offRoute=0;
    }
  }else if(!strcmp(t,"view")){
    char v[10];rovia::text(js,"v",v,sizeof v);
    setView(!strcmp(v,"detay")||!strcmp(v,"yakin")?portraitView:!strcmp(v,"genel")?planView:walkView);
    emit("{\"t\":\"ack\",\"for\":\"view\",\"v\":\"%s\"}",viewName());
  }else if(!strcmp(t,"go")){
    hold=false;paused=false;
    emit("{\"t\":\"ack\",\"for\":\"go\"}");
  }else if(!strcmp(t,"pause")){
    paused=true;emit("{\"t\":\"ack\",\"for\":\"pause\"}");
  }else if(!strcmp(t,"restart")){
    restart();emit("{\"t\":\"ack\",\"for\":\"restart\"}");
  }else if(!strcmp(t,"jump")){
    float i=0;rovia::number(js,"i",i);
    int k=constrain(int(i),0,5);
    pos=goal=fmaxf(0,city::stops[k]-25);resync(pos);hold=false;paused=false;
    emit("{\"t\":\"ack\",\"for\":\"jump\",\"i\":%d}",k);
  }else if(!strcmp(t,"arrive")){
    float i=-1;rovia::number(js,"i",i);
    if(i>=0&&i<6){announced|=1<<int(i);arrivedStop=int(i);showStop(arrivedStop);arrivedShow=true;arrivedAt=millis();}
  }else if(!strcmp(t,"play")){
    char n[48]={0};rovia::text(js,"name",n,sizeof n);audio::playName(n);
  }else if(!strcmp(t,"stop")){
    audio::post({0x12});
  }else if(!strcmp(t,"vol")){
    float v=70;rovia::number(js,"v",v);audio::post({0x13,uint8_t(constrain(int(v),0,100))});
  }else if(!strcmp(t,"ls")){
    audio::post({0x14});
  }else if(!strcmp(t,"tempo")){
    float v;if(rovia::number(js,"v",v))tempo=constrain(v,60,150);
  }else if(!strcmp(t,"bright")){
    float v=100;rovia::number(js,"v",v);
    analogWrite(panel::bl,int(constrain(v,5,100)*2.55f));
  }else emit("{\"t\":\"err\",\"e\":\"bilinmeyen %s\"}",t);
}
static void readLines(Stream& in,char* buf,size_t& len,size_t cap,const char* via){
  while(in.available()){
    int c=in.read();
    if(c<0)break;
    if(c=='\n'||c=='\r'){
      if(len){buf[len]=0;handleLine(buf,via);len=0;}
    }else if(len+1<cap)buf[len++]=char(c);
  }
}
// ---- Rovia BLE (GATT server, Rovia protocol v0.5) ---------------------------
// The BLE task only copies messages into a queue; loop() applies them between
// frames, so the renderer never sees a half-updated route.
namespace rv {
const BLEUUID serviceUuid("7a1e0001-5f3c-4b8e-9d2a-0c0f0a0b0001");
const BLEUUID navUuid("7a1e0002-5f3c-4b8e-9d2a-0c0f0a0b0001");
const BLEUUID buttonUuid("7a1e0003-5f3c-4b8e-9d2a-0c0f0a0b0001");
const BLEUUID statusUuid("7a1e0004-5f3c-4b8e-9d2a-0c0f0a0b0001");  // v0.7: audio/file status
BLECharacteristic navChar,buttonChar,statusChar;
char name[16];
struct Msg{uint8_t len;uint8_t data[200];};
QueueHandle_t queue=nullptr;
void onWrite(BLECharacteristic& chr,const BLEConnInfo&){
  size_t len=0;
  const uint8_t* d=chr.getValue(&len);
  if(!d||!len)return;
  // v0.7 files and narration go straight to the audio task (core 1).
  if(d[0]>=0x0E&&d[0]<=0x14){audio::post(d,len);return;}
  Msg m;m.len=uint8_t(std::min(len,sizeof m.data));memcpy(m.data,d,m.len);
  xQueueSend(queue,&m,0);   // full queue: drop (pose comes again in a second)
}
bool begin(){
  // In PSRAM: internal RAM is kept for the Bluetooth controller (it fails to connect below ~10 KB).
  queue=xQueueCreateWithCaps(72,sizeof(Msg),MALLOC_CAP_SPIRAM);
  if(!queue)queue=xQueueCreate(24,sizeof(Msg));
  snprintf(name,sizeof name,"ROVIA-%04X",unsigned((ESP.getEfuseMac()>>32)&0xFFFF));
  if(!BLE.begin(name))return false;
  BLE.setMTU(185);
  BLEServer server=BLE.createServer();
  if(!server)return false;
  server.onConnect([](BLEServer,const BLEConnInfo&){linked=true;});
  server.onDisconnect([](BLEServer,const BLEConnInfo&,uint8_t){linked=false;BLE.startAdvertising();});
  BLEService service=server.createService(serviceUuid);
  if(!service)return false;
  navChar=service.createCharacteristic(navUuid,BLEProperty::Write|BLEProperty::WriteNR,BLEPermission::WriteOpen);
  buttonChar=service.createCharacteristic(buttonUuid,BLEProperty::Notify,BLEPermission::None);
  statusChar=service.createCharacteristic(statusUuid,BLEProperty::Notify,BLEPermission::None);
  if(!navChar||!buttonChar||!statusChar)return false;
  navChar.onWrite(onWrite);
  if(!server.start())return false;
  BLEAdvertising adv=BLE.getAdvertising();
  adv.addServiceUUID(serviceUuid);
  adv.setName(name);
  adv.setScanResponse(true);
  return bool(adv.start());
}
void sendStatus(const uint8_t* b,size_t n){if(linked&&statusChar)statusChar.notify(b,n);}
void button(uint8_t code){
  if(linked&&buttonChar)buttonChar.notify(&code,1);
  Serial.printf("EV tx button %u\n",code);
}
inline uint16_t u16(const uint8_t* p){return uint16_t(p[0]|p[1]<<8);}
inline int16_t i16(const uint8_t* p){return int16_t(u16(p));}
// Rovia's map plane: metres east/north of 41.011 N, 28.9675 E (src/lib/cardMap.ts),
// sent in 0.25 m units. Ours: data/route.json (28.98 E, 41.008 N).
inline void toCity(int16_t x,int16_t z,float& e,float& n){
  constexpr double lat0=41.011,lng0=28.9675,m=111320;
  const double kx=m*cos(lat0*M_PI/180);
  double lng=lng0+x*.25/kx,lat=lat0+z*.25/m;
  float ex,ny;rovia::toLocal(lat,lng,ex,ny);e=ex;n=ny;
}
// Route to the next stop, in our plane, with metres along it.
constexpr int maxPts=322;
float (*pts)[3]=nullptr;   // allocated in setup(), PSRAM first
int16_t rxX[maxPts],rxZ[maxPts];
int rxCount=0,rxGot=0;int16_t rxStopX=0,rxStopZ=0;
bool havePose=false;float poseE=0,poseN=0;
}
static void useTrack(int n){
  using namespace city;
  if(n<2){walkTrack=drawTrack={route,count,pilotLength,true};length=pilotLength;targetSite=-1;return;}
  walkTrack=drawTrack={rv::pts,n,rv::pts[n-1][2],false};
  length=walkTrack.len;
  // Name the stop when it is one of the pilot landmarks.
  float e,nn;rv::toCity(rv::rxStopX,rv::rxStopZ,e,nn);
  targetSite=-1;float best=160;
  for(int i=0;i<6;i++){float d=hypotf(sites[i][0]-e,sites[i][1]-nn);if(d<best){best=d;targetSite=i;}}
}
static void applyPose(bool snap){
  if(!rv::havePose||city::pilot())return;
  auto f=rovia::project(rv::poseE,rv::poseN,goal);
  offRoute=f.offset;
  goal=f.metre;
  if(snap)pos=goal;
}
static void handleRovia(const rv::Msg& m){
  const uint8_t* d=m.data;int len=m.len;
  using rv::u16;using rv::i16;
  switch(d[0]){
    case 0x01: if(len>=5)Serial.printf("EV rx nav %u° %u m\n",u16(d+1),u16(d+3));break;
    case 0x02:
      if(len>=2){
        Serial.printf("EV rx haptic %u\n",d[1]);
        if(d[1]==3){arrivedStop=city::pilot()?-1:city::targetSite;showStop(-1);arrivedShow=true;arrivedAt=millis();}
        else{flashSide=d[1]==1?-1:1;flashAt=millis();}
      }break;
    case 0x03:
      Serial.println("EV rx idle");
      useTrack(0);source=demoWalk;paused=true;city::guideValid=false;break;
    case 0x07:
      if(len>=4){
        uint8_t t=d[1];
        city::guideValid=t!=0&&t!=9;
        city::guideSide=(t>=2&&t<=4)||t==8?-1:(t>=5&&t<=7)?1:0;
        city::guideDistance=u16(d+2);
        Serial.printf("EV rx guide turn=%u %u m\n",t,u16(d+2));
      }break;
    case 0x08:   // the way the phone's map is turned: ours turns with it
      if(len>=3){guide::heading=u16(d+1)*.01745329f;guide::headingAt=millis()|1;}break;
    case 0x09:
      if(len>=8){
        rv::rxCount=std::min<int>(u16(d+2),rv::maxPts);rv::rxGot=0;
        rv::rxStopX=i16(d+4);rv::rxStopZ=i16(d+6);
        Serial.printf("EV rx route-begin %d pts\n",rv::rxCount);
      }break;
    case 0x0A:
      if(len>=4&&rv::rxCount>0){
        int start=u16(d+2),n=(len-4)/4;
        for(int i=0;i<n&&start+i<rv::rxCount;i++){
          rv::rxX[start+i]=i16(d+4+i*4);rv::rxZ[start+i]=i16(d+6+i*4);rv::rxGot++;
        }
        if(rv::rxGot>=rv::rxCount){
          // Complete: convert, measure, and switch the renderer to it.
          int n2=0;float acc=0;
          for(int i=0;i<rv::rxCount;i++){
            float e,nn;rv::toCity(rv::rxX[i],rv::rxZ[i],e,nn);
            if(n2){float dd=hypotf(e-rv::pts[n2-1][0],nn-rv::pts[n2-1][1]);if(dd<.2f)continue;acc+=dd;}
            rv::pts[n2][0]=e;rv::pts[n2][1]=nn;rv::pts[n2][2]=acc;n2++;
          }
          useTrack(n2);
          {float e,nn;rv::toCity(rv::rxStopX,rv::rxStopZ,e,nn);guide::aim(e,nn);}
          source=phoneWalk;paused=false;hold=false;dir=1;
          goal=pos=0;applyPose(true);
          Serial.printf("EV rx route %d pts %.0f m, durak=%d\n",n2,acc,city::targetSite);
          rv::rxCount=0;
        }
      }break;
    case 0x0B:
      if(len>=6){
        rv::toCity(i16(d+2),i16(d+4),rv::poseE,rv::poseN);
        rv::havePose=true;lastFix=millis();
        applyPose(false);
        Serial.printf("EV rx pose %.1f %.1f -> %.1f m (yol %.0f m)\n",rv::poseE,rv::poseN,goal,offRoute);
      }break;
    case 0x0C:
      if(len>=2&&d[1]<=2){theme=d[1]==2?0:d[1]==1?1:2;Serial.printf("EV rx theme %u\n",d[1]);}break;
    case 0x0D:
      if(len>=2){setView(d[1]==1?portraitView:d[1]==2?planView:walkView);Serial.printf("EV rx view %u\n",d[1]);}break;
    case 0x15:
      if(len>=2){storyOn=d[1]!=0;storyAt=millis();Serial.printf("EV rx story %u\n",d[1]);}break;
    case 0x16:   // a place on the way: index, count, kind, flags, x, z, name (UTF-8)
      if(len>=9&&d[1]<city::maket::maxPlaces&&city::maket::places){
        using namespace city::maket;
        if(d[1]==0)placeCount=0;
        if(d[1]!=placeCount)break;             // one was lost: keep what is in order
        Place& p=places[placeCount];
        rv::toCity(i16(d+5),i16(d+7),p.x,p.y);
        p.kind=d[3]<12?d[3]:0;p.flags=d[4];        int n=std::min<int>(len-9,sizeof p.name-1);
        while(n>0&&n<len-9&&(d[9+n]&0xc0)==0x80)n--;    // not in the middle of a letter
        memcpy(p.name,d+9,n);p.name[n]=0;p.model=int8_t(modelOf(p.name,p.x,p.y));placeCount++;
        if(placeCount==d[2]&&!city::pilot()){float e,nn;rv::toCity(rv::rxStopX,rv::rxStopZ,e,nn);guide::aim(e,nn);}
        Serial.printf("EV rx place %u/%u kind=%u model=%d %s\n",d[1]+1,d[2],d[3],p.model,p.name);
      }break;
    default: Serial.printf("EV rx unknown 0x%02x (%d B)\n",d[0],len);
  }
}
static void pumpRovia(){
  rv::Msg m;
  while(xQueueReceive(rv::queue,&m,0)==pdTRUE)handleRovia(m);
}
void setup(){
  Serial.printf("EV mem boot internal_free=%u largest=%u\n",unsigned(heap_caps_get_free_size(MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT)),unsigned(heap_caps_get_largest_free_block(MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT)));
  Serial.setTxBufferSize(4096);  // before begin; screenshots go out in big writes
  Serial.begin(115200);pinMode(0,INPUT_PULLUP);
  std::fill(device.pixels,device.pixels+240*240,city::rgb(city::reel::night));   // dark until the film starts
  panel::begin();
  guide::begin();
  worker::begin();
  Serial.printf("EV link ble %s %s\n",rv::begin()?"ready":"FAILED",rv::name);
  {
    // Depth buffer: fastest in internal RAM, but Bluetooth needs ~40 KB of heap
    // headroom while connecting. Fall back to PSRAM when that would not remain.
    constexpr size_t bytes=240*240*2,spare=48*1024;
    size_t largest=heap_caps_get_largest_free_block(MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT);
    size_t freeInt=heap_caps_get_free_size(MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT);
    if(largest>=bytes&&freeInt>=bytes+spare)
      device.depth=static_cast<uint16_t*>(heap_caps_malloc(bytes,MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT));
    bool inPsram=!device.depth;
    if(inPsram)device.depth=static_cast<uint16_t*>(heap_caps_aligned_alloc(64,bytes,MALLOC_CAP_SPIRAM));
    Serial.printf("EV mem depth=%s internal_free=%u largest=%u after=%u\n",inPsram?"psram":"internal",
      unsigned(freeInt),unsigned(largest),unsigned(heap_caps_get_free_size(MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT)));
  }
  rv::pts=static_cast<float(*)[3]>(heap_caps_malloc(sizeof(float[3])*rv::maxPts,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT));
  if(!rv::pts)rv::pts=static_cast<float(*)[3]>(malloc(sizeof(float[3])*rv::maxPts));
  audio::notify=rv::sendStatus;
  audio::begin();
  Serial.printf("EV mem audio internal_free=%u psram_free=%u\n",unsigned(heap_caps_get_free_size(MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT)),unsigned(heap_caps_get_free_size(MALLOC_CAP_SPIRAM)));
  Serial.println("Map data (c) OpenStreetMap contributors, ODbL 1.0 | https://www.openstreetmap.org/copyright");
  Serial.println(motion::begin()?"QMI8658 OK":"IMU offline: fixed view");
  look::load();
  film::begin();attachInterrupt(digitalPinToInterrupt(0),onButton,CHANGE);lastFrame=micros();
}
static void countFrame();
void loop(){
  uint32_t now=micros();
  float dt=fminf((now-lastFrame)*1e-6f,0.3f);lastFrame=now;
  readButton();
  static bool wasLinked=false;
  if(linked!=wasLinked){
    wasLinked=linked;
    Serial.println(linked?"EV link connected":"EV link disconnected");
    if(linked){linkAt=millis();standalone=false;irisOpen=0;}   // greeting, then the map opens
    if(!linked&&hold)holdUntil=millis()+5000;
  }
  pumpRovia();
  static char usbLine[512];
  static size_t usbLen=0;
  while(Serial.available()){
    if(usbLen||Serial.peek()=='{'){readLines(Serial,usbLine,usbLen,sizeof usbLine,"usb");break;}
    switch(Serial.read()){
      case 'i':sensorMode();break;
      case 'n':nextScene();break;
      case 'm':
      case 'z':buttonMap();break;   // same as a BOOT double press
      case 'b':dir=-dir;goal=pos;paused=atEnd();break;
      case 'p':toggle();break;
      case 'r':restart();break;
      case 's':paused=true;queueOne();break;
      case 't':theme=(theme+1)%3;break;
      case '+':tempo=fminf(150,tempo+6);break;
      case '-':tempo=fmaxf(60,tempo-6);break;
      case 'c':if(motion::addr)motion::calibrate();lastFrame=micros();break;
      case 'g':grabNext=true;break;
      case 'k':film::begin();break;             // the start-up film again
      case 'e':look::next();break;              // same as a BOOT press without a phone
      case 'a':look::toggle();break;            // same as a long press without a phone
      case 'u':look::doze=true;break; // doze off now
      case 'w':motion::movedAt=millis();break;  // as if picked up
      case 'h':standalone=true;irisOpen=1;break;// development: demo map without a phone
      case 'f':standalone=false;irisOpen=0;break;   // back to the eyes
    }
  }
  motion::update(dt);
  // Face, greeting, then the map opens; it closes again when the phone leaves.
  look::save();
  if(!linked&&!standalone)irisOpen=fmaxf(0,irisOpen-dt*2.4f);
  else if(greeting()>=1||!linked)irisOpen=fminf(1,irisOpen+dt*1.5f);
  if(irisOpen<=0){guide::placed=false;paintFace();countFrame();return;}
  if(hold&&int32_t(millis()-holdUntil)>=0)hold=false;
  if(source==phoneWalk){
    // Follow Rovia: glide toward the projected GPS metre, both ways.
    float gap=goal-pos,step=dt*std::max(2.4f,fabsf(gap)*1.6f);
    if(fabsf(gap)>.0001f){pos+=gap>0?std::min(gap,step):-std::min(-gap,step);sceneTime+=dt;}
    else sceneTime+=dt*.3f;
    paused=false;
  }else if(hold){sceneTime+=dt*.3f;}
  else if(measured&&!paused&&motion::stepped)queueOne();
  if(source==phoneWalk||hold){}
  else if(dir*(goal-pos)>.0001f){
    float m=std::min(fabsf(goal-pos),dt*2.4f);pos+=dir*m;sceneTime+=dt;
  }else if(!paused&&!measured){
    sceneTime+=dt;
    static float phase=0;
    float old=phase,beats=dt*tempo/60.f;
    phase=fmodf(phase+beats,1.f);
    float advance=beats-.05f*(sinf(6.283185f*phase)-sinf(6.283185f*old));
    pos=goal=city::clamp(pos+dir*city::stride*advance,0,city::length);
  }
  if(atEnd()&&source==demoWalk)paused=true;
  watchStops();
  guide::update(dt);
  paint();
  countFrame();
}
static void countFrame(){
  static uint32_t stamp=millis(),frames=0;frames++;
  uint32_t elapsed=millis()-stamp;
  if(elapsed>=3000){
    Serial.printf("fps %.1f | %s | %s | metre %.1f | tempo %.0f | tilt %.2f %.2f\n",
       frames*1000.0f/elapsed,measured?"IMU":source==phoneWalk?"rovia":"demo",paused?"paused":"active",
       pos,tempo,motion::roll,motion::pitch);
    Serial.printf("ms per frame: draw %.1f | route+labels %.1f | display %.1f | split row %d\n",
       prof[0]/1000.f/frames,prof[1]/1000.f/frames,prof[2]/1000.f/frames,split);
    prof[0]=prof[1]=prof[2]=0;
    lastFps=frames*1000.0f/elapsed;
    stamp=millis();frames=0;
  }
  delay(1);
}
