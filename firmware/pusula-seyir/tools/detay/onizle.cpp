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
static city::Raster<240> dev;
int main(int argc,char** argv){
  FILE* f=fopen("data/istanbul-detay.bin","rb");if(!f)return 1;
  fseek(f,0,SEEK_END);size_t n=ftell(f);rewind(f);
  std::vector<unsigned char> mesh(n);if(fread(mesh.data(),1,n,f)!=n)return 2;fclose(f);
  dev.indexDetay=city::buildIndex(mesh.data(),n);
  std::vector<std::vector<float>> shots;
  for(char* tok=strtok(argv[2],";");tok;tok=strtok(nullptr,";")){
    std::vector<float> v;char* e=tok;
    while(*e){v.push_back(strtof(e,&e));if(*e==',')e++;}
    v.resize(4);shots.push_back(v);
  }
  int cols=std::min<int>(3,shots.size()),rows=(shots.size()+2)/3,S=2;
  std::vector<unsigned char> out(cols*240*S*rows*240*S*3);
  for(size_t i=0;i<shots.size();i++){
    float s=shots[i][0];int stop=int(shots[i][1]);
    city::detayCamera(dev,s,1,0,0,shots[i][2],stop,shots[i][3]);
    dev.pen(0,240,0).scene(mesh.data(),n,s,1,city::detayLight,2.f);
    if(shots[i][2]>.5f)city::detayStory(dev,stop,1.3f);
    city::detayPins(dev,0,stop,shots[i][2]>.5f?stop:-1,1);
    for(int y=0;y<240*S;y++)for(int x=0;x<240*S;x++){
      unsigned c=dev.pixels[(y/S)*240+x/S];
      size_t o=(((i/3)*240*S+y)*cols*240*S+(i%3)*240*S+x)*3;
      out[o]=c>>16;out[o+1]=c>>8;out[o+2]=c;
    }
  }
  FILE* g=fopen(argv[1],"wb");fprintf(g,"P6 %d %d 255\n",cols*240*S,rows*240*S);fwrite(out.data(),1,out.size(),g);fclose(g);
}
