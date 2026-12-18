#pragma once
// Rovia <-> Pusula link helpers: tiny JSON field readers and GPS -> route metre.
// The message format is described in docs/PROTOKOL.md.
#include <string.h>
#include <stdlib.h>
#include <math.h>
namespace rovia {
// Value of "key" in a flat JSON object, or nullptr. Points at the first
// character after the colon (and opening quote for strings).
inline const char* field(const char* js,const char* key){
  char pat[24];
  size_t n=strlen(key);
  if(n+3>sizeof pat)return nullptr;
  pat[0]='"';memcpy(pat+1,key,n);pat[n+1]='"';pat[n+2]=0;
  const char* p=strstr(js,pat);
  if(!p)return nullptr;
  p+=n+2;
  while(*p==' '||*p==':')p++;
  if(*p=='"')p++;
  return p;
}
inline bool number(const char* js,const char* key,float& out){
  const char* p=field(js,key);
  if(!p)return false;
  char* end;double v=strtod(p,&end);
  if(end==p)return false;
  out=float(v);return true;
}
inline bool number(const char* js,const char* key,double& out){
  const char* p=field(js,key);
  if(!p)return false;
  char* end;double v=strtod(p,&end);
  if(end==p)return false;
  out=v;return true;
}
// Copies a string value into out (without quotes).
inline bool text(const char* js,const char* key,char* out,size_t size){
  const char* p=field(js,key);
  if(!p||!size)return false;
  size_t i=0;
  while(p[i]&&p[i]!='"'&&p[i]!=','&&p[i]!='}'&&i+1<size){out[i]=p[i];i++;}
  out[i]=0;
  return i>0;
}
// Map coordinates used by data/route.json: metres east and north of
// 28.98 E, 41.008 N.
constexpr double originLon=28.98,originLat=41.008,unitsLon=84090,unitsLat=111055;
inline void toLocal(double lat,double lon,float& x,float& y){
  x=float((lon-originLon)*unitsLon);
  y=float((lat-originLat)*unitsLat);
}
inline void toGeo(float x,float y,double& lat,double& lon){
  lon=originLon+x/unitsLon;
  lat=originLat+y/unitsLat;
}
struct Fix {float metre,offset;};
// Nearest point of the route polyline to (x,y). Prefers the stretch near
// `hint` (the last known metre) so a footpath that passes close to an earlier
// part of the route does not pull the walker back.
inline Fix project(float x,float y,float hint){
  Fix best{0,1e9f},near{0,1e9f};
  const city::Track& tr=city::walkTrack;
  for(int i=1;i<tr.n;i++){
    const float *p=tr.pts[i-1],*q=tr.pts[i];
    float dx=q[0]-p[0],dy=q[1]-p[1],len2=dx*dx+dy*dy;
    float t=len2>0?((x-p[0])*dx+(y-p[1])*dy)/len2:0;
    t=t<0?0:t>1?1:t;
    float ex=p[0]+t*dx-x,ey=p[1]+t*dy-y,d=sqrtf(ex*ex+ey*ey);
    float m=p[2]+t*(q[2]-p[2]);
    if(d<best.offset)best={m,d};
    if(fabsf(m-hint)<180&&d<near.offset)near={m,d};
  }
  return near.offset<best.offset+25?near:best;
}
}
