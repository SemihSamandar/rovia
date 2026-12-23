// Host preview of the maket map, with the card's own drawing code.
//   c++ -std=c++17 -O2 -include cstring -o /tmp/maket tools/maket/onizle.cpp
//   /tmp/maket out.ppm "metre,light,mode[,time];..."
// light 0 day, 1 night, 2 dusk; mode 0 walk, 1 plan, 2+i the portrait of model i,
// -1-i the portrait of place i (spots in maket_data.h).
#include <cstdio>
#include <cstdlib>
#include <string>
#include "../../src/atlas.h"
#include "../../src/captions.h"
#include "../../src/overlay.h"
#include "../../src/turn.h"
#include "../../src/maket.h"
static city::Raster<240> dev;
static std::vector<unsigned char> load(const char* name){
  std::vector<unsigned char> m;FILE* f=fopen(name,"rb");if(!f)exit(1);
  fseek(f,0,SEEK_END);size_t n=ftell(f);rewind(f);m.resize(n);if(fread(m.data(),1,n,f)!=n)exit(2);fclose(f);return m;
}
int main(int argc,char** argv){
  using namespace city;using namespace city::maket;
  auto a=load("data/maket.bin"),b=load("data/yapilar.bin");ground=a.data();solids=b.data();
  std::vector<std::vector<float>> shots;
  for(char* tok=strtok(argv[2],";");tok;tok=strtok(nullptr,";")){
    std::vector<float> v;char* e=tok;while(*e){v.push_back(strtof(e,&e));if(*e==',')e++;}
    v.resize(5);shots.push_back(v);
  }
  const int n=int(shots.size()),across=n>8?5:n>3?4:n,Z=n>8?2:n>1?2:4,rows=(n+across-1)/across;
  std::vector<unsigned char> out(size_t(across)*240*Z*rows*240*Z*3);
  static Frame f;
  for(int i=0;i<n;i++){
    float m=shots[i][0];const int mode=int(shots[i][2]);
    Scene s;s.light=int(shots[i][1]);s.time=shots[i][3]?shots[i][3]:2;
    V p=place(m);s.x=p.x;s.y=p.y;s.metre=m;s.facing=heading(m,1);s.beam=true;
    int next=5;for(int j=0;j<6;j++)if(stops[j]>m+1){next=j;break;}
    s.target=describe(models[next].x,models[next].y);
    s.left=stops[next]-m;
    Maneuver t=nextTurn(m,1);s.side=t.side;s.turnIn=t.distance;
    s.cam=walkCam(p.x,p.y,s.facing);
    if(mode==1){s.plan=true;s.cam=planCam(p.x,p.y,s.target);s.grow=planGrow(s.cam);}
    if(mode>1){int k=mode-2;s.show=1;s.arrived=k%2;s.target=describe(models[k].x,models[k].y);s.cam=portraitCam(s.target,.4f,s.time);}
    if(mode<0){const Spot& q=spots[-1-mode];s.show=1;s.target=describe(q.x,q.y);s.cam=portraitCam(s.target,.4f,s.time);}
    f.s=s;f.since=1.1f;prepare(f,240);
    std::fill(dev.depth,dev.depth+240*240,0);
    drawBase(dev,f,0,97,0);drawBase(dev,f,97,240,1);drawTop(dev,f,0,97,0);drawTop(dev,f,97,240,1);
    for(int y=0;y<240*Z;y++)for(int x=0;x<240*Z;x++){
      float dx=x/float(Z)-119.5f,dy=y/float(Z)-119.5f;
      unsigned c=dx*dx+dy*dy>120.5f*120.5f?0x202020:dev.pixels[(y/Z)*240+x/Z];
      size_t o=(size_t((i/across)*240*Z+y)*across*240*Z+(i%across)*240*Z+x)*3;
      out[o]=c>>16;out[o+1]=c>>8;out[o+2]=c;
    }
  }
  FILE* g=fopen(argv[1],"wb");fprintf(g,"P6 %d %d 255\n",across*240*Z,rows*240*Z);fwrite(out.data(),1,out.size(),g);fclose(g);
}
