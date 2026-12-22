// Pusula firmware: offline Istanbul walk on the Waveshare 1.28" round LCD.
// Linked to the Rovia phone app over Bluetooth LE: Rovia's GATT service and
// binary messages (rovia/docs/ble-protocol.md v0.5, plus 0x0D View).
#include <Arduino.h>
#include <BLE.h>
#include <Wire.h>
#include "driver/spi_master.h"
#include "esp_lcd_panel_io.h"
#include "esp_lcd_io_spi.h"
#include "esp_psram.h"
// From esp_private/esp_psram_extram.h, whose other declarations clash with Arduino.
extern "C" esp_err_t esp_psram_extram_add_to_heap_allocator(void);
#include "esp_cache.h"
#include "esp_heap_caps.h"
#include "atlas.h"
#include "captions.h"
#include "overlay.h"
#include "turn.h"
#include "link.h"
static city::Raster<240> device;
extern "C" const unsigned char city_data[],city_end[],detay_data[],detay_end[];
#include "step.h"
#include "keys.h"
#include "audio.h"
#include "detay_view.h"
#include "idle.h"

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
  cmd(0xb6,{0x00,0x20});cmd(0x36,{0x08});cmd(0x3a,{0x05});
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
static int theme=0,zoomIndex=3,dir=1;   // starts in the 3D chase view
// Theme last chosen by the app (0x0C), and whether the button has already
// switched day/night on the 8-bit map (see WalkButton::zoom).
static int appTheme=0;static bool lightFlipped=false;
static uint32_t lastFrame=0;
// Walk and detail views: camera this much closer than the original framing.
static constexpr float closer=.82f;
static int split=120;  // first row of the bottom band, moved to balance the cores
static uint16_t edgeAbove[240],edgeBelow[240];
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
// Views 0-3 draw the plain map; 4 is the detailed map ("şölen": flat plots, modelled stops).
constexpr int viewCount=5,detayView=4;
static float showF=0;   // detailed map: 0 chase camera .. 1 orbiting the stop whose story plays
static int showStop=-1;
static bool storyOn=false;static uint32_t storyAt=0;   // Rovia reads the story on the phone (0x15)
static const char* viewName(){return zoomIndex==0?"yuruyus":zoomIndex==1?"detay":zoomIndex==2?"genel":zoomIndex==3?"seyir":"solen";}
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
// Announce stop i: banner on the round screen, event to Rovia, which reads the
// narration aloud. In the demo walk the device waits until Rovia says "go".
static void arrive(int i,const char* by){
  announced|=1<<i;arrivedStop=i;arrivedShow=true;arrivedAt=millis();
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
// BOOT double press walks through: 3D map -> 8-bit map -> 8-bit map in the
// other light (day <-> night) -> back to the 3D map in the app's light.
static void buttonMap(){
  if(zoomIndex!=detayView){zoomIndex=detayView;lightFlipped=false;}
  else if(!lightFlipped){theme=theme==1?0:1;lightFlipped=true;}
  else{zoomIndex=3;theme=appTheme;lightFlipped=false;}
  Serial.printf("View: %s, %s\n",zoomIndex==3?"seyir (3D)":"solen (8-bit map)",theme==1?"night":theme==0?"day":"dusk");
}
static void changeZoom(){
  zoomIndex=(zoomIndex+1)%viewCount;
  Serial.println(zoomIndex==0?"Zoom: walk":zoomIndex==1?"Zoom: detail":zoomIndex==2?"Zoom: overview":zoomIndex==3?"View: seyir":"View: solen (detailed map)");
}
namespace rv{void button(uint8_t code);}
static void handleAction(WalkButton::Action a){
  static const char* const names[]={"","pause","zoom","next","sensor"};
  if(a!=WalkButton::none)emit("{\"t\":\"button\",\"a\":\"%s\"}",names[a]);
  // Rovia: single press = pause/resume the story (3), long press = skip the stop (2).
  if(a==WalkButton::pause){rv::button(3);audio::hold(!audio::held);}
  if(a==WalkButton::next&&source==phoneWalk){rv::button(2);return;}
  if(a==WalkButton::pause&&hold){hold=false;return;}
  switch(a){
    case WalkButton::pause:toggle();break;
    case WalkButton::zoom:buttonMap();break;
    case WalkButton::next:nextScene();break;
    case WalkButton::sensor:sensorMode();break;
    default:break;
  }
}
// Face state, see paintFace.
static bool standalone=false;
static float irisOpen=0;
static uint32_t linkAt=0;
// With the face up, the first press only brings the demo map; after that the button works as usual.
static void wake(WalkButton::Action a){
  if(a==WalkButton::none)return;
  if(!linked&&!standalone){standalone=true;Serial.println("View: demo map (no phone)");return;}
  handleAction(a);
}
static void readButton(){
  static WalkButton key;
  static uint32_t last=0,start=0;
  static bool down=false;
  while(tail!=head){
    uint32_t t=edges[tail].time;bool active=edges[tail].pressed;
    tail=(tail+1)&15;
    if(t-last<25||active==down)continue;
    last=t;down=active;
    if(active)start=t;
    else wake(key.release(t,t-start));
  }
  wake(key.poll(millis()));
}
// Screenshot (tools/ekran.py reads it): the line "SEYIR-SHOT 240 240 <metre>
// RLE <bytes>", then the frame in runs of 3 bytes: count (1..255) and an
// RGB565 colour, little-endian. The USB serial port here moves only ~12 KB/s
// and the map is mostly flat colour, so runs make the shot several times smaller.
// Written only as fast as the USB buffer drains and given up after 8 s, so a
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
  uint32_t until=millis()+8000;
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
// Link dot at the top, arrival banner, and the hold hint.
static void drawLink(){
  using city::rgb;
  bool fresh=source==demoWalk||millis()-lastFix<6000;
  unsigned c=!linked?0x6b7a86:fresh?0x41c8ff:0xffa23a;
  device.circle(120,8,4.2f,rgb(0x0d2233));
  device.circle(120,8,3,rgb(c));
  // Turn alert from Rovia (no vibration motor): a glowing arc on that side.
  uint32_t fl=millis()-flashAt;
  if(flashSide&&fl<1400){
    float w=(1-fl/1400.f)*5+1;
    unsigned col=flashSide<0?0xffa23a:0x41c8ff;
    for(int i=0;i<16;i++){
      float a0=(flashSide<0?3.1416f:0)+(i-8)*.085f,a1=a0+.085f;
      device.stroke({120+114*cosf(a0),120+114*sinf(a0)},{120+114*cosf(a1),120+114*sinf(a1)},w,rgb(col));
    }
  }
  uint32_t age=millis()-arrivedAt;
  if(zoomIndex==detayView&&showF>.5f&&showStop>=0){
    city::detayStory(device,showStop,sceneClock());
  }else if(arrivedShow&&(age<7000||hold)){
    float y=172;
    int w=std::max(city::labels[20].w,arrivedStop>=0?city::labels[arrivedStop].w:0)/2+18;
    device.stroke({float(120-w+14),y},{float(120+w-14),y},33,rgb(0xd9a46a));
    device.stroke({float(120-w+14),y},{float(120+w-14),y},31,rgb(0x0f2b40));
    device.circle(float(120-w+16),y,8,rgb(0x3ccf8e));
    device.stroke({float(120-w+12),y},{float(120-w+15),y+3},1.6f,rgb(0xffffff));
    device.stroke({float(120-w+15),y+3},{float(120-w+20),y-3},1.6f,rgb(0xffffff));
    if(arrivedStop>=0){
      city::printLabel(device,20,128,int(y-7),0xffd79a);
      city::printLabel(device,arrivedStop,128,int(y+8),0xffffff);
    }else city::printLabel(device,20,128,int(y),0xffd79a);
  }else if(source==phoneWalk&&!linked){
    city::printLabel(device,22,120,40,0xffc27a);
  }
}
// Frame on both cores: core 0 draws rows [0,split), this core [split,240).
// The face shows while no phone is connected (see idle.h). `standalone` puts
// the demo map up without a phone: any BOOT press, or any key over USB.
// irisOpen: 0 = face only, 1 = map only, between = the map opening or closing.
constexpr float greetSeconds=1.5f;
static float greeting(){return linked?fminf((millis()-linkAt)*.001f/greetSeconds,1):0;}
static void paintFace(){
  city::face(device,millis()*.001f,greeting());
  panel::ready();
  worker::start([]{panel::copyVisible(0,120);});
  panel::copyVisible(120,240);
  worker::wait();
  panel::send();
  if(grabNext){grabNext=false;sendShot();}
}
static void paint(){
  uint32_t t0=micros();
  const bool detay=zoomIndex==detayView;
  device.detay=detay;device.squash=.3f;device.solidFrom=size_t(-1);
  if(detay){
    // Detailed map: chase camera; while a stop's story plays it orbits the stop's model.
    city::detayCamera(device,pos,dir,motion::roll,motion::pitch,showF,showStop,(millis()-arrivedAt)*.001f);
  }else if(zoomIndex==3){
    // "Seyir" view, the chase camera of Seyir.html (work/Map "Sürüş"): 13 m up
    // and 18.3 m behind the walker, pitched 0.31 rad down, 146 px focal length.
    // Ordinary buildings stand low all over the city, so the route stays in view.
    constexpr float z=.9f;
    device.cam.setupView(pos,motion::roll*.21f,.31f+motion::pitch*.14f,13.0f*z,18.3f*z,2*atanf(120/146.f),330,dir,240);
    device.routeWidth=3.6f;device.routeBehind=40;device.lower=true;
  }else{
    float close=city::walkRadius(pos)*closer;
    float radius=zoomIndex==0?close:zoomIndex==1?close*.77f:city::overviewRadius(pos);
    float pitch=(zoomIndex==2?.655f:city::defaultPitch)+motion::pitch*.21f;
    device.cam.setup(pos,motion::roll*.7f,pitch,radius,dir,240);
    device.lower=false;
  }
  if(detay){
    worker::start([]{device.pen(0,split,0).scene(detay_data,detay_end-detay_data,pos,dir,theme,sceneTime);});
    device.pen(split,240,1).scene(detay_data,detay_end-detay_data,pos,dir,theme,sceneTime);
  }else{
    worker::start([]{device.pen(0,split,0).scene(city_data,city_end-city_data,pos,dir,theme,sceneTime);});
    device.pen(split,240,1).scene(city_data,city_end-city_data,pos,dir,theme,sceneTime);
  }
  uint32_t mine=micros()-t0;
  worker::wait();
  uint32_t t1=micros();
  // Move the boundary so both bands take about as long next frame.
  float top=worker::busy/float(split),bottom=mine/float(240-split);
  int target=int(240*bottom/(top+bottom+1e-6f));
  split=constrain((split*3+target)/4,24,216);
  // Edge smoothing, also split. Keep copies of the two rows at the seam.
  std::copy(device.pixels+119*240,device.pixels+120*240,edgeAbove);
  std::copy(device.pixels+120*240,device.pixels+121*240,edgeBelow);
  worker::start([]{device.smoothRows(1,120,device.pixels,edgeBelow);});
  device.smoothRows(120,239,edgeAbove,nullptr);
  worker::wait();
  if(detay){
    int next=-1;
    if(city::pilot()){for(int i=0;i<6;i++)if(!(announced>>i&1)){next=i;break;}}
    else next=city::targetSite;
    city::detayPins(device,city::pilot()?announced:0,next,showF>.5f?showStop:-1,sceneClock());
  }
  if(!(detay&&showF>.5f)){
    city::annotate(device,pos,dir);
    city::turnBadge(device,pos,dir);
  }
  drawLink();
  city::iris(device,irisOpen);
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
    zoomIndex=!strcmp(v,"detay")?1:!strcmp(v,"genel")?2:!strcmp(v,"seyir")?3:!strcmp(v,"solen")?detayView:0;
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
    if(i>=0&&i<6){announced|=1<<int(i);arrivedStop=int(i);arrivedShow=true;arrivedAt=millis();}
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
  queue=xQueueCreateWithCaps(24,sizeof(Msg),MALLOC_CAP_SPIRAM);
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
        if(d[1]==3){arrivedStop=city::pilot()?-1:city::targetSite;arrivedShow=true;arrivedAt=millis();}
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
    case 0x08: break;  // heading: the camera follows the route instead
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
      if(len>=2&&d[1]<=2){theme=appTheme=d[1]==2?0:d[1]==1?1:2;lightFlipped=false;Serial.printf("EV rx theme %u\n",d[1]);}break;
    case 0x0D:
      if(len>=2&&d[1]<viewCount){zoomIndex=d[1];Serial.printf("EV rx view %u\n",d[1]);}break;
    case 0x15:
      if(len>=2){storyOn=d[1]!=0;storyAt=millis();Serial.printf("EV rx story %u\n",d[1]);}break;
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
  std::fill(device.pixels,device.pixels+240*240,city::rgb(0x112a40));
  city::printLabel(device,8,120,91,0xffffff);
  city::printLabel(device,6,120,139,0xbadceb);
  city::printLabel(device,7,120,155,0xbadceb);
  panel::begin();
  device.index=city::buildIndex(city_data,city_end-city_data);
  {
    // The detailed map's index (78 KB) goes to PSRAM whatever its size.
    heap_caps_malloc_extmem_enable(16);
    device.indexDetay=city::buildIndex(detay_data,detay_end-detay_data);
    heap_caps_malloc_extmem_enable(4096);
  }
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
  delay(1280);attachInterrupt(digitalPinToInterrupt(0),onButton,CHANGE);lastFrame=micros();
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
    if(linked){linkAt=millis();standalone=false;}
    if(!linked&&hold)holdUntil=millis()+5000;
  }
  pumpRovia();
  static char usbLine[512];
  static size_t usbLen=0;
  while(Serial.available()){
    // (not for 'g' screenshot and 'f' face, so the face itself can be captured)
    if(!linked&&!standalone&&Serial.peek()!='g'&&Serial.peek()!='f'){standalone=true;irisOpen=1;}
    if(usbLen||Serial.peek()=='{'){readLines(Serial,usbLine,usbLen,sizeof usbLine,"usb");break;}
    switch(Serial.read()){
      case 'i':sensorMode();break;
      case 'n':nextScene();break;
      case 'm':changeZoom();break;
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
      case 'f':standalone=false;irisOpen=0;break;   // back to the face
    }
  }
  motion::update(dt);
  // Face, greeting, then the map opens; it closes again when the phone leaves.
  if(!linked&&!standalone)irisOpen=fmaxf(0,irisOpen-dt*2.4f);
  else if(greeting()>=1||!linked)irisOpen=fminf(1,irisOpen+dt*1.5f);
  if(irisOpen<=0){paintFace();countFrame();delay(8);return;}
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
  {
    // Showcase while the stop's story plays: the walk is held there, the banner is up, or its narration sounds.
    bool on=zoomIndex==detayView&&arrivedShow&&arrivedStop>=0&&(hold||audio::playing||millis()-arrivedAt<7000||(storyOn&&millis()-storyAt<240000));
    if(on)showStop=arrivedStop;
    showF+=((on?1.f:0.f)-showF)*fminf(1,dt*1.6f);
    if(showF<.002f)showF=0;
  }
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
    Serial.printf("ms per frame: draw %.1f | smooth+labels %.1f | display %.1f | split row %d\n",
       prof[0]/1000.f/frames,prof[1]/1000.f/frames,prof[2]/1000.f/frames,split);
    prof[0]=prof[1]=prof[2]=0;
    lastFps=frames*1000.0f/elapsed;
    stamp=millis();frames=0;
  }
  delay(1);
}
