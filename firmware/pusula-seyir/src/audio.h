#pragma once
// Stop narrations: MP3 files on the SD card, played on the MAX98357A amplifier.
// Rovia uploads the files over BLE (protocol v0.7, 0x0E–0x13) and asks the card
// to play one when the walker reaches a stop. Everything runs on its own task on
// core 1, so SD writes and MP3 decoding never stall the renderer or the BLE queue.
//
// Wiring (verified on Rev1.1):
//   SD module   CS=GPIO5  SCK=GPIO4  MOSI=GPIO3  MISO=GPIO2   (H2 left column, top four)
//   MAX98357A   BCLK=GPIO18  LRC=GPIO21  DIN=GPIO33            (H1 right column, rows 5–7)
// The SD bus runs at 4 MHz with weak drivers: at 20 MHz its edges coupled into
// the amplifier wires and the speaker crackled while files were read.
#include <SPI.h>
#include <SD.h>
#include "driver/i2s_std.h"
#include "driver/gpio.h"
#include "esp_rom_crc.h"
#include "freertos/idf_additions.h"
#include "esp_heap_caps.h"
#include "esp_psram.h"
#include <MP3DecoderHelix.h>

namespace audio {
constexpr int sdCs=5,sdSck=4,sdMosi=3,sdMiso=2;
constexpr int ampBclk=18,ampLrc=21,ampDin=33;
constexpr uint32_t sdHz=4000000;
constexpr const char* dir="/rovia";

// Status notifications (card → phone), 6 bytes: kind, code, u32 value.
enum Kind:uint8_t{fileBegin=0x81,fileData=0x82,fileEnd=0x83,playStart=0x84,playDone=0x85,list=0x86};

struct Cmd{uint8_t len;uint8_t data[200];};
static QueueHandle_t queue=nullptr;
static void (*notify)(const uint8_t*,size_t)=nullptr;
static SPIClass spi(HSPI);
static bool sdOk=false;
static i2s_chan_handle_t tx=nullptr;
static uint32_t rate=0;
static int channels=1;
static volatile int volume=70;       // percent
static volatile bool playing=false,held=false;
static File playFile;
static char current[48]={0};
static File rxFile;
static uint32_t rxSize=0,rxGot=0,rxCrc=0;
static char rxName[48]={0};
static bool rxActive=false;
// Work buffers live on the heap, allocated after Bluetooth has started: BLE needs
// its internal-RAM headroom at boot. PSRAM first, internal RAM as a fallback.
static int16_t* pcmOut=nullptr;   // 1152 samples
static uint8_t* fileBuf=nullptr;  // 1024 bytes
// While it lives, every malloc (also the small ones FATFS and the MP3 decoder make)
// goes to PSRAM; internal RAM stays free for Bluetooth.
struct InPsram{InPsram(){heap_caps_malloc_extmem_enable(16);}~InPsram(){heap_caps_malloc_extmem_enable(4096);}};
static void* grab(size_t n){void* p=heap_caps_malloc(n,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);return p?p:heap_caps_malloc(n,MALLOC_CAP_INTERNAL|MALLOC_CAP_8BIT);}

static void status(uint8_t kind,uint8_t code,uint32_t v=0){
  uint8_t b[6]={kind,code,uint8_t(v),uint8_t(v>>8),uint8_t(v>>16),uint8_t(v>>24)};
  if(notify)notify(b,sizeof b);
  Serial.printf("EV audio %02x %u %u\n",kind,code,unsigned(v));
}

static bool sdBegin(){
  InPsram guard;
  SD.end();spi.end();
  spi.begin(sdSck,sdMiso,sdMosi,sdCs);
  for(int p:{sdSck,sdMosi,sdCs})gpio_set_drive_capability(gpio_num_t(p),GPIO_DRIVE_CAP_0);
  sdOk=SD.begin(sdCs,spi,sdHz);
  if(sdOk&&!SD.exists(dir))SD.mkdir(dir);
  Serial.printf("EV audio sd %s\n",sdOk?"ok":"yok");
  return sdOk;
}

// The I2S channel is made once, at boot (its DMA ring must be internal RAM);
// a new sample rate only retunes the clock.
static bool ampBegin(){
  i2s_chan_config_t cc=I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_1,I2S_ROLE_MASTER);
  cc.auto_clear=true;cc.dma_desc_num=4;cc.dma_frame_num=256;   // 4 × 256 samples, 2 KB
  if(i2s_new_channel(&cc,&tx,nullptr)!=ESP_OK){tx=nullptr;return false;}
  i2s_std_config_t sc={
    .clk_cfg=I2S_STD_CLK_DEFAULT_CONFIG(22050),
    .slot_cfg=I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT,I2S_SLOT_MODE_MONO),
    .gpio_cfg={.mclk=I2S_GPIO_UNUSED,.bclk=gpio_num_t(ampBclk),.ws=gpio_num_t(ampLrc),
               .dout=gpio_num_t(ampDin),.din=I2S_GPIO_UNUSED,.invert_flags={false,false,false}}};
  if(i2s_channel_init_std_mode(tx,&sc)!=ESP_OK){i2s_del_channel(tx);tx=nullptr;return false;}
  i2s_channel_enable(tx);rate=22050;
  return true;
}
static void ampRate(uint32_t r,int){
  if(!tx||r==rate)return;
  i2s_std_clk_config_t clk=I2S_STD_CLK_DEFAULT_CONFIG(r);
  i2s_channel_disable(tx);i2s_channel_reconfig_std_clock(tx,&clk);i2s_channel_enable(tx);
  rate=r;
}

// Decoded PCM → amplifier (mono mix, volume).
static void onPcm(MP3FrameInfo& info,short* pcm,size_t len,void*){
  if(!info.samprate)return;
  ampRate(info.samprate,info.nChans);
  int16_t* out=pcmOut;
  int ch=info.nChans>1?2:1,k=0,v=volume;
  for(size_t i=0;i+ch<=len&&k<1152;i+=ch){
    int s=ch==2?(pcm[i]+pcm[i+1])/2:pcm[i];
    out[k++]=int16_t(s*v/100);
  }
  size_t w;
  if(tx)i2s_channel_write(tx,out,k*2,&w,portMAX_DELAY);
}
static libhelix::MP3DecoderHelix mp3(onPcm);

static void stop(uint8_t code){
  if(!playing)return;
  playing=false;held=false;
  playFile.close();mp3.end();
  status(playDone,code);
}
static void play(const char* name){
  stop(1);
  InPsram guard;
  if(!sdOk&&!sdBegin()){status(playStart,2);return;}
  char path[64];snprintf(path,sizeof path,"%s/%s",dir,name);
  playFile=SD.open(path);
  if(!playFile){status(playStart,1);Serial.printf("EV audio yok %s\n",path);return;}
  strlcpy(current,name,sizeof current);
  if(!mp3.begin()){playFile.close();status(playStart,3);return;}
  playing=true;held=false;
  status(playStart,0,playFile.size());
  Serial.printf("EV audio caliyor %s internal_free=%u\n",path,unsigned(heap_caps_get_free_size(MALLOC_CAP_INTERNAL)));
}

static uint32_t le32(const uint8_t* p){return p[0]|p[1]<<8|p[2]<<16|uint32_t(p[3])<<24;}
static void copyName(char* dst,size_t cap,const uint8_t* src,int n){
  // File names come from Rovia: keep them plain, no folders.
  int k=0;
  for(int i=0;i<n&&k+1<int(cap);i++){
    char c=char(src[i]);
    if(isalnum((unsigned char)c)||c=='_'||c=='-'||c=='.')dst[k++]=c;
  }
  dst[k]=0;
}
static void handle(const Cmd& m){
  InPsram guard;   // file opens, renames, directory listings
  const uint8_t* d=m.data;int len=m.len;
  switch(d[0]){
    case 0x0E:{  // FileBegin: u32 size, u8 nameLen, name
      if(len<6){status(fileBegin,1);return;}
      if(rxActive){rxFile.close();rxActive=false;}
      if(!sdOk&&!sdBegin()){status(fileBegin,1);return;}
      rxSize=le32(d+1);copyName(rxName,sizeof rxName,d+6,std::min<int>(d[5],len-6));
      if(!rxName[0]){status(fileBegin,1);return;}
      char path[64];snprintf(path,sizeof path,"%s/%s",dir,rxName);
      File have=SD.open(path);
      if(have&&have.size()==rxSize){have.close();status(fileBegin,2,rxSize);return;}
      if(have)have.close();
      if(playing&&!strcmp(current,rxName))stop(1);
      char tmp[64];snprintf(tmp,sizeof tmp,"%s/tmp.part",dir);
      SD.remove(tmp);
      rxFile=SD.open(tmp,FILE_WRITE);
      if(!rxFile){status(fileBegin,1);return;}
      rxGot=0;rxCrc=0;rxActive=true;
      status(fileBegin,0,rxSize);
      Serial.printf("EV audio alim %s %u B\n",rxName,unsigned(rxSize));
      break;}
    case 0x0F:{  // FileData: u32 offset, bytes
      if(!rxActive||len<6)return;
      uint32_t off=le32(d+1);int n=len-5;
      if(off==rxGot&&rxGot+n<=rxSize){
        if(rxFile.write(d+5,n)!=size_t(n)){rxFile.close();rxActive=false;status(fileEnd,2);return;}
        rxCrc=esp_rom_crc32_le(rxCrc,d+5,n);rxGot+=n;
      }
      status(fileData,0,rxGot);   // the phone resends from here after a gap
      break;}
    case 0x10:{  // FileEnd: u32 crc32
      if(!rxActive||len<5){status(fileEnd,2);return;}
      rxFile.close();rxActive=false;
      char tmp[64],path[64];
      snprintf(tmp,sizeof tmp,"%s/tmp.part",dir);snprintf(path,sizeof path,"%s/%s",dir,rxName);
      if(rxGot!=rxSize||rxCrc!=le32(d+1)){SD.remove(tmp);status(fileEnd,1,rxGot);return;}
      SD.remove(path);
      status(fileEnd,SD.rename(tmp,path)?0:2,rxGot);
      break;}
    case 0x11:{  // Play: name
      char name[48];copyName(name,sizeof name,d+1,len-1);
      play(name);break;}
    case 0x12: stop(1);break;
    case 0x13: if(len>=2)volume=std::min<int>(d[1],100);break;
    case 0x14:{  // List: one status per file is too chatty; report the count on serial
      if(!sdOk&&!sdBegin()){status(list,1);return;}
      File root=SD.open(dir);int n=0;
      for(File f=root.openNextFile();f;f=root.openNextFile()){Serial.printf("EV audio dosya %s %u\n",f.name(),unsigned(f.size()));n++;}
      status(list,0,n);break;}
  }
}
static void run(void*){
  uint8_t* buf=fileBuf;
  for(;;){
    Cmd m;
    // While playing, check commands without waiting; otherwise sleep until one comes.
    if(xQueueReceive(queue,&m,playing&&!held?0:pdMS_TO_TICKS(200))==pdTRUE){handle(m);continue;}
    if(!playing||held)continue;
    int n=playFile.read(buf,1024);
    if(n<=0){
      // Let the DMA ring drain before the next sound.
      memset(pcmOut,0,960);size_t w;
      for(int i=0;i<4&&tx;i++)i2s_channel_write(tx,pcmOut,960,&w,portMAX_DELAY);
      stop(0);continue;
    }
    mp3.write(buf,n);
    vTaskDelay(1);   // never starve loop() (same core) even if the amplifier is missing
  }
}
// From any task (BLE callback, loop): hand a message to the audio task.
static void post(const uint8_t* d,size_t len){
  if(!queue||!len)return;
  Cmd m;m.len=uint8_t(std::min(len,sizeof m.data));memcpy(m.data,d,m.len);
  xQueueSend(queue,&m,pdMS_TO_TICKS(20));
}
static void post(std::initializer_list<uint8_t> bytes){
  uint8_t b[8];size_t n=0;for(uint8_t v:bytes)if(n<sizeof b)b[n++]=v;post(b,n);
}
static void playName(const char* name){
  uint8_t b[64];b[0]=0x11;size_t n=std::min(strlen(name),sizeof b-1);memcpy(b+1,name,n);post(b,n+1);
}
// BOOT single press: hold or resume the narration with the walk.
static void hold(bool on){if(playing)held=on;}
static bool begin(){
  // The amplifier's DMA ring needs internal RAM: take it first, before anything fragments it.
  bool amp=ampBegin();
  pcmOut=static_cast<int16_t*>(grab(1152*2));fileBuf=static_cast<uint8_t*>(grab(1024));
  if(!pcmOut||!fileBuf){Serial.println("EV audio bellek yok");return false;}
  Serial.printf("EV audio amfi %s\n",amp?"ok":"YOK");
  // Queue and task stack in PSRAM: internal RAM is kept for Bluetooth.
  queue=xQueueCreateWithCaps(24,sizeof(Cmd),MALLOC_CAP_SPIRAM);
  if(!queue)queue=xQueueCreate(16,sizeof(Cmd));
  sdBegin();
  if(xTaskCreatePinnedToCoreWithCaps(run,"audio",8192,nullptr,2,nullptr,1,MALLOC_CAP_SPIRAM)!=pdPASS)
    xTaskCreatePinnedToCore(run,"audio",6144,nullptr,2,nullptr,1);
  return sdOk;
}
}  // namespace audio
