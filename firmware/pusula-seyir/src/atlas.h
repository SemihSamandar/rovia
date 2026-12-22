#pragma once
#include <stdint.h>
#include <math.h>
#include <algorithm>
#include <vector>
#ifdef ESP_PLATFORM
#include <esp_attr.h>
#define CITY_HOT IRAM_ATTR
#else
#define CITY_HOT
#endif
// Local flat ENU, metres east and north from the reference in data/route.json.
// OSM geometry (c) OpenStreetMap contributors, ODbL 1.0.
namespace city {
#include "path.h"
constexpr int count=sizeof(route)/sizeof(route[0]);
const float pilotLength=route[count-1][2],stride=.72f;
// The same route moved to the middle of the street (tools/center.py), for
// drawing only: the camera, the walker and the route ribbon. Distances along
// it are those of the route, so place(s) is where sample(s) is drawn.
#include "street.h"
constexpr int streetCount=sizeof(street)/sizeof(street[0]);
// Active path, points {east, north, metres from the start}. By default the
// built-in pilot walk (path.h, drawn along street.h). Rovia can replace both
// with its walking route to the next stop (main.cpp). Pilot-only framing
// (stop sites, zoom per stretch) applies only while walkTrack.pilot is set.
struct Track{const float (*pts)[3];int n;float len;bool pilot;};
inline Track walkTrack{route,count,pilotLength,true};
inline Track drawTrack{street,streetCount,pilotLength,true};
inline float length=pilotLength;
inline bool pilot(){return walkTrack.pilot;}
// Landmark shown at the end of a Rovia route (index into sites), or -1.
inline int targetSite=-1;
const float stops[]={0,312,882,1270,1770,2568};
const float sites[][3]={{4.52f,58.17f,56},{-23,380,7},{-267.3f,801.9f,12.75f},{-657,981,34},{-594.5f,1340,.55f},{-486.6f,1958.4f,62.59f}};
struct V{float x,y,z; V(float u=0,float v=0,float w=0):x(u),y(v),z(w){} };
float clamp(float a,float b,float c){return a<b?b:a>c?c:a;}
// a/b. The ESP32-S3 FPU has no divide instruction and GCC calls the ROM
// soft-float __divsf3 (~100+ cycles). Use the hardware reciprocal estimate with
// two Newton steps instead; the result is within an ulp or two of a/b.
#ifdef ESP_PLATFORM
__attribute__((always_inline)) inline float fdiv(float a,float b){
  float r;__asm__("recip0.s %0,%1":"=f"(r):"f"(b));
  r=r*(2.f-b*r);r=r*(2.f-b*r);
  return a*r;
}
#else
inline float fdiv(float a,float b){return a/b;}
#endif
// int(ceilf(x)) without the library call. Same result for |x| < 2^31.
__attribute__((always_inline)) inline int iceil(float x){int i=int(x);return i+(float(i)<x);}
V along(const Track& tr,float s){
  s=clamp(s,0,tr.len);
  int k=1;
  while(k+1<tr.n&&tr.pts[k][2]<s)++k;
  const float *p=tr.pts[k-1],*q=tr.pts[k];
  if(q[2]<=p[2])return {q[0],q[1],0};
  float t=(s-p[2])/(q[2]-p[2]);
  return {p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1]),0};
}
V sample(float s){return along(walkTrack,s);}
float bearing(float s,int dir){
  V a=sample(s-14*dir),b=sample(s+26*dir);
  return atan2f(b.x-a.x,b.y-a.y);
}
V place(float s){return along(drawTrack,s);}
float heading(float s,int dir){
  V a=place(s-14*dir),b=place(s+26*dir);
  return atan2f(b.x-a.x,b.y-a.y);
}
// Camera space for the perspective views: right, up, forward (metres).
struct C3{float x,y,z;};
int zone(float s){return !pilot()?5:s<255?0:s<780?1:s<1120?2:s<1640?3:s<2280?4:5;}
constexpr float defaultPitch=.555f;
inline float overviewRadius(float s){
  if(!pilot())return 185;
  return 185+45*clamp((s-1490)/235,0,1)-45*clamp((s-2030)/220,0,1)-75*clamp((s-2340)/210,0,1);
}
inline float walkRadius(float s){
  if(!pilot())return 108;
  return 121-16*clamp((s-165)/120,0,1)+35*clamp((s-1490)/235,0,1)-35*clamp((s-2030)/220,0,1)-26*clamp((s-2340)/210,0,1);
}
inline float focus(float s,float center,float distance){
  if(!pilot())return 0;
  float t=clamp(1-fabsf(s-center)/distance,0,1);
  return t*t*(3-2*t);
}
struct Camera {
  float x,y,sn,cs,c,t,k,ax,ay,a;
  // Perspective view ("seyir", as in Seyir.html): eye at (x,y,eh) looking along
  // bearing a, pitched down by asin(sp); focal length f px, image centre (cx,cy).
  bool persp=false;
  float eh=0,sp=0,cp=1,f=1,cx=0,cy=0,nearZ=.4f,farZ=400,fogStart=150,aq=0;
  void setup(float s,float shift,float pitch,float radius,int dir,int size){
    persp=false;
    V loc=sample(s);
    x=loc.x;y=loc.y;
    float tower=focus(s,2570,105);
    float nearStart=pilot()?clamp((218-s)/87,0,1):0;
    float frame=clamp((overviewRadius(s)-radius)/(overviewRadius(s)-walkRadius(s)),0,1);
    a=bearing(s,dir)+shift+.165f*nearStart*frame;sn=sinf(a);cs=cosf(a);
    c=cosf(pitch);t=sinf(pitch);k=size*.5f/radius;
    float bias=.195f*nearStart+.224f*focus(s,314,109)+.145f*focus(s,885,119)-.17f*focus(s,1265,129)-.112f*tower;
    ax=size*(.5f-dir*(.070f*clamp(1-s/250,0,1)*(1-frame)+bias*frame));
    ay=size*(dir>0?.67f+frame*(.048f+.047f*nearStart+.05f*tower):.48f-.13f*nearStart*frame);
  }
  // Perspective camera `back` metres behind the walker at route distance s,
  // `height` metres above the ground. back=0 is the walker's own eyes.
  void setupView(float s,float shift,float pitch,float height,float back,float fov,float far,int dir,int size){
    float b=heading(s,dir)+shift;
    V loc=place(s);
    setupPose(loc.x-back*sinf(b),loc.y-back*cosf(b),height,b,pitch,fov,far,size,loc);
  }
  // Perspective camera at (px,py,height) looking along `bearing`, pitched down.
  // `loc` is the walker, for the puck on the ground.
  void setupPose(float px,float py,float height,float bearing,float pitch,float fov,float far,int size,V loc){
    persp=true;
    a=bearing;sn=sinf(a);cs=cosf(a);
    x=px;y=py;eh=height;
    sp=sinf(pitch);cp=cosf(pitch);t=sp;c=cp;
    f=size*.5f/tanf(fov*.5f);cx=size*.5f;cy=size*.5f;k=size/240.f;
    farZ=far;fogStart=far*.38f;
    V u=project(loc.x,loc.y,0);ax=u.x;ay=u.y;aq=u.z;
  }
  CITY_HOT C3 view(float east,float north,float h) const {
    float dx=east-x,dy=north-y,dh=h-eh,yf=dx*sn+dy*cs;
    return {dx*cs-dy*sn,yf*sp+dh*cp,yf*cp-dh*sp};
  }
  // z of the result is 1/depth, which is affine in screen space.
  CITY_HOT V screen(C3 v) const {
    float q=fdiv(1.f,v.z);
    return {cx+f*v.x*q,cy-f*v.y*q,q};
  }
  // Behind the near plane, z is -1.
  CITY_HOT V project(float east,float north,float h) const {
    if(persp){
      C3 v=view(east,north,h);
      if(v.z<nearZ)return {0,0,-1};
      return screen(v);
    }
    float dx=east-x,dy=north-y,f=dx*sn+dy*cs;
    return {ax+(dx*cs-dy*sn)*k,ay-(t*f+c*h)*k,32000+(h*t-f*c)*30};
  }
};
// 16-bit depth key for a perspective 1/depth: the top half of the float. Positive
// floats order like their bits, so this keeps ~0.8 % relative precision at any
// distance (a linear 16-bit 1/z would merge everything beyond ~100 m).
__attribute__((always_inline)) inline uint16_t depthKey(float q){
  union{float f;uint32_t u;} b{q};
  return uint16_t(b.u>>16);
}
struct Patch {int16_t x0,y0,x1,y1;uint16_t nv,nf;};
struct Point{int16_t x,y,z;};
struct Face{uint16_t a,b,c;uint8_t red,green,blue,pad;};
static_assert(sizeof(Face)==10&&sizeof(Patch)==12&&sizeof(Point)==6,"data packing");
// Vertex buffer per core. data/istanbul-tiles.bin keeps every tile under this.
constexpr int maxVertices=1024;
// Optional RAM copy of every patch's bounding box, so culling does not have to
// fetch each patch header from flash. Same order as the stream.
struct PatchRef {int16_t x0,y0,x1,y1;uint32_t offset:21,top:11;};  // offset: in 2 bytes (4 MB); top: highest vertex, 0.05 m
inline std::vector<PatchRef> buildIndex(const unsigned char* stream,size_t bytes){
  std::vector<PatchRef> refs;
  size_t k=0,n=0;
  while(k<bytes){auto &p=*reinterpret_cast<const Patch*>(stream+k);k+=sizeof(Patch)+p.nv*sizeof(Point)+p.nf*sizeof(Face);n++;}
  refs.reserve(n);  // exact size: the heap has no room for vector growth
  k=0;
  while(k<bytes){
    auto &p=*reinterpret_cast<const Patch*>(stream+k);
    auto vv=reinterpret_cast<const Point*>(stream+k+sizeof(Patch));
    int top=0;
    for(int j=0;j<p.nv;j++)top=std::max(top,int(vv[j].z));
    PatchRef ref{p.x0,p.y0,p.x1,p.y1,0,0};
    ref.offset=uint32_t(k/2);ref.top=uint32_t(std::min(top,2047));
    refs.push_back(ref);
    k+=sizeof(Patch)+p.nv*sizeof(Point)+p.nf*sizeof(Face);
  }
  return refs;
}
#ifdef ARDUINO
using Color=uint16_t;
inline Color rgb(unsigned c){return ((c>>8)&0xf800)|((c>>5)&0x7e0)|((c>>3)&31);}
#else
using Color=uint32_t;
inline Color rgb(unsigned c){return c;}
#endif
inline Color shade(unsigned r,unsigned g,unsigned b,int light){
  if(light==1){
    if(b>r+28)return rgb(0x1c5479);
    if(g>r+18)return rgb((r/4<<16)|(g/3<<8)|(b/3+17));
    if(r>g+20)return rgb((r*7/8<<16)|(g*3/4<<8)|(b*2/3));
    return rgb((r*3/10<<16)|(g*34/100<<8)|(b*37/100+26));
  }
  if(light==2)return rgb((r<<16)|(g*95/100<<8)|(b*85/100));
  return rgb((r<<16)|(g<<8)|b);
}
// Light 3 is the detailed map ("detay"): its tiles carry the demo's sunset colours as they are.
constexpr int detayLight=3;
inline Color groundColor(int light){return light==detayLight?rgb(0x6b5a7e):shade(233,231,222,light);}
#include "detay.h"
// Sky (zenith, horizon) per light theme; the horizon colour is also the haze.
inline void skyColors(int light,unsigned& zenith,unsigned& horizon){
  if(light==detayLight){zenith=0x4d56ac;horizon=0x9b7396;}
  else if(light==1){zenith=0x0a1626;horizon=0x2a4660;}
  else if(light==2){zenith=0x86acd2;horizon=0xe6dccb;}
  else{zenith=0x6fa6dc;horizon=0xd6e5f1;}
}
#ifdef ARDUINO
// a*(256-w)/256 + b*w/256 per RGB565 channel (w 0..256, in steps of 8). Green
// moves to the top half so no channel carries into another while multiplying.
inline Color mix(Color a,Color b,int w){
  uint32_t x=(a|uint32_t(a)<<16)&0x07e0f81fu,y=(b|uint32_t(b)<<16)&0x07e0f81fu;
  uint32_t k=uint32_t(w)>>3,m=((x*(32-k)+y*k)>>5)&0x07e0f81fu;
  return Color(m|m>>16);
}
#else
inline Color mix(Color a,Color b,int w){
  unsigned rb=((a&0xff00ff)*(256-w)+(b&0xff00ff)*w)>>8,g=((a&0xff00)*(256-w)+(b&0xff00)*w)>>8;
  return Color((rb&0xff00ff)|(g&0xff00));
}
#endif
template <int N> struct Raster;
// Draws into the rows [y0,y1) of a Raster. Two pens with disjoint bands run on
// the two CPU cores at the same time; each has its own vertex buffer.
template <int N>
struct Pen{
  Raster<N>& r;
  int y0,y1;
  V* projected;
  bool twoSided=false;  // route ribbon: draw both windings
  CITY_HOT inline void span(int y,int left,int right,Color color){
    if(y<y0||y>=y1||left>=N||right<0||left>right)return;
    std::fill(r.pixels+y*N+std::max(left,0),r.pixels+y*N+std::min(right+1,N),color);
  }
  CITY_HOT void circle(float x,float y,float rad,Color color){
    for(int j=std::max(y0,iceil(y-rad));j<=std::min(y1-1,int(floorf(y+rad)));j++){
      float d=sqrtf(std::max(0.f,rad*rad-(j-y)*(j-y)));
      span(j,iceil(x-d),int(floorf(x+d)),color);
    }
  }
  void stroke(V a,V b,float radius,Color color){
    if(std::max(a.x,b.x)<-radius||std::max(a.y,b.y)<-radius||
       std::min(a.x,b.x)>N+radius||std::min(a.y,b.y)>N+radius)return;
    if(std::max(a.y,b.y)+radius<y0||std::min(a.y,b.y)-radius>=y1)return;
    float dx=b.x-a.x,dy=b.y-a.y;
    int steps=std::max(1,iceil(sqrtf(dx*dx+dy*dy)/std::max(1.f,radius*.33f)));
    float inv=1.f/steps;
    for(int i=0;i<=steps;++i){
      float t=i*inv;
      circle(a.x+t*dx,a.y+t*dy,radius,color);
    }
  }
  CITY_HOT void triangle(V a,V b,V c,Color color,bool overlay=false){
    if((a.x<0&&b.x<0&&c.x<0)||(a.x>=N&&b.x>=N&&c.x>=N))return;
    if((a.y<y0&&b.y<y0&&c.y<y0)||(a.y>=y1&&b.y>=y1&&c.y>=y1))return;
    // Closed building meshes: faces with positive screen area look away from the camera.
    if(!overlay&&r.cullBack&&!twoSided&&(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y)>0)return;
    if(a.y>b.y)std::swap(a,b);
    if(a.y>c.y)std::swap(a,c);
    if(b.y>c.y)std::swap(b,c);
    int start=std::max(y0,iceil(a.y)),end=std::min(y1,iceil(c.y));
    if(start>=end)return;
    float x=b.x-a.x,y=b.y-a.y,u=c.x-a.x,v=c.y-a.y,D=x*v-u*y;
    if(fabsf(D)<.0001f)return;
    float across=fdiv((b.z-a.z)*v-(c.z-a.z)*y,D),down=fdiv((c.z-a.z)*x-(b.z-a.z)*u,D);
    float ac=fdiv(u,v),ab=y>0?fdiv(x,y):0,bc=v>y?fdiv(u-x,v-y):0;
    Color* px=r.pixels;uint16_t* dp=r.depth;
    for(int iy=start;iy<end;iy++){
      float l=a.x+(iy-a.y)*ac,rr=iy<b.y?a.x+(iy-a.y)*ab:b.x+(iy-b.y)*bc;
      if(l>rr)std::swap(l,rr);
      if(rr<=0||l>=N)continue;
      int i=std::max(0,iceil(l)),j=std::min(N,iceil(rr));
      if(i>=j)continue;
      if(overlay){span(iy,i,j-1,color);continue;}
      float z=a.z+(iy-a.y)*down+(i-a.x)*across;
      int p=iy*N+i;
      if(r.cam.persp){
        for(;i<j;i++,p++,z+=across){
          uint16_t key=depthKey(z);
          if(key>=dp[p]){px[p]=color;dp[p]=key;}
        }
      }else{
        for(;i<j;i++,p++,z+=across){
          if(z>=dp[p]){px[p]=color;dp[p]=uint16_t(clamp(z,0,65535));}
        }
      }
    }
  }
  // Perspective triangle in camera space, clipped against the near plane.
  CITY_HOT void clipped(C3 a,C3 b,C3 c,Color color){
    const Camera& cam=r.cam;
    const float n=cam.nearZ;
    if(a.z>=n&&b.z>=n&&c.z>=n){triangle(cam.screen(a),cam.screen(b),cam.screen(c),color);return;}
    if(a.z<n&&b.z<n&&c.z<n)return;
    C3 in[3]={a,b,c},out[4];int m=0;
    for(int i=0;i<3;i++){
      C3 P=in[i],Q=in[(i+1)%3];
      bool pin=P.z>=n,qin=Q.z>=n;
      if(pin)out[m++]=P;
      if(pin!=qin){float t=(n-P.z)/(Q.z-P.z);out[m++]={P.x+t*(Q.x-P.x),P.y+t*(Q.y-P.y),n};}
    }
    V v0=cam.screen(out[0]),v1=cam.screen(out[1]),v2=cam.screen(out[2]);
    triangle(v0,v1,v2,color);
    if(m==4)triangle(v0,v2,cam.screen(out[3]),color);
  }
  void worldTri(float ax,float ay,float ah,float bx,float by,float bh,float cx,float cy,float ch,Color color){
    const Camera& cam=r.cam;
    clipped(cam.view(ax,ay,ah),cam.view(bx,by,bh),cam.view(cx,cy,ch),color);
  }
  // Sky gradient above the horizon, ground fading into haze below it.
  void background(int light){
    const Camera& cam=r.cam;
    unsigned zen,hor;skyColors(light,zen,hor);
    Color sky0=rgb(zen),haze=rgb(hor),ground=groundColor(light);
    // Detailed map: the demo's sunset. Three-colour sky, a low sun, two mountain ridges.
    const bool dusk=light==detayLight;
    const float hz=std::max(10.f,cam.cy-cam.f*cam.sp/cam.cp);
    const Color top=rgb(0x4d56ac),middle=rgb(0xf68892),base=rgb(0xffce8a);
    for(int y=y0;y<y1;y++){
      if(dusk&&y<hz){
        float t=y/hz;
        Color c=t<.68f?mix(top,middle,int(256*t/.68f)):mix(middle,base,int(256*(t-.68f)/.32f));
        std::fill(r.pixels+y*N,r.pixels+(y+1)*N,c);
        continue;
      }
      float v=(cam.cy-(y+.5f))/cam.f,dh=v*cam.cp-cam.sp,yf=v*cam.sp+cam.cp;
      Color c;
      if(dh<-1e-4f){
        float dist=cam.eh/(-dh)*yf;
        c=mix(ground,haze,int(200*clamp((dist-cam.fogStart)/(cam.farZ-cam.fogStart),0,1)));
      }else c=mix(haze,sky0,int(255*clamp(dh*2.2f,0,1)));
      std::fill(r.pixels+y*N,r.pixels+(y+1)*N,c);
    }
    if(!dusk||hz<=y0-2)return;
    const float kk=N/240.f,sunA=-.32f-cam.a;
    if(cosf(sunA)>0){
      float sx=cam.cx+cam.f*sinf(sunA),sy=hz-23*kk;
      circle(sx,sy,14*kk,rgb(0xffefd0));
      span(int(sy+6*kk),int(sx-12*kk),int(sx+12*kk),rgb(0xffb486));
      span(int(sy+10*kk),int(sx-10*kk),int(sx+10*kk),rgb(0xffb486));
    }
    // Ridge heights come from a table over the whole turn (detay.h).
    const float perPx=.0057f/kk,step=6.2831853f/detayRidgeN;
    for(int j=0;j<2;j++){
      Color c=rgb(j?0x745f91:0xaf7296);
      for(int x=0;x<N;x++){
        float a=cam.a+(x-N*.5f)*perPx;
        int i=int(floorf(a/step))%detayRidgeN;if(i<0)i+=detayRidgeN;
        int from=std::max(y0,int(hz-detayRidge[j][i]*kk)),to=std::min(y1,int(hz)+1);
        for(int y=from;y<to;y++)r.pixels[y*N+x]=c;
      }
    }
  }
  CITY_HOT void map(const unsigned char* stream,size_t bytes,int light){
    if(r.cam.persp)background(light);
    else std::fill(r.pixels+y0*N,r.pixels+y1*N,groundColor(light));
    std::fill(r.depth+y0*N,r.depth+y1*N,0);
    const Camera& cam=r.cam;
    // Perspective culling planes: screen sides and this band's top and bottom rows.
    float kx=cam.cx/cam.f,nx=sqrtf(1+kx*kx);
    float v0=(cam.cy-y0)/cam.f,n0=sqrtf(1+v0*v0),v1=(cam.cy-y1)/cam.f,n1=sqrtf(1+v1*v1);
    unsigned zen,hor;skyColors(light,zen,hor);
    Color haze=rgb(hor);
    float fogSpan=fdiv(1.f,cam.farZ-cam.fogStart);
    const std::vector<PatchRef>& idx=r.detay?r.indexDetay:r.index;
    const PatchRef* ref=idx.empty()?nullptr:idx.data();
    size_t refs=idx.size(),next=0;
    auto end=stream+bytes;
    while(ref?next<refs:stream<end){
      const unsigned char* at=ref?stream+ref[next].offset*2u:nullptr;
      int16_t bx0,by0,bx1,by1;
      if(ref){bx0=ref[next].x0;by0=ref[next].y0;bx1=ref[next].x1;by1=ref[next].y1;next++;}
      else{auto &h=*reinterpret_cast<const Patch*>(stream);bx0=h.x0;by0=h.y0;bx1=h.x1;by1=h.y1;at=stream;
        stream+=sizeof(Patch)+h.nv*sizeof(Point)+h.nf*sizeof(Face);}
      if(cam.persp){
        float top=ref?ref[next-1].top*.05f:75.f;
        float hx=(bx1-bx0)*.05f,hy=(by1-by0)*.05f,hz=top*.5f+.5f;
        float rad=sqrtf(hx*hx+hy*hy+hz*hz);
        C3 c=cam.view((bx0+bx1)*.05f,(by0+by1)*.05f,hz);
        if(c.z+rad<cam.nearZ||c.z-rad>cam.farZ)continue;
        if(fabsf(c.x)-kx*c.z>rad*nx)continue;
        if(c.y-v0*c.z>rad*n0||v1*c.z-c.y>rad*n1)continue;
      }else{
        V ctr=cam.project((bx0+bx1)*.05f,(by0+by1)*.05f,0);
        float dx=(bx1-bx0)*.05f,dy=(by1-by0)*.05f;
        float halfW=cam.k*(fabsf(cam.cs)*dx+fabsf(cam.sn)*dy);
        float halfH=cam.k*cam.t*(fabsf(cam.sn)*dx+fabsf(cam.cs)*dy);
        if(ctr.x+halfW<0||ctr.x-halfW>=N||ctr.y+halfH<y0||ctr.y-halfH-cam.k*cam.c*75>=y1)continue;
      }
      auto &p=*reinterpret_cast<const Patch*>(at);
      if(p.nv>maxVertices)continue;
      auto vv=reinterpret_cast<const Point*>(at+sizeof(Patch));
      auto ff=reinterpret_cast<const Face*>(vv+p.nv);
      // The stop models of the detailed map always stand at full height.
      const bool low=r.lower&&next<=r.solidFrom;
      if(low){
        // Chase view, as in the browser simulator: buildings near the camera
        // and in the corridor between it and the walker sink smoothly, so the
        // walker and the route stay in view. Per vertex: ground stays put.
        for(int j=0;j<p.nv;j++){
          float x=vv[j].x*.1f,y=vv[j].y*.1f;
          projected[j]=cam.project(x,y,lowered(x,y,vv[j].z*.05f));
        }
      }else for(int j=0;j<p.nv;j++)projected[j]=cam.project(vv[j].x*.1f,vv[j].y*.1f,vv[j].z*.05f);
      if(!cam.persp){
        for(int j=0;j<p.nf;j++){
          const Face& f=ff[j];
          triangle(projected[f.a],projected[f.b],projected[f.c],shade(f.red,f.green,f.blue,light));
        }
        continue;
      }
      for(int j=0;j<p.nf;j++){
        const Face& f=ff[j];
        const V &A=projected[f.a],&B=projected[f.b],&C=projected[f.c];
        Color col=shade(f.red,f.green,f.blue,light);
        if(A.z<0||B.z<0||C.z<0){
          auto w=[&](int i){float x=vv[i].x*.1f,y=vv[i].y*.1f,h=vv[i].z*.05f;
                            return cam.view(x,y,low?lowered(x,y,h):h);};
          clipped(w(f.a),w(f.b),w(f.c),col);
          continue;
        }
        float dist=fdiv(3.f,A.z+B.z+C.z);
        if(dist>cam.fogStart)col=mix(col,haze,int(200*std::min(1.f,(dist-cam.fogStart)*fogSpan)));
        triangle(A,B,C,col);
      }
    }
  }
  // Height of a building vertex in the chase view (see scene).
  static constexpr float Lside0=6,Lside=24,Lfwd0=12,Lfwd=42,Lnear=30;
  CITY_HOT float lowered(float x,float y,float h) const {
    if(h<=0)return h;
    const Camera& cam=r.cam;
    float dx=x-cam.x,dy=y-cam.y,fwd=dx*cam.sn+dy*cam.cs,side=fabsf(dx*cam.cs-dy*cam.sn);
    // Istanbul's streets are far narrower than the simulator's, so the
    // corridor is wider here and every building a little lower (.8).
    h*=r.squash;
    if(fwd>=Lfwd||side>=Lside)return h;
    auto ease=[](float t){t=clamp(t,0,1);return t*t*(3-2*t);};
    float k=std::max(ease((side-Lside0)*(1/(Lside-Lside0))),ease((fwd-Lfwd0)*(1/(Lfwd-Lfwd0))));
    float d2=dx*dx+dy*dy;
    if(d2<Lnear*Lnear)k*=.3f+.7f*ease((sqrtf(d2)-4)*(1/(Lnear-4)));
    return h*k;
  }
  // Perspective route: a ribbon on the ground, hidden by buildings like any
  // other surface, with white chevrons moving along it.
  void ground(V a,V b,V c,V d,float h,Color color){
    worldTri(a.x,a.y,h,b.x,b.y,h,c.x,c.y,h,color);
    worldTri(a.x,a.y,h,c.x,c.y,h,d.x,d.y,h,color);
  }
  void ribbon(float s,int dir,float time){
    const Camera& cam=r.cam;
    twoSided=true;
    const float ahead=std::min(cam.farZ,520.f);
    // Walked part (grey), then the part ahead in layers: dark edge, blue body,
    // bright centre line. Higher layers win depth ties, so they stack cleanly.
    struct Layer{unsigned color;float width,height;};
    static const Layer layers[]={{0x8fa3c0,.5f,.6f},{0x0b3c9e,.5f,.6f},{0x1f6fff,.38f,.62f},{0x63dcff,.11f,.64f}};
    for(int pass=0;pass<4;pass++){
      if(pass==0&&r.routeBehind<=0)continue;
      const Layer& L=layers[pass];
      Color c=rgb(L.color);
      const float half=r.routeWidth*L.width+(pass==1?.15f:0);
      float lo=pass?0:-r.routeBehind,hi=pass?ahead:0,h=L.height;
      bool open=false;
      const Track& tr=drawTrack;
      for(int j=1;j<tr.n;j++){
        float p=(tr.pts[j-1][2]-s)*dir,q=(tr.pts[j][2]-s)*dir;
        if(std::max(p,q)<lo||std::min(p,q)>hi)continue;
        V A(tr.pts[j-1][0],tr.pts[j-1][1]),B(tr.pts[j][0],tr.pts[j][1]);
        // Trim the segment to [lo,hi] metres from the walker along the route.
        if(q==p)continue;
        auto at=[&](float d){float t=(d-p)/(q-p);return V(A.x+t*(B.x-A.x),A.y+t*(B.y-A.y));};
        V P=at(std::max(std::min(p,q),lo)),Q=at(std::min(std::max(p,q),hi));
        float dx=Q.x-P.x,dy=Q.y-P.y,len=sqrtf(dx*dx+dy*dy);
        if(len<.01f)continue;
        float nx=dy/len*half,ny=-dx/len*half;
        ground(V(P.x+nx,P.y+ny),V(Q.x+nx,Q.y+ny),V(Q.x-nx,Q.y-ny),V(P.x-nx,P.y-ny),h,c);
        // Round joint so corners do not show notches.
        if(open||j>1){
          V o=P;
          for(int i=0;i<8;i++){
            float a0=i*.785398f,a1=a0+.785398f;
            worldTri(o.x,o.y,h,o.x+half*cosf(a0),o.y+half*sinf(a0),h,o.x+half*cosf(a1),o.y+half*sinf(a1),h,c);
          }
        }
        open=true;
      }
    }
    // Chevrons every 9 m, drifting forward with time.
    Color w=rgb(0xffffff);
    const float half=r.routeWidth*.5f;
    for(float d=5+fmodf(time*4.5f,9);d<std::min(160.f,ahead);d+=9){
      float v=s+d*dir;
      if(v<1||v>length-1)break;
      V P=place(v),Q=place(v+dir);
      float dx=Q.x-P.x,dy=Q.y-P.y,len=sqrtf(dx*dx+dy*dy);
      if(len<1e-3f)continue;
      dx/=len;dy/=len;
      float rx=dy,ry=-dx,arm=half*.62f,th=.42f;
      V tip(P.x+dx*.7f,P.y+dy*.7f);
      for(int side:{-1,1}){
        V end(P.x-dx*.55f+side*rx*arm,P.y-dy*.55f+side*ry*arm);
        ground(end,tip,V(tip.x-dx*th,tip.y-dy*th),V(end.x-dx*th,end.y-dy*th),.66f,w);
      }
    }
    twoSided=false;
  }
  void routeLine(float s,int dir){
    const Camera& cam=r.cam;
    if(cam.persp)return;  // drawn by ribbon()
    const float factor=N/240.f;
    for(int pass=0;pass<4;pass++){
      Color c=rgb(pass==0?0xffffff:pass==1?0x1150d8:pass==2?0x208aff:0x96aac8);
      float rad=(pass==0?4.9f:pass==1?3.8f:pass==2?2.5f:2.45f)*factor;
      for(int j=1;j<walkTrack.n;j++){
        auto a=walkTrack.pts[j-1];auto b=walkTrack.pts[j];
        float p=(a[2]-s)*dir,q=(b[2]-s)*dir;
        if(std::min(p,q)>870||std::max(p,q)< -700)continue;
        bool past=pass==3;
        if((past&&std::min(p,q)>=0)||(!past&&std::max(p,q)<=0))continue;
        V l=cam.project(a[0],a[1],0),u=cam.project(b[0],b[1],0);
        if((p>0)==past)l=cam.project(cam.x,cam.y,0);
        if((q>0)==past)u=cam.project(cam.x,cam.y,0);
        stroke(l,u,rad,c);
      }
    }
  }
  void pointer(float s,int dir,float time){
    const Camera& cam=r.cam;
    float k=N/240.f;
    if(cam.persp){
      // Walker's puck, only when the camera is behind them.
      if(cam.aq<=0||cam.ax<0||cam.ax>=N||cam.ay<0||cam.ay>=N)return;
      k*=clamp(cam.f*cam.aq*1.6f/14.f,.45f,1.2f);
    }else
    for(float d=18+fmodf(time*5,39);d<520;d+=39){
      float v=s+d*dir;
      if(v<2||v>length-2)break;
      V a=sample(v),b=sample(v+1.5f*dir),p=cam.project(a.x,a.y,0),q=cam.project(b.x,b.y,0);
      float da=atan2f(q.y-p.y,q.x-p.x);
      for(int t:{-1,1})stroke(p,{p.x-4*k*cosf(da+t*.68f),p.y-4*k*sinf(da+t*.68f),0},.94f*k,rgb(0xf6ffff));
    }
    float dx=cam.ax,dy=cam.ay,A=(cam.persp?heading(s,dir):bearing(s,dir))-cam.a;
    if(cam.persp){
      // Pulse: a ring that grows out of the puck and thins away every 1.6 s.
      float u=fmodf(time,1.6f)/1.6f,ring=(15+17*u)*k,th=(1-u)*1.6f*k;
      if(th>.25f){
        Color rc=rgb(u<.5f?0x7fe6ff:0x3fa9e6);
        for(int i=0;i<24;i++){
          float a0=i*.2618f,a1=a0+.2618f;
          stroke(V(dx+ring*cosf(a0),dy+ring*sinf(a0)),V(dx+ring*cosf(a1),dy+ring*sinf(a1)),th,rc);
        }
      }
    }else A=atan2f(sinf(A),cosf(A)*cam.t);
    circle(dx,dy+2*k,14*k,rgb(0x5e7a9c));circle(dx,dy,14*k,rgb(0xffffff));circle(dx,dy,12.45f*k,rgb(0x0767e9));
    auto point=[&](float x,float y){return V{dx+k*(x*cosf(A)-y*sinf(A)),dy+k*(x*sinf(A)+y*cosf(A)),0};};
    triangle(point(0,-9),point(-7,7),point(0,4),rgb(0xffffff),true);
    triangle(point(0,-9),point(7,7),point(0,4),rgb(0xd8faff),true);
  }
  // Everything after the camera setup for this band: map, route and arrow.
  void scene(const unsigned char* bytes,size_t size,float s,int dir,int light,float time){
    map(bytes,size,light);
    if(r.cam.persp)ribbon(s,dir,time);
    routeLine(s,dir);pointer(s,dir,time);
  }
};
template <int N>
struct Raster{
  Color pixels[N*N];
#ifdef ESP_PLATFORM
  // Allocated in setup(): internal RAM when Bluetooth leaves enough, else PSRAM.
  uint16_t* depth=nullptr;
#else
  uint16_t depth[N*N];
#endif
  V projected[2][maxVertices];
  Camera cam;
  bool cullBack=true;
  std::vector<PatchRef> index;
  float routeWidth=2.4f,routeBehind=0;  // perspective ribbon, metres
  bool lower=false;  // seyir view: lower the buildings between the camera and the walker
  float squash=.8f;  // ... and all buildings by this factor
  // Detailed map (data/istanbul-detay.bin): its own tile index. Tiles from
  // solidFrom on are the stop models, which are never lowered.
  std::vector<PatchRef> indexDetay;
  bool detay=false;
  size_t solidFrom=size_t(-1);
  Pen<N> pen(int y0=0,int y1=N,int slot=0){return Pen<N>{*this,y0,y1,projected[slot]};}
  void span(int y,int left,int right,Color color){pen().span(y,left,right,color);}
  void circle(float x,float y,float r,Color color){pen().circle(x,y,r,color);}
  void stroke(V a,V b,float radius,Color color){pen().stroke(a,b,radius,color);}
  void triangle(V a,V b,V c,Color color,bool overlay=false){pen().triangle(a,b,c,color,overlay);}
#ifdef ARDUINO
  // Local corner smoothing for the 240 px display. Protect straight edges and type.
  // Rows [a,b) with 1<=a, b<=N-1. `above` is the unmodified row a-1; `below`, if
  // given, is the unmodified row b (needed when another core smooths row b).
  void smoothRows(int a,int b,const uint16_t* above,const uint16_t* below){
    uint16_t top[N];std::copy(above,above+N,top);
    for(int y=a;y<b;y++){
      uint16_t* row=pixels+y*N;
      const uint16_t* next=(below&&y==b-1)?below:row+N;
      uint16_t left=row[0];
      for(int x=1;x<N-1;x++){
        unsigned mid=row[x],up=top[x],right=row[x+1],down=next[x];
        top[x]=mid;
        auto contrast=[](int a,int b){return abs((a&2016)-(b&2016));};
        if(std::max(contrast(mid,left),contrast(mid,right))>=192&&
           std::max(contrast(mid,up),contrast(mid,down))>=192){
          auto channel=[&](unsigned mask){return (((4*(mid&mask)+(left&mask)+(right&mask)+(up&mask)+(down&mask))>>3)&mask);};
          row[x]=channel(0xf81f)|channel(0x7e0);
        }
        left=mid;
      }
      top[0]=row[0];top[N-1]=row[N-1];
    }
  }
  void smoothEdges(){smoothRows(1,N-1,pixels,nullptr);}
#endif
  // One core, whole frame (host previews and tests).
  void render(const unsigned char* bytes,size_t size,float s,float yaw,float pitch,float radius,int dir,int light,float time){
    cam.setup(s,yaw,pitch,radius,dir,N);
    pen().scene(bytes,size,s,dir,light,time);
#ifdef ARDUINO
    smoothEdges();
#endif
  }
};
}
