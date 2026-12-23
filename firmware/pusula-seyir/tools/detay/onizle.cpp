// Host preview of the detailed map, with the card's own renderer.
//   c++ -std=c++17 -O2 -o /tmp/onizle tools/detay/onizle.cpp && /tmp/onizle out.ppm "metre,stop,show,turn;..."
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>
#include "../../src/atlas.h"
#include "../../src/captions.h"
#include "../../src/overlay.h"
#include "../../src/detay_view.h"
#include "../../src/idle.h"
static city::Raster<240> dev;
int main(int argc,char** argv){
  // shot: metre,stop,show,turn,light,map (map 0 = detailed, 1 = plain map in the 3D chase view,
  // 2 = the eyes: time, greeting 0..1, mood 0..12, seconds since the button was used (0 = long ago))
  auto load=[](const char* name){
    std::vector<unsigned char> m;FILE* f=fopen(name,"rb");if(!f)exit(1);
    fseek(f,0,SEEK_END);size_t n=ftell(f);rewind(f);m.resize(n);if(fread(m.data(),1,n,f)!=n)exit(2);fclose(f);return m;};
  std::vector<unsigned char> mesh=load("data/istanbul-detay.bin"),plain=load("data/istanbul-tiles.bin");
  dev.indexDetay=city::buildIndex(mesh.data(),mesh.size());
  dev.index=city::buildIndex(plain.data(),plain.size());
  std::vector<std::vector<float>> shots;
  for(char* tok=strtok(argv[2],";");tok;tok=strtok(nullptr,";")){
    std::vector<float> v;char* e=tok;
    while(*e){v.push_back(strtof(e,&e));if(*e==',')e++;}
    v.resize(6);shots.push_back(v);
  }
  const int across=shots.size()>9?5:3;
  int cols=std::min<int>(across,shots.size()),rows=(shots.size()+across-1)/across,S=2;
  std::vector<unsigned char> out(cols*240*S*rows*240*S*3);
  for(size_t i=0;i<shots.size();i++){
    float s=shots[i][0];int stop=int(shots[i][1]),light=int(shots[i][4]);
    if(shots[i][5]==2){
      // face: time, greeting 0..1
      city::eyes::Look k;k.mood=k.from=int(shots[i][2]);k.greet=shots[i][1];k.since=shots[i][0]<9?9:shots[i][0];
      if(shots[i][3]>0)k.hint=shots[i][3];
      city::face(dev,shots[i][0],k);
    }else if(shots[i][5]==1){
      dev.detay=false;dev.squash=.3f;dev.solidFrom=size_t(-1);
      dev.cam.setupView(s,0,.31f,13.0f*.9f,18.3f*.9f,2*atanf(120/146.f),330,1,240);
      dev.routeWidth=3.6f;dev.routeBehind=40;dev.lower=true;
      dev.pen(0,240,0).scene(plain.data(),plain.size(),s,1,light,2.f);
    }else{
      city::detayCamera(dev,s,1,0,0,shots[i][2],stop,shots[i][3]);
      dev.pen(0,240,0).scene(mesh.data(),mesh.size(),s,1,light,2.f);
      if(shots[i][2]>.5f)city::detayStory(dev,stop,1.3f);
      city::detayPins(dev,0,stop,shots[i][2]>.5f?stop:-1,1);
    }
    if(shots[i][5]>2)city::iris(dev,shots[i][5]-3);
    for(int y=0;y<240*S;y++)for(int x=0;x<240*S;x++){
      unsigned c=dev.pixels[(y/S)*240+x/S];
      size_t o=(((i/across)*240*S+y)*cols*240*S+(i%across)*240*S+x)*3;
      out[o]=c>>16;out[o+1]=c>>8;out[o+2]=c;
    }
  }
  FILE* g=fopen(argv[1],"wb");fprintf(g,"P6 %d %d 255\n",cols*240*S,rows*240*S);fwrite(out.data(),1,out.size(),g);fclose(g);
}
