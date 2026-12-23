#pragma once
#include "eyes.h"
// What the card shows around the map: the eyes (eyes.h) while no phone is
// connected, their greeting when one connects, and the opening of the map.
//   iris(r, open)         over a drawn map: covers everything outside a circle
//                         that grows with open 0..1, so the map opens from the
//                         centre (and closes again when the phone leaves).
namespace city {
namespace idle {
inline float ease(float t){t=clamp(t,0,1);return t*t*(3-2*t);}
inline unsigned back(int y,int N){   // night blue, a little lighter toward the bottom
  int w=y*256/N;
  return ((10+(12*w>>8))<<16)|((22+(26*w>>8))<<8)|(48+(42*w>>8));
}
template<int N> void ring(Raster<N>& r,float cx,float cy,float rad,float width,Color c){
  if(rad<=0||width<=.2f)return;
  const int n=40;
  for(int i=0;i<n;i++){
    float a0=i*6.2832f/n,a1=(i+1)*6.2832f/n;
    r.stroke({cx+rad*cosf(a0),cy+rad*sinf(a0)},{cx+rad*cosf(a1),cy+rad*sinf(a1)},width,c);
  }
}
}
// Whole screen on one core (host preview); the card draws two bands itself.
template<int N> void face(Raster<N>& r,float time,const eyes::Look& look){eyes::draw(r,0,N,eyes::pose(time,look));}
template<int N> void iris(Raster<N>& r,float open){
  using namespace idle;
  if(open>=1)return;
  float R=ease(open)*N*.72f,c=N*.5f;
  for(int y=0;y<N;y++){
    float dy=y+.5f-c;
    Color b=rgb(back(y,N));
    if(fabsf(dy)>=R){r.span(y,0,N-1,b);continue;}
    float half=sqrtf(R*R-dy*dy);
    r.span(y,0,int(c-half)-1,b);r.span(y,int(c+half)+1,N-1,b);
  }
  if(R>2&&R<N*.5f)ring(r,c,c,R,1.6f*N/240,rgb(0x41c8ff));
}
}
