// Host preview of the start-up film (src/birth.h) and the flow of faces (src/reel.h).
//   c++ -std=c++17 -O2 -include cstring -o /tmp/dogus tools/dogus.cpp
//   /tmp/dogus out.ppm film 0 5.6 48        /tmp/dogus out.ppm 3 60 75 48   (face 3, seconds 60..75)
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <cstdint>
#include <vector>
#include "../src/atlas.h"
#include "../src/idle.h"
#include "../src/birth.h"
static city::Raster<240> dev;
int main(int argc,char** argv){
  const bool film=argv[2][0]=='f';const int face=atoi(argv[2]);
  const float from=atof(argv[3]),to=atof(argv[4]);const int n=atoi(argv[5]),across=8,rows=(n+across-1)/across;
  std::vector<unsigned char> out(size_t(across)*240*rows*240*3);
  static city::birth::Pose p;
  for(int i=0;i<n;i++){
    const float t=from+(to-from)*i/std::max(1,n-1);
    if(film){city::birth::pose(p,t);city::birth::draw(dev,0,97,p);city::birth::draw(dev,97,240,p);}
    else{const auto l=city::reel::life(t);const int f=face<0?i%city::reel::faceCount:face;city::reel::draw(dev,0,97,f,l,t);city::reel::draw(dev,97,240,f,l,t);}
    for(int y=0;y<240;y++)for(int x=0;x<240;x++){
      const float dx=x-119.5f,dy=y-119.5f;const unsigned c=dx*dx+dy*dy>14520?0x303030:dev.pixels[y*240+x];
      const size_t o=(size_t((i/across)*240+y)*across*240+(i%across)*240+x)*3;out[o]=c>>16;out[o+1]=c>>8;out[o+2]=c;}
  }
  FILE* g=fopen(argv[1],"wb");fprintf(g,"P6 %d %d 255\n",across*240,rows*240);fwrite(out.data(),1,out.size(),g);fclose(g);
}
