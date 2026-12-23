#pragma once
// The "maket" map: one low, readable model of the pilot area, made for walking.
//
// What never changes, so that a glance is enough:
//   - the camera is parallel (no perspective) and the walker always stands on the
//     same spot of the glass, walking up the screen;
//   - ordinary buildings all have one low height, so none can hide a street;
//   - only the historic places rise, as models; where one covers the route, the
//     route's moving dots are drawn over it;
//   - the walker, the route and the next stop are always on the screen (a stop
//     outside the picture has its badge on the rim, in its direction).
//
// Equal heights also make drawing cheap: all walls first, then all roofs is the
// correct order without a depth buffer. Only the models use one.
// Data: data/maket.bin, data/yapilar.bin, src/maket_data.h (tools/maket/build.py).
#include <string.h>
#include "maket_data.h"
#include "brush.h"
#include "idle.h"
namespace city {
namespace maket {
struct Head{char magic[4];int16_t x0,y0;uint16_t cell,cols,rows,pad;uint32_t at[1];};
inline const unsigned char *ground=nullptr,*solids=nullptr;   // the two .bin files
inline const Head& head(){return *reinterpret_cast<const Head*>(ground);}

// ---- colours ---------------------------------------------------------------------
struct Palette{
  unsigned land,surface[9],wall[2],roof[6],crown[3],trunk;
  unsigned route,casing,done,ink,paper,quiet,accent,foam;
};
// 0 day, 1 night, 2 dusk (the order of `theme` in main.cpp).
static const Palette palettes[3]={
  {0xefe0c6,{0,0x63cbdc,0xa9db8c,0xfdf3dd,0xfffcf4,0xffe2a0,0xb9b3b0,0xd9c9ae,0x8cc487},{0xd3ae8c,0xbd9474},
   {0xf8dcbf,0xf3cfae,0xf9e4cb,0xf0c6a6,0xf6d6b4,0xeed3bb},{0x5db56b,0x74c677,0x49a261},0x8a6a4c,
   0x3f3df0,0xffffff,0xb3aed6,0x1c2145,0xffffff,0x6c7090,0xff5a4e,0xffffff},
  {0x1b2342,{0,0x0f3a5e,0x1d4a4b,0x2b3560,0x475690,0x5c5f98,0x4b5272,0x2c3558,0x1a403f},{0x141a34,0x10152b},
   {0x2b3560,0x27305a,0x303b69,0x252d54,0x2d3764,0x293259},{0x245c55,0x2b6a5d,0x1f514d},0x161a30,
   0xffc83d,0x161a36,0x5e5f80,0xf6f3ff,0x121833,0xa9b2dc,0xff6f61,0x7fb8dc},
  {0xe7c4b4,{0,0x6f9fc9,0x9dbb85,0xf8dcc4,0xfff0e0,0xffcf94,0xa79aa8,0xcfb0a4,0x86ab84},{0xb98487,0xa06c78},
   {0xf2c0a4,0xecb097,0xf6cdb0,0xe5a48f,0xefb79c,0xe6b6a4},{0x5f9a69,0x76ab72,0x4d875f},0x7a5650,
   0x5a2fd6,0xfffaf4,0xb7a0c8,0x2c1c48,0xfffaf4,0x80688f,0xff5a4e,0xfff1e4}};
// Kinds in the order of INTERESTS (src/lib/types.ts).
static const unsigned kindColor[12]={0xb5713a,0x2f7fd1,0x8a55d6,0xe0559b,0xf2643d,0x96603c,0xe79a17,0x3fa45b,0x18a0a8,0x1f8fd6,0xe0417f,0x4b4fc4};

// ---- places ----------------------------------------------------------------------
// The next stops and the finds between them, sent by the phone (0x16).
struct Place{float x,y;int8_t kind;int8_t model;uint8_t flags;char name[42];};
constexpr int maxPlaces=48;
inline Place* places=nullptr;      // room for maxPlaces, set by the host
inline int placeCount=0;
inline int modelNear(float x,float y,float reach){
  int best=-1;
  for(int i=0;i<modelCount;i++){
    float d=hypotf(models[i].x-x,models[i].y-y)-std::min(models[i].radius,45.f);
    if(d<reach){reach=d;best=i;}
  }
  return best;
}
// The model of a place: the one of that name close by, or else the one it stands at.
inline int modelOf(const char* name,float x,float y){
  if(strlen(name)>3)for(int i=0;i<modelCount;i++)
    if(hypotf(models[i].x-x,models[i].y-y)<260&&(strstr(name,models[i].name)||strstr(models[i].name,name)))return i;
  return modelNear(x,y,12);
}
// The stop walked to: what is known about the point (x,y).
struct Target{bool on=false;float x=0,y=0;int kind=0,model=-1;char name[42]={0};};
inline Target describe(float x,float y){
  Target t;t.on=true;t.x=x;t.y=y;
  float best=70;
  for(int i=0;i<placeCount;i++){
    float d=hypotf(places[i].x-x,places[i].y-y)+(places[i].flags&1?0:25);   // a stop of the day before a find
    if(d<best){best=d;t.kind=places[i].kind;t.model=places[i].model;strncpy(t.name,places[i].name,sizeof t.name-1);}
  }
  if(!t.name[0])for(int i=0;i<spotCount;i++){
    float d=hypotf(spots[i].x-x,spots[i].y-y);
    if(d<best){best=d;t.kind=spots[i].kind;t.model=spots[i].model;strncpy(t.name,spots[i].name,sizeof t.name-1);}
  }
  if(!t.name[0]){t.model=modelNear(x,y,45);if(t.model>=0){t.kind=1;strncpy(t.name,models[t.model].name,sizeof t.name-1);}else strcpy(t.name,"Durak");}
  return t;
}

// ---- camera ----------------------------------------------------------------------
struct Cam{
  float x=0,y=0,yaw=0,k=1.12f,ax=120,ay=148,pitch=.90f;     // centre (m), bearing up, px per m, its place on screen
  float sn=0,cs=1,sp=.8f,cp=.6f;
  void ready(){sn=sinf(yaw);cs=cosf(yaw);sp=sinf(pitch);cp=cosf(pitch);}
  V at(float e,float n,float h=0) const{
    float dx=e-x,dy=n-y,f=dx*sn+dy*cs;
    return {ax+k*(dx*cs-dy*sn),ay-k*(f*sp+h*cp),h*sp-f*cp};
  }
};
struct Scene{
  Cam cam;
  int light=0;
  float time=0;
  float x=0,y=0,facing=0;bool beam=false;   // the walker; where the phone points
  float metre=0,left=0;                     // along the route; metres still to walk
  bool route=true,stray=false;              // stray: far from the route
  Target target;
  float show=0;                             // 1 = the stop's own portrait
  bool arrived=false;                       // ... because the walker is there
  bool plan=false;                          // the whole way, north up
  int side=0;float turnIn=0;                // next turn: -1 left, 1 right, 0 none
  float grow=1;                             // models enlarged on the plan
};
constexpr float low=5.5f;   // height of every ordinary building, metres

// ---- filling ---------------------------------------------------------------------
#ifdef ARDUINO
__attribute__((always_inline)) inline void put(Color& q,Color c,int w){q=mix(q,c,w);}
#else
inline void put(Color& q,Color c,int w){q=mix(q,c,w);}
#endif
template<int N> struct Ink{
  Raster<N>& r;int y0,y1;V* buf;
  // A flat triangle; rim bits 0..2: that edge (a-b, b-c, c-a) is an outline and gets smoothed.
  CITY_HOT void tri(V a,V b,V c,Color color,int rim=0){
    if((a.x<0&&b.x<0&&c.x<0)||(a.x>=N&&b.x>=N&&c.x>=N))return;
    if((a.y<y0-1&&b.y<y0-1&&c.y<y0-1)||(a.y>y1&&b.y>y1&&c.y>y1))return;
    if(rim){
      const float area=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);
      if(rim&1)feather(a,b,color,area>0);
      if(rim&2)feather(b,c,color,area>0);
      if(rim&4)feather(c,a,color,area>0);
    }
    if(a.y>b.y)std::swap(a,b);
    if(a.y>c.y)std::swap(a,c);
    if(b.y>c.y)std::swap(b,c);
    int s=std::max(y0,iceil(a.y)),e=std::min(y1,iceil(c.y));
    if(s>=e)return;
    float ac=fdiv(c.x-a.x,c.y-a.y),ab=b.y>a.y?fdiv(b.x-a.x,b.y-a.y):0,bc=c.y>b.y?fdiv(c.x-b.x,c.y-b.y):0;
    for(int y=s;y<e;y++){
      float l=a.x+(y-a.y)*ac,q=y<b.y?a.x+(y-a.y)*ab:b.x+(y-b.y)*bc;
      if(l>q)std::swap(l,q);
      int i=std::max(0,iceil(l)),j=std::min(N,iceil(q));
      Color* p=r.pixels+y*N+i;
      for(;i<j;i++)*p++=color;
    }
  }
  // One row of partly covered pixels just outside an edge. `cw`: the shape lies to
  // the right of a->b on the screen (y down).
  CITY_HOT void feather(V a,V b,Color color,bool cw){
    float dx=b.x-a.x,dy=b.y-a.y;
    if(fabsf(dy)>=fabsf(dx)){
      if(fabsf(dy)<.01f)return;
      const bool right=(dy<0)!=cw;            // the outside is on the right
      float m=fdiv(dx,dy);
      if(dy<0)std::swap(a,b);
      for(int y=std::max(y0,iceil(a.y)),e=std::min(y1,iceil(b.y));y<e;y++){
        float x=a.x+(y-a.y)*m;
        int i=iceil(x);float w;
        if(right)w=1-(i-x);else{i--;w=1-(x-i);}
        if(i>=0&&i<N)put(r.pixels[y*N+i],color,int(w*256));
      }
    }else{
      const bool below=(dx>0)!=cw;
      float m=fdiv(dy,dx);
      if(dx<0)std::swap(a,b);
      for(int x=std::max(0,iceil(a.x)),e=std::min(N,iceil(b.x));x<e;x++){
        float y=a.y+(x-a.x)*m;
        int i=iceil(y);float w;
        if(below)w=1-(i-y);else{i--;w=1-(y-i);}
        if(i>=y0&&i<y1)put(r.pixels[i*N+x],color,int(w*256));
      }
    }
  }
  // Depth-tested triangle of a model.
  CITY_HOT void solid(V a,V b,V c,Color color){
    if((a.x<0&&b.x<0&&c.x<0)||(a.x>=N&&b.x>=N&&c.x>=N))return;
    if((a.y<y0&&b.y<y0&&c.y<y0)||(a.y>=y1&&b.y>=y1&&c.y>=y1))return;
    float D=(b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y);
    if(D>=-.02f)return;                        // faces away
    if(a.y>b.y)std::swap(a,b);
    if(a.y>c.y)std::swap(a,c);
    if(b.y>c.y)std::swap(b,c);
    int s=std::max(y0,iceil(a.y)),e=std::min(y1,iceil(c.y));
    if(s>=e)return;
    const float x=b.x-a.x,y=b.y-a.y,u=c.x-a.x,v=c.y-a.y;
    D=x*v-u*y;
    const float across=fdiv((b.z-a.z)*v-(c.z-a.z)*y,D),down=fdiv((c.z-a.z)*x-(b.z-a.z)*u,D);
    const float ac=fdiv(u,v),ab=y>0?fdiv(x,y):0,bc=v>y?fdiv(u-x,v-y):0;
    for(int iy=s;iy<e;iy++){
      float l=a.x+(iy-a.y)*ac,q=iy<b.y?a.x+(iy-a.y)*ab:b.x+(iy-b.y)*bc;
      if(l>q)std::swap(l,q);
      int i=std::max(0,iceil(l)),j=std::min(N,iceil(q));
      if(i>=j)continue;
      int z=int((a.z+(iy-a.y)*down+(i-a.x)*across)*64),dz=int(across*64);
      Color* px=r.pixels+iy*N;uint16_t* dp=r.depth+iy*N;
      for(;i<j;i++,z+=dz){
        const int key=z<1?1:z>65535?65535:z;
        if(key>=dp[i]){dp[i]=uint16_t(key);px[i]=color;}
      }
    }
  }
  CITY_HOT void disc(float cx,float cy,float R,Color c,int alpha=256){
    for(int y=std::max(y0,iceil(cy-R-.5f));y<y1&&y<=cy+R+.5f;y++){
      float dy=y-cy,o=(R+.5f)*(R+.5f)-dy*dy;
      if(o<=0)continue;
      float h=sqrtf(o);
      for(int x=std::max(0,iceil(cx-h));x<N&&x<=cx+h;x++){
        float d=x-cx,g=R*R-d*d-dy*dy;int w=g>=R?256:int((g*.5f/R+.5f)*256);
        if(w>0)put(r.pixels[y*N+x],c,std::min(256,w)*alpha>>8);
      }
    }
  }
  // A thick smooth line with round ends.
  CITY_HOT void line(V a,V b,float w,Color c,int alpha=256){
    if(a.y>b.y)std::swap(a,b);
    if(std::max(a.x,b.x)<-w-1||std::min(a.x,b.x)>N+w||b.y<y0-w-1||a.y>y1+w)return;
    const float dx=b.x-a.x,dy=b.y-a.y,len=sqrtf(dx*dx+dy*dy);
    const float q=fdiv(1.f,dx*dx+dy*dy+1e-6f),R=w+.5f,inv=fdiv(.5f,w);
    const float l0=std::min(a.x,b.x)-R,r0=std::max(a.x,b.x)+R;
    const bool steep=dy>.05f*len&&len>1;
    const float slope=steep?fdiv(dx,dy):0,half=steep?fdiv(R*len,dy):0;
    for(int y=std::max(y0,iceil(a.y-R));y<y1&&y<=b.y+R;y++){
      float l=l0,rr=r0;
      if(steep){float m=a.x+(y-a.y)*slope;l=std::max(l,m-half);rr=std::min(rr,m+half);}
      const float ey=y-a.y;
      for(int x=std::max(0,iceil(l));x<N&&x<=rr;x++){
        const float ex=x-a.x,t=clamp((ex*dx+ey*dy)*q,0,1),ux=ex-t*dx,uy=ey-t*dy,g=(w*w-ux*ux-uy*uy)*inv+.5f;
        if(g>0)put(r.pixels[y*N+x],c,g>=1?alpha:int(g*alpha));
      }
    }
  }
  void icon(int kind,float cx,float cy,float size,Color c){
    const float s=20/size;const uint8_t* m=icons[kind];
    for(int y=std::max(y0,int(cy-size/2));y<y1&&y<=cy+size/2;y++)for(int x=std::max(0,int(cx-size/2));x<N&&x<=cx+size/2;x++){
      float u=(x-cx+size/2)*s,v=(y-cy+size/2)*s;
      int i=int(u),j=int(v);
      if(u<0||v<0||i>=19||j>=19)continue;
      float fu=u-i,fv=v-j;const uint8_t* p=m+j*20+i;
      float a=(p[0]*(1-fu)+p[1]*fu)*(1-fv)+(p[20]*(1-fu)+p[21]*fu)*fv;
      if(a>6)put(r.pixels[y*N+x],c,std::min(256,int(a*1.01f)));
    }
  }
};

// ---- letters ---------------------------------------------------------------------
inline int letter(const char*& s){
  int c=uint8_t(*s++);
  if(c<0x80)return c;
  int n=c>=0xf0?3:c>=0xe0?2:1;c&=0x3f>>n;
  while(n--&&(uint8_t(*s)&0xc0)==0x80)c=c<<6|(uint8_t(*s++)&0x3f);
  return c;
}
inline const Glyph* glyph(const Glyph* f,int code){
  int a=0,b=glyphCount-1;
  while(a<=b){int m=(a+b)/2;if(f[m].code==code)return f+m;if(f[m].code<code)a=m+1;else b=m-1;}
  return code=='?'?nullptr:glyph(f,'?');
}
inline float textWidth(const char* s,bool big=false){
  float w=0;while(*s)if(auto g=glyph(big?largeGlyphs:smallGlyphs,letter(s)))w+=g->advance/16.f;
  return w;
}
// (x,y): start and base line. Returns the end.
template<int N> float text(Ink<N>& k,const char* s,float x,float y,unsigned color,bool big=false){
  const Color c=rgb(color);const uint8_t* ink=big?largeInk:smallInk;
  while(*s){
    auto g=glyph(big?largeGlyphs:smallGlyphs,letter(s));if(!g)continue;
    const int ox=int(floorf(x+.5f))+g->left,oy=int(floorf(y+.5f))+g->top;
    for(int j=std::max(0,k.y0-oy);j<g->h&&oy+j<k.y1;j++)for(int i=0;i<g->w;i++){
      int a=ink[g->at+j*g->w+i];
      if(a>6&&ox+i>=0&&ox+i<N&&oy+j>=0)put(k.r.pixels[(oy+j)*N+ox+i],c,a+1);
    }
    x+=g->advance/16.f;
  }
  return x;
}
// Shortens a name to fit `room` pixels, at a word if possible.
inline void fit(char* out,size_t cap,const char* s,float room){
  strncpy(out,s,cap-1);out[cap-1]=0;
  if(textWidth(out)<=room)return;
  size_t n=strlen(out);
  while(n>1){
    do n--;while(n>0&&(uint8_t(out[n])&0xc0)==0x80);
    out[n]=0;
    size_t m=n;while(m>0&&out[m-1]==' ')m--;
    if(m+4<cap){memcpy(out+m,"…",4);if(textWidth(out)<=room)return;out[n]=0;}
  }
}

// ---- the map -----------------------------------------------------------------------
// Rows [y0,y1) of ground, low buildings, trees.
template<int N> CITY_HOT void drawGround(Ink<N>& k,const Scene& s){
  const Head& h=head();const Cam& cam=s.cam;const Palette& pal=palettes[s.light];
  const Color land=rgb(pal.land);
  std::fill(k.r.pixels+k.y0*N,k.r.pixels+k.y1*N,land);
  if(cam.x>h.x0-200&&cam.x<h.x0+h.cols*float(h.cell)+200&&cam.y>h.y0-200&&cam.y<h.y0+h.rows*float(h.cell)+200){
     // the data ends in the Bosphorus and the Marmara: sea beyond its east and south edges
    const float x1=h.x0+h.cols*float(h.cell),y=h.y0,far=9000;const Color sea=rgb(pal.surface[1]);
    const V a=cam.at(x1-1,y-far),b=cam.at(x1+far,y-far),c=cam.at(x1+far,y+far),d=cam.at(x1-1,y+far),e=cam.at(x1-far,y-far),g=cam.at(x1-far,y+1),i=cam.at(x1,y+1);
    k.tri(a,b,c,sea);k.tri(a,c,d,sea);k.tri(e,a,i,sea);k.tri(e,i,g,sea);
  }
  // Tiles under the band: its four corners back on the ground.
  float l=1e9f,b=1e9f,rr=-1e9f,t=-1e9f;
  const float raise=low*cam.cp*cam.k+8;
  for(int i=0;i<4;i++){
    float u=((i&1?N:0)-cam.ax)/cam.k,f=-((i&2?k.y1+raise+4:k.y0-4)-cam.ay)/(cam.k*cam.sp);
    float e=cam.x+u*cam.cs+f*cam.sn,n=cam.y-u*cam.sn+f*cam.cs;
    l=std::min(l,e);rr=std::max(rr,e);b=std::min(b,n);t=std::max(t,n);
  }
  const int c0=std::max(0,int(floorf((l-h.x0)/h.cell))),c1=std::min(h.cols-1,int(floorf((rr-h.x0)/h.cell)));
  const int w0=std::max(0,int(floorf((b-h.y0)/h.cell))),w1=std::min(h.rows-1,int(floorf((t-h.y0)/h.cell)));
  const unsigned char* body=ground+sizeof(Head)-4+(h.cols*h.rows+1)*4;
  const bool blocks=cam.k>.42f;
  const float ux=.1f*cam.k*cam.cs,uy=-.1f*cam.k*cam.sn*cam.sp,vx=-.1f*cam.k*cam.sn,vy=-.1f*cam.k*cam.cs*cam.sp;
  const float rise=low*cam.cp*cam.k;
  // 0: ground, 1: walls, 2: roofs, 3: trees. Whole passes, so neighbouring tiles agree.
  for(int pass=0;pass<(blocks?4:1);pass++)for(int row=w0;row<=w1;row++)for(int col=c0;col<=c1;col++){
    const V o=cam.at(h.x0+col*float(h.cell),h.y0+row*float(h.cell));
    {  // the tile's box on the screen
      const float s10=h.cell*10,ax=ux*s10,ay=uy*s10,bx=vx*s10,by=vy*s10;
      const float x0=o.x+std::min(ax,0.f)+std::min(bx,0.f),x1=o.x+std::max(ax,0.f)+std::max(bx,0.f);
      const float ya=o.y+std::min(ay,0.f)+std::min(by,0.f),yb=o.y+std::max(ay,0.f)+std::max(by,0.f);
      if(x1<-8||x0>N+8||yb<k.y0-2||ya-raise-8>k.y1)continue;
    }
    const unsigned char* p=body+h.at[row*h.cols+col];
    const int nv=*reinterpret_cast<const uint16_t*>(p),groups=p[2];p+=4;
    auto q=reinterpret_cast<const int16_t*>(p);p+=nv*4;
    if(pass==0)for(int i=0;i<nv;i++)k.buf[i]={o.x+q[i*2]*ux+q[i*2+1]*vx,o.y+q[i*2]*uy+q[i*2+1]*vy,0};
    for(int g=0;g<groups;g++){
      auto w=reinterpret_cast<const uint16_t*>(p);const int c=w[0],n=w[1];w+=2;p+=4+n*6;
      if(pass)continue;
      const Color ink=rgb(pal.surface[c]);
      for(int i=0;i<n;i++,w+=3)
        k.tri(k.buf[w[0]&0x7fff],k.buf[w[1]&0x7fff],k.buf[w[2]&0x7fff],ink,(w[0]>>15)|(w[1]>>15)<<1|(w[2]>>15)<<2);
    }
    if(!pass)continue;
    auto w=reinterpret_cast<const uint16_t*>(p);const int nb=w[0],nt=w[1];p+=4;
    for(int i=0;i<nb;i++){
      const int color=p[0],n=p[1],f=p[2],rings=p[3];
      const uint8_t* ring=p+4;p+=4+rings+(rings&1);
      auto v=reinterpret_cast<const int16_t*>(p);p+=n*4;
      const uint8_t* tr=p;p+=f*3+(f&1);
      if(pass==3)continue;
      float x0=1e9f,x1=-1e9f,ya=1e9f,yb=-1e9f;
      for(int j=0;j<n;j++){
        float x=o.x+v[j*2]*ux+v[j*2+1]*vx,y=o.y+v[j*2]*uy+v[j*2+1]*vy;
        k.buf[j]={x,y,0};x0=std::min(x0,x);x1=std::max(x1,x);ya=std::min(ya,y);yb=std::max(yb,y);
      }
      if(x1<-1||x0>N||yb<k.y0-1||ya-rise>k.y1)continue;
      if(pass==1){
        for(int j=0,at=0;j<rings;j++){
          for(int m=0;m<ring[j];m++){
            const V &a=k.buf[at+m],&b2=k.buf[at+(m+1)%ring[j]];
            if(b2.x-a.x<=.05f)continue;          // seen from behind
            const bool dim=(b2.y-a.y)<0;         // the side away from the sun
            const Color ink=rgb(pal.wall[dim]);
            const V c2={b2.x,b2.y-rise,0},d={a.x,a.y-rise,0};
            k.tri(a,b2,c2,ink,1);k.tri(a,c2,d,ink);
          }
          at+=ring[j];
        }
      }else{
        const Color ink=rgb(pal.roof[color%6]);
        for(int j=0;j<n;j++)k.buf[j].y-=rise;
        for(int j=0;j<f;j++)k.tri(k.buf[tr[j*3]],k.buf[tr[j*3+1]],k.buf[tr[j*3+2]],ink);
        for(int j=0,at=0;j<rings;j++){
          for(int m=0;m<ring[j];m++)k.feather(k.buf[at+m],k.buf[at+(m+1)%ring[j]],ink,false);
          at+=ring[j];
        }
      }
    }
    if(pass!=3)continue;
    auto tv=reinterpret_cast<const int16_t*>(p);
    for(int i=0;i<nt;i++){
      const float x=o.x+tv[i*2]*ux+tv[i*2+1]*vx,y=o.y+tv[i*2]*uy+tv[i*2+1]*vy;
      const unsigned id=unsigned(tv[i*2]*7+tv[i*2+1]*13);
      const float R=(2.6f+(id%5)*.28f)*cam.k,top=y-R*1.5f;
      if(x<-R||x>N+R||y<k.y0-2||top-R>k.y1)continue;
      k.disc(x+R*.35f,y,R*.8f,rgb(pal.surface[8]),110);
      k.line({x,y},{x,top},std::max(.5f,R*.16f),rgb(pal.trunk));
      k.disc(x,top,R,rgb(pal.crown[2]));
      k.disc(x-R*.18f,top-R*.2f,R*.76f,rgb(pal.crown[id%2]));
    }
  }
}
// A colour of a model in this light. Windows marked lit glow at night.
inline Color tone(const uint8_t* f,int light){
  unsigned r=f[0],g=f[1],b=f[2];
  if(light==1){
    if(f[3])return rgb(0xffd678);
    // Floodlit from below: warm, darker than by day, still the brightest thing on the map.
    return rgb((r*76/100)<<16|(g*62/100)<<8|(b*56/100+22));
  }
  if(light==2){if(f[3])return rgb(0xffc56e);return rgb(std::min(255u,r*104/100)<<16|(g*88/100)<<8|(b*84/100));}
  return rgb(r<<16|g<<8|b);
}
template<int N> CITY_HOT void drawModel(Ink<N>& k,const Scene& s,int id,float size=1){
  const Model& m=models[id];const Cam& cam=s.cam;
  const V o=cam.at(m.x,m.y);
  const float R=m.radius*cam.k*size;
  const int l=std::max(0,int(o.x-R-1)),e=std::min(N,int(o.x+R+2));
  const int t=std::max(k.y0,int(o.y-R*cam.sp-m.height*cam.k*size*cam.cp-1)),b=std::min(k.y1,int(o.y+R*cam.sp+2));
  if(l>=e||t>=b)return;
  for(int y=t;y<b;y++)std::fill(k.r.depth+y*N+l,k.r.depth+y*N+e,uint16_t(0));
  const float u=.05f*cam.k*size,ux=u*cam.cs,uy=-u*cam.sn*cam.sp,vx=-u*cam.sn,vy=-u*cam.cs*cam.sp,hy=-u*cam.cp;
  const float zx=-.05f*cam.sn*cam.cp,zy=-.05f*cam.cs*cam.cp,zh=.05f*cam.sp;
  const unsigned char* p=solids+m.offset;
  for(int i=0;i<m.patches;i++){
    auto w=reinterpret_cast<const uint16_t*>(p);const int nv=w[0],nf=w[1];p+=4;
    auto v=reinterpret_cast<const int16_t*>(p);p+=nv*6;
    for(int j=0;j<nv;j++,v+=3)
      k.buf[j]={o.x+v[0]*ux+v[1]*vx,o.y+v[0]*uy+v[1]*vy+v[2]*hy,400+v[0]*zx+v[1]*zy+v[2]*zh};
    for(int j=0;j<nf;j++,p+=10){
      auto f=reinterpret_cast<const uint16_t*>(p);
      const V &a=k.buf[f[0]],&b2=k.buf[f[1]],&c=k.buf[f[2]];
      if((b2.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b2.y-a.y)>=0)continue;
      k.solid(a,b2,c,tone(p+6,s.light));
    }
  }
  // Soften the outline: pixels on it take a third of what lies outside.
  for(int y=std::max(t,k.y0+1);y<std::min(b,k.y1-1);y++){
    const uint16_t* d=k.r.depth+y*N;Color* q=k.r.pixels+y*N;
    for(int x=std::max(l,1);x<std::min(e,N-1);x++){
      if(!d[x])continue;
      if(!d[x-1])q[x]=mix(q[x],q[x-1],96);
      else if(!d[x+1])q[x]=mix(q[x],q[x+1],96);
      if(!d[x-N])q[x]=mix(q[x],q[x-N],96);
    }
  }
}
// ---- life ---------------------------------------------------------------------------
// A box standing on the ground, along bearing (sn,cs), its lower edge at height h0.
template<int N> void box(Ink<N>& k,const Cam& cam,float x,float y,float sn,float cs,float len,float wid,float h0,float h1,Color top,Color side,Color end){
  V a[4],b[4];
  for(int i=0;i<4;i++){
    float u=(i==0||i==3?-len:len)*.5f,v=(i<2?-wid:wid)*.5f;
    float e=x+u*sn+v*cs,n=y+u*cs-v*sn;a[i]=cam.at(e,n,h0);b[i]=cam.at(e,n,h1);
  }
  for(int i=0;i<4;i++){
    int j=(i+1)&3;
    if(a[j].x<a[i].x){                          // this side faces the viewer
      Color c=i&1?end:side;k.tri(a[i],a[j],b[j],c,1);k.tri(a[i],b[j],b[i],c,4);}
  }
  k.tri(b[0],b[1],b[2],top,3);k.tri(b[0],b[2],b[3],top,6);
}
inline Color dim(unsigned c,int light){
  return light==1?rgb(((c>>16&255)*62/100)<<16|((c>>8&255)*60/100)<<8|((c&255)*62/100+24)):rgb(c);
}
inline V onLine(const float (*p)[3],int n,float s,float& sn,float& cs){
  int a=0,b=n-1;while(b-a>1){int m=(a+b)/2;if(p[m][2]<=s)a=m;else b=m;}
  float l=p[b][2]-p[a][2],t=l>0?(s-p[a][2])/l:0,dx=p[b][0]-p[a][0],dy=p[b][1]-p[a][1],q=1/sqrtf(dx*dx+dy*dy+1e-6f);
  sn=dx*q;cs=dy*q;return {p[a][0]+t*dx,p[a][1]+t*dy,0};
}
// The T1 tram on its real line, both ways, every 700 m.
template<int N> void drawTrams(Ink<N>& k,const Scene& s){
  const float all=tramLine[tramCount-1][2],gap=700;
  for(int way=0;way<2;way++)for(int i=0;i*gap<all;i++){
    float m=fmodf(i*gap+s.time*7+way*260,all);if(way)m=all-m;
    float sn,cs;V mid=onLine(tramLine,tramCount,m,sn,cs);
    V p=s.cam.at(mid.x,mid.y);
    if(p.x<-60||p.x>N+60||p.y<k.y0-60||p.y>k.y1+60)continue;
    // three cars; far ones first
    for(int j=0;j<3;j++){
      int c=cs*s.cam.cs+sn*s.cam.sn>0?1-j:j-1;
      float u,v;V q=onLine(tramLine,tramCount,clamp(m+c*11.5f,0,all),u,v);
      float off=way?1.7f:-1.7f;
      box(k,s.cam,q.x+v*off,q.y-u*off,u,v,10.6f,3,.4f,2.1f,dim(0xe23b3b,s.light),dim(0xd02f35,s.light),dim(0xb7262e,s.light));
      box(k,s.cam,q.x+v*off,q.y-u*off,u,v,10.6f,3,2.1f,3.6f,dim(0xfafafa,s.light),s.light==1?rgb(0xffd678):rgb(0x34506e),s.light==1?rgb(0xffe9b0):rgb(0x46688c));
    }
  }
}
// City-line ferries crossing the Golden Horn and the Bosphorus.
static const float lanes[][5]={{-420,1190,360,1560,0},{640,1700,-330,1230,.5f},{-900,1500,-1500,1880,.3f},{780,1150,760,2050,.2f},{900,-300,840,900,.6f}};
template<int N> void drawFerries(Ink<N>& k,const Scene& s){
  const Color foam=rgb(palettes[s.light].foam);
  for(auto& l:lanes){
    float dx=l[2]-l[0],dy=l[3]-l[1],len=sqrtf(dx*dx+dy*dy),t=fmodf(s.time*6/len+l[4]*2,2);
    bool back=t>1;if(back)t=2-t;
    t=t*t*(3-2*t);
    float x=l[0]+t*dx,y=l[1]+t*dy,sn=dx/len*(back?-1:1),cs=dy/len*(back?-1:1);
    V p=s.cam.at(x,y);
    if(p.x<-60||p.x>N+60||p.y<k.y0-70||p.y>k.y1+60)continue;
    for(int i=1;i<7;i++)for(int j=-1;j<2;j+=2){     // wake
      float u=-16-i*7.f,v=j*(3+i*1.9f);
      V q=s.cam.at(x+u*sn+v*cs,y+u*cs-v*sn);k.disc(q.x,q.y,1.3f*s.cam.k,foam,200-i*26);
    }
    box(k,s.cam,x,y,sn,cs,34,9,0,3,dim(0xf6efe0,s.light),dim(0x23406b,s.light),dim(0x1c345a,s.light));
    box(k,s.cam,x+18.5f*sn,y+18.5f*cs,sn,cs,5,5,0,3,dim(0xf6efe0,s.light),dim(0x23406b,s.light),dim(0x1c345a,s.light));
    box(k,s.cam,x-1*sn,y-1*cs,sn,cs,26,7.6f,3,6,dim(0xffffff,s.light),s.light==1?rgb(0xffd678):rgb(0xe9e2d2),dim(0xdcd4c2,s.light));
    box(k,s.cam,x+3*sn,y+3*cs,sn,cs,13,6,6,8.4f,dim(0xffffff,s.light),s.light==1?rgb(0xffe9b0):rgb(0xe4ddcc),dim(0xd6cdb9,s.light));
    box(k,s.cam,x-4*sn,y-4*cs,sn,cs,3.6f,3.2f,6,12.5f,dim(0x222633,s.light),dim(0xffc93c,s.light),dim(0xe5ad25,s.light));
  }
}
// Gulls circling over the water and the squares, with their shadows.
template<int N> void drawGulls(Ink<N>& k,const Scene& s){
  static const float home[][2]={{-600,1130},{-480,1420},{-300,1010},{-150,-60},{-690,1000},{430,980},{-420,1560},{-60,130}};
  for(int i=0;i<8;i++)for(int j=0;j<3;j++){
    float a=s.time*(.32f+.05f*j)+i*1.7f+j*2.1f,R=26+13*j;
    float x=home[i][0]+R*cosf(a)+14*sinf(a*.53f),y=home[i][1]+R*sinf(a),h=30+7*j;
    V g=s.cam.at(x,y),p=s.cam.at(x,y,h);
    if(p.x<-8||p.x>N+8||g.y<k.y0-4||p.y>k.y1+8)continue;
    k.disc(g.x,g.y,1.7f,rgb(0x2a3350),60);
    float dx=-sinf(a),dy=cosf(a),sx=dx*s.cam.cs-dy*s.cam.sn,sy=-(dx*s.cam.sn+dy*s.cam.cs)*s.cam.sp;
    float flap=sinf(s.time*7+i+j*2)*(sinf(s.time*.9f+j)>0?2.2f:.5f),w=5.2f;
    const Color c=rgb(s.light==1?0xc9d3ee:0xffffff),d=rgb(s.light==1?0x8d99c0:0x8f97ad);
    V l={p.x-sy*w,p.y+sx*w*.7f-1.5f-flap},q={p.x+sy*w,p.y-sx*w*.7f-1.5f-flap};
    k.line({p.x,p.y+.8f},{l.x,l.y+.8f},1,d);k.line({p.x,p.y+.8f},{q.x,q.y+.8f},1,d);
    k.line(p,l,.95f,c);k.line(p,q,.95f,c);k.line({p.x-sx*2,p.y-sy*2},{p.x+sx*2.6f,p.y+sy*2.6f},1.1f,c);
  }
}

// ---- the route -----------------------------------------------------------------------
struct Bit{V a,b;float s;};
// The route on the screen: at most `cap` pieces, metres along it in .s.
inline int trace(const Scene& s,Bit* out,int cap,int N){
  const Track& tr=drawTrack;int n=0;
  for(int i=1;i<tr.n&&n<cap;i++){
    const float *p=tr.pts[i-1],*q=tr.pts[i];
    if(q[2]<=p[2])continue;
    V a=s.cam.at(p[0],p[1]),b=s.cam.at(q[0],q[1]);
    if(std::max(a.x,b.x)<-12||std::min(a.x,b.x)>N+12||std::max(a.y,b.y)<-12||std::min(a.y,b.y)>N+12)continue;
    if(p[2]<s.metre&&q[2]>s.metre&&n+1<cap){     // split where the walker is
      float t=(s.metre-p[2])/(q[2]-p[2]);V m={a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,0};
      out[n++]={a,m,p[2]};out[n++]={m,b,s.metre};
    }else out[n++]={a,b,p[2]};
  }
  return n;
}
constexpr int maxBits=340;
template<int N> void drawRoute(Ink<N>& k,const Scene& s,const Bit* bits,int n){
  const Palette& pal=palettes[s.light];
  const float w=s.plan?3.2f:4.4f;
  for(int i=0;i<n;i++)if(bits[i].s<s.metre)k.line(bits[i].a,bits[i].b,w*.62f,rgb(pal.done));
  if(s.light==1)for(int i=0;i<n;i++)if(bits[i].s>=s.metre)k.line(bits[i].a,bits[i].b,w+3.4f,rgb(0x6a5326));
  for(int i=0;i<n;i++)if(bits[i].s>=s.metre)k.line(bits[i].a,bits[i].b,w+1.9f,rgb(pal.casing));
  for(int i=0;i<n;i++)if(bits[i].s>=s.metre)k.line(bits[i].a,bits[i].b,w,rgb(pal.route));
}
// White dots flowing to the stop, drawn over everything that stands: a covered
// stretch of the route stays readable as a dotted line.
template<int N> void drawFlow(Ink<N>& k,const Scene& s,const Bit* bits,int n){
  const Palette& pal=palettes[s.light];
  const float gap=s.plan?15:19,flow=fmodf(s.time*(s.plan?9:17),gap);
  float left=gap-flow;
  bool on=false;
  for(int i=0;i<n;i++){
    if(bits[i].s<s.metre)continue;
    const V a=bits[i].a,b=bits[i].b;float d=hypotf(b.x-a.x,b.y-a.y);
    // Keep the dots in place while the map moves under them.
    if(!on){on=true;}
    float at=gap-left;
    for(at=left;at<d;at+=gap){
      float t=at/d,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;
      k.disc(x,y,s.plan?2.6f:3.7f,rgb(pal.route));k.disc(x,y,s.plan?1.4f:2.1f,rgb(s.light==1?0x3a2a05:0xffffff));
    }
    left=at-d;
  }
}
template<int N> void drawWalker(Ink<N>& k,const Scene& s,float size=1){
  const Palette& pal=palettes[s.light];
  V p=s.cam.at(s.x,s.y);
  const float a=s.facing-s.cam.yaw;
  if(s.beam&&!s.plan){                          // where the phone points
    const float bx=sinf(a),by=cosf(a),flat=1/s.cam.sp;const Color ink=rgb(pal.route);
    for(int y=std::max(k.y0,int(p.y-46));y<std::min(k.y1,int(p.y+46));y++)for(int x=std::max(0,int(p.x-46));x<std::min(N,int(p.x+46));x++){
      const float dx=x-p.x,dy=(y-p.y)*flat,along=dx*bx-dy*by,q=dx*dx+dy*dy;
      if(along<=0||q>45*45||q<64||along*along<.64f*q)continue;
      const float d=sqrtf(q),c=along/d;
      put(k.r.pixels[y*N+x],ink,int((1-d/45)*150*clamp((c-.80f)*16,0,1)));
    }
  }
  float pulse=fmodf(s.time*.55f,1);
  k.disc(p.x,p.y,(13+13*pulse)*size,rgb(pal.route),int((1-pulse)*90));
  k.disc(p.x+1,p.y+2.6f,13.4f*size,rgb(0x10142e),80);
  k.disc(p.x,p.y,13*size,rgb(0xffffff));
  k.disc(p.x,p.y,10.6f*size,rgb(s.light==1?0x4a46ff:pal.route));
  const float sn=sinf(a),cs=cosf(a);
  auto P=[&](float u,float v){u*=size;v*=size;return V(p.x+u*cs+v*sn,p.y+u*sn-v*cs,0);};
  const Color w=rgb(0xffffff);
  k.tri(P(0,7.2f),P(5.4f,-5.2f),P(0,-2.5f),w,3);k.tri(P(0,7.2f),P(0,-2.5f),P(-5.4f,-5.2f),w,6);
}
// ---- places and names ----------------------------------------------------------------
template<int N> void badge(Ink<N>& k,float x,float y,float R,int kind,int light){
  k.disc(x+.6f,y+1.6f,R+1.6f,rgb(0x10142e),70);
  k.disc(x,y,R+1.6f,rgb(0xffffff));k.disc(x,y,R,rgb(kindColor[kind]));
  k.icon(kind,x,y,R*1.55f,rgb(0xffffff));
}
// A pin with its point at (x,y).
template<int N> void pin(Ink<N>& k,float x,float y,float R,int kind,int light){
  float cy=y-R*1.75f;
  k.disc(x,y,R*.36f,rgb(0x10142e),90);
  k.tri({x-R*.86f,cy+R*.86f},{x,y},{x+R*.86f,cy+R*.86f},rgb(0xffffff),7);
  badge(k,x,cy,R,kind,light);
}
template<int N> void tag(Ink<N>& k,const Scene& s,const char* name,float x,float y,float room){
  char line[48];fit(line,sizeof line,name,room);
  const float w=textWidth(line),h=8.6f;
  // Keep the whole plate on the round glass.
  const float half=sqrtf(std::max(100.f,113*113-(fabsf(y-120)+6)*(fabsf(y-120)+6)))-w/2-5;
  x=half>0?clamp(x,120-half,120+half):120;
  const Palette& pal=palettes[s.light];
  k.line({x-w/2+1,y+1.4f},{x+w/2-1,y+1.4f},h+.4f,rgb(0x10142e),70);
  k.line({x-w/2+1,y},{x+w/2-1,y},h,rgb(pal.paper));
  text(k,line,x-w/2,y+4.6f,pal.ink);
}
struct Mark{float x,y;int kind,model;const char* name;bool stop;};
constexpr int maxMarks=26;
// Everything worth a mark in the picture. The phone's places win over the card's own.
inline int collect(const Scene& s,Mark* out,int cap,int N){
  int n=0;
  auto add=[&](float x,float y,int kind,int model,const char* name,bool stop){
    if(n>=cap)return;
    if(s.target.on&&hypotf(x-s.target.x,y-s.target.y)<30)return;
    for(int i=0;i<n;i++)if(hypotf(out[i].x-x,out[i].y-y)<28)return;
    V p=s.cam.at(x,y);
    if(p.x<8||p.x>N-8||p.y<20||p.y>N-20||hypotf(p.x-120,p.y-120)>112)return;
    out[n++]={x,y,kind,model,name,stop};
  };
  for(int i=0;i<placeCount;i++)add(places[i].x,places[i].y,places[i].kind,places[i].model,places[i].name,places[i].flags&1);
  for(int i=0;i<spotCount;i++)add(spots[i].x,spots[i].y,spots[i].kind,spots[i].model,spots[i].name,false);
  return n;
}
inline float topOf(const Scene& s,int model){return models[model].height*s.cam.k*s.cam.cp*s.grow;}
template<int N> void drawMarks(Ink<N>& k,const Scene& s,const Mark* m,int n){
  const V me=s.cam.at(s.x,s.y);
  int named=-1;float best=s.plan?0:92;
  for(int i=0;i<n;i++){
    V p=s.cam.at(m[i].x,m[i].y);
    const float d=hypotf(p.x-me.x,p.y-me.y);
    if(!s.plan&&d<best&&d>20&&p.y>62&&p.y<178&&p.y-me.y<10){best=d;named=i;}
  }
  for(int i=0;i<n;i++){
    V p=s.cam.at(m[i].x,m[i].y);
    if(m[i].model>=0&&!(s.plan&&m[i].stop))continue;       // the model is its own mark
    if(!s.plan&&hypotf(p.x-me.x,p.y-me.y)<18)continue;
    if(s.plan&&!m[i].stop){k.disc(p.x,p.y,3.4f,rgb(0xffffff));k.disc(p.x,p.y,2.3f,rgb(kindColor[m[i].kind]));continue;}
    const float bob=sinf(s.time*2.2f+i)*.9f;
    pin(k,p.x,p.y+bob*.3f,s.plan?6.2f:8.2f+(m[i].stop?1.4f:0),m[i].kind,s.light);
  }
  if(named>=0&&s.show<.3f){
    V p=s.cam.at(m[named].x,m[named].y);
    float y=m[named].model>=0?p.y-topOf(s,m[named].model)-11:p.y-34;
    if(fabsf(y-me.y)>24||fabsf(p.x-me.x)>60)tag(k,s,m[named].name,p.x,std::max(y,58.f),142);
  }
}
// The stop walked to: a large pin, or its badge on the rim when it is out of sight.
template<int N> void drawTarget(Ink<N>& k,const Scene& s){
  if(!s.target.on)return;
  const Target& t=s.target;const Palette& pal=palettes[s.light];
  V p=s.cam.at(t.x,t.y);
  const float R=s.plan?9:11.5f;
  if(s.show>.5f){                               // the portrait of a place without a model: its sign, large
    if(t.model<0){
      const float ring=fmodf(s.time*.6f,1);
      k.disc(p.x,p.y,8+34*ring,rgb(pal.accent),int((1-ring)*130));
      pin(k,p.x,p.y-3*fabsf(sinf(s.time*2.2f)),27*clamp(s.show*2-1,.2f,1),t.kind,s.light);
    }
    return;
  }
  // Above the model when the stop is at it; on the ground when the way ends elsewhere.
  const bool at=t.model>=0&&hypotf(models[t.model].x-t.x,models[t.model].y-t.y)<std::min(models[t.model].radius*.6f,30.f)*s.grow;
  const float lift=at?topOf(s,t.model)+3:0;
  const float dx=p.x-120,dy=p.y-112,head=R*2.8f+(s.plan?8:50);   // the pin's point stays below `head`
  if(dx*dx+dy*dy<(s.plan?98*98:88*88)&&p.y>head-6&&p.y<186){
    float bounce=fabsf(sinf(s.time*2.6f))*3.2f,ring=fmodf(s.time*.7f,1);
    if(t.model<0)k.disc(p.x,p.y,5+15*ring,rgb(pal.accent),int((1-ring)*120));
    pin(k,p.x,std::max(p.y-lift,head)-bounce,R,t.kind,s.light);
  }else{
    // Direction from the walker, on a circle just inside the glass, above the panel.
    V me=s.cam.at(s.x,s.y);
    float a=atan2f(p.x-me.x,-(p.y-me.y)),c=120,q=118,x=0,y=0;
    const float ox=me.x-c,oy=me.y-q,ux=sinf(a),uy=-cosf(a),rr=99,B=ox*ux+oy*uy,C=ox*ox+oy*oy-rr*rr;
    const float d=-B+sqrtf(std::max(0.f,B*B-C));
    x=me.x+ux*d;y=me.y+uy*d;
    if(y>166){y=166;x=c+(x<c?-1:1)*sqrtf(rr*rr-(y-q)*(y-q));}
    if(y<56&&fabsf(x-120)<62&&s.side)x=120+(x<120?-1:1)*63,y=std::max(y,48.f);   // beside the turn plate
    const float nudge=1.5f+1.5f*sinf(s.time*4);
    k.tri({x+ux*(R+7+nudge),y+uy*(R+7+nudge)},{x+ux*R*.6f-uy*R*.8f,y+uy*R*.6f+ux*R*.8f},{x+ux*R*.6f+uy*R*.8f,y+uy*R*.6f-ux*R*.8f},rgb(0xffffff),7);
    badge(k,x,y,R,t.kind,s.light);
  }
}
// ---- the panel -------------------------------------------------------------------------
inline void metres(char* out,size_t cap,float m){
  int v=int(m+.5f);
  if(v>=1000)snprintf(out,cap,"%d,%d km",v/1000,v%1000/100);
  else snprintf(out,cap,"%d m",v<100?v:(v+5)/10*10);
}
template<int N> void arrow(Ink<N>& k,float x,float y,int side,Color c){
  const float d=side;
  k.line({x-d*5,y+8},{x-d*5,y-2},2.1f,c);k.line({x-d*5,y-2},{x-d*3,y-4},2.1f,c);k.line({x-d*3,y-4},{x+d*4,y-4},2.1f,c);
  k.tri({x+d*4,y-10.5f},{x+d*11,y-4},{x+d*4,y+2.5f},c,7);
}
template<int N> void drawPanel(Ink<N>& k,const Scene& s){
  const Palette& pal=palettes[s.light];
  // Below: the stop and how far it is, on a plate that follows the round glass.
  const float R=230,cy=187+R;
  for(int y=std::max(k.y0,185);y<k.y1;y++){
    float dy=y-cy;
    const float reach=sqrtf(std::max(0.f,(R+1)*(R+1)-dy*dy));
    for(int x=std::max(0,int(120-reach));x<N&&x<=120+reach;x++){
      float g=(R*R-(x-120.f)*(x-120.f)-dy*dy)/(2*R)+.5f;
      if(g>0)put(k.r.pixels[y*N+x],rgb(pal.paper),g>=1?256:int(g*256));
    }
  }
  char num[16],line[48];
  metres(num,sizeof num,s.left);
  if(s.target.on&&s.target.name[0]){
    fit(line,sizeof line,s.target.name,146);
    float w=textWidth(line);text(k,line,120-w/2,208,pal.quiet);
  }
  if(s.arrived){
    const char* say="Vardın!";float w=textWidth(say,true);text(k,say,120-w/2,227,pal.accent,true);
  }else{
    float w=textWidth(num,true);text(k,num,120-w/2,227,pal.ink,true);
  }
  // Above: the next turn.
  if(s.side&&s.show<.5f&&!s.plan&&!s.stray&&s.turnIn<400){
    metres(num,sizeof num,s.turnIn);
    const bool soon=s.turnIn<30;
    float w=textWidth(num,true),half=(w+30)/2;
    const float swell=soon?1.3f*(1+sinf(s.time*7)):0;
    k.line({120-half+6,33.5f},{120+half-6,33.5f},16.5f+swell,rgb(0x10142e),70);
    k.line({120-half+6,31},{120+half-6,31},16+swell,rgb(soon?pal.route:pal.paper));
    const unsigned ink=soon?(s.light==1?0x2a1c02:0xffffff):pal.ink;
    arrow(k,120-half+9,33,s.side,rgb(soon?ink:s.light==1?pal.route:pal.route));
    text(k,num,120-half+27,38,ink,true);
  }
}
// The bezel: how much of the way is done.
template<int N> void drawBezel(Ink<N>& k,const Scene& s){
  const Palette& pal=palettes[s.light];
  const float all=s.metre+s.left,part=all>0?clamp(s.metre/all,0,1):0;
  const Color done=rgb(pal.route),rest=rgb(pal.paper);
  const float ex=sinf(part*6.28319f),ey=-cosf(part*6.28319f);   // where the done part ends
  for(int y=k.y0;y<k.y1;y++){
    float dy=y-119.5f,o=121.f*121-dy*dy,i=115.6f*115.6f-dy*dy;
    if(o<=0)continue;
    float xo=sqrtf(o),xi=i>0?sqrtf(i):0;
    for(int side=-1;side<2;side+=2)for(float q=xi;q<=xo;q++){
      int x=int(119.5f+side*q+.5f);if(x<0||x>=N)continue;
      float dx=x-119.5f,d=sqrtf(dx*dx+dy*dy);
      const bool before=ex*dy-ey*dx<=0,walked=part<.5f?dx>=0&&before:dx>=0||before;
      put(k.r.pixels[y*N+x],walked?done:rest,int(clamp(d-116,0,1)*(walked?256:150)));
    }
  }
}
// Paper stars falling at the stop.
template<int N> void drawParty(Ink<N>& k,const Scene& s,float since){
  if(since>5)return;
  static const unsigned c[5]={0xff5a4e,0xffc93c,0x3f3df0,0x3fc48b,0xff8ac2};
  for(int i=0;i<34;i++){
    float a=eyes::noise(i)*6.2832f,v=60+90*eyes::noise(i+50),t=since-eyes::noise(i+90)*.35f;
    if(t<0)continue;
    float x=120+cosf(a)*v*(1-expf(-t*2.2f)),y=100+sinf(a)*v*.8f*(1-expf(-t*2.2f))+16*t*t,w=2.1f+1.4f*eyes::noise(i+7),z=t*(3+4*eyes::noise(i+20))+i;
    float ux=cosf(z)*w*1.4f,uy=sinf(z)*w*1.4f;
    k.line({x-ux,y-uy},{x+ux,y+uy},w*.55f,rgb(c[i%5]),int(clamp((5-since)*.9f,0,1)*256));
  }
}
// ---- the camera's moves ------------------------------------------------------------------
// Walking: the walker always at the same spot, the way ahead up the screen. The map
// turns calmly; it never tilts, zooms or shakes.
inline Cam walkCam(float x,float y,float yaw){Cam c;c.x=x;c.y=y;c.yaw=yaw;return c;}
// A stop's portrait: slowly round it, `since` seconds after it began.
inline Cam portraitCam(const Target& t,float yaw,float since){
  Cam c;c.x=t.x;c.y=t.y;c.ax=120;c.ay=112;c.k=1.9f;c.pitch=.66f;c.yaw=yaw+since*.20f;
  if(t.model>=0){
    const Model& m=models[t.model];
    c.x=m.x;c.y=m.y;
    const float cp=cosf(c.pitch),sp=sinf(c.pitch);
    c.k=std::min(3.f,std::min(100/m.radius,142/(m.height*cp+2*m.radius*sp*.8f)));
    c.ay=108+m.height*c.k*cp*.5f;
  }
  return c;
}
// The whole way still ahead and the walker, north up.
inline Cam planCam(float x,float y,const Target& t){
  float l=x,r=x,b=y,u=y;
  auto see=[&](float e,float n){l=std::min(l,e);r=std::max(r,e);b=std::min(b,n);u=std::max(u,n);};
  if(t.on)see(t.x,t.y);
  for(int i=0;i<drawTrack.n;i++)see(drawTrack.pts[i][0],drawTrack.pts[i][1]);
  Cam c;c.yaw=0;c.pitch=1.02f;c.x=(l+r)*.5f;c.y=(b+u)*.5f;c.ax=120;c.ay=108;
  c.k=clamp(150/(hypotf(r-l,(u-b)*.86f)+30),.055f,.7f);
  return c;
}
inline Cam between(const Cam& a,const Cam& b,float t){
  Cam c;auto m=[t](float p,float q){return p+(q-p)*t;};
  float d=b.yaw-a.yaw;d=atan2f(sinf(d),cosf(d));
  c.x=m(a.x,b.x);c.y=m(a.y,b.y);c.yaw=a.yaw+d*t;c.k=m(a.k,b.k);c.ax=m(a.ax,b.ax);c.ay=m(a.ay,b.ay);c.pitch=m(a.pitch,b.pitch);
  return c;
}
inline float planGrow(const Cam& c){return clamp(.42f/c.k,1,4.2f);}
// ---- one frame --------------------------------------------------------------------------
// Work shared by both cores, done once before drawing.
struct Frame{Scene s;const char* note=nullptr;Bit bits[maxBits];int bitCount=0;Mark marks[maxMarks];int markCount=0;uint8_t order[modelCount];int shown=0;float since=0;};
inline void prepare(Frame& f,int N){
  Scene& s=f.s;s.cam.ready();
  f.bitCount=s.route?trace(s,f.bits,maxBits,N):0;
  f.shown=0;
  for(int i=0;i<modelCount;i++){
    V p=s.cam.at(models[i].x,models[i].y);float R=models[i].radius*s.cam.k*s.grow;
    if(p.x<-R||p.x>N+R||p.y<-R||p.y-topOf(s,i)>N+R)continue;
    if(s.plan){      // enlarged on the plan: where two would touch, the stop walked to wins
      if(i!=s.target.model&&s.target.model>=0){
        V q=s.cam.at(models[s.target.model].x,models[s.target.model].y);
        if(hypotf(p.x-q.x,p.y-q.y)<(R+models[s.target.model].radius*s.cam.k*s.grow)*.6f)continue;
      }
      bool clash=false;
      for(int j=0;j<f.shown;j++){
        const Model& o=models[f.order[j]];V q=s.cam.at(o.x,o.y);
        if(f.order[j]!=s.target.model&&hypotf(p.x-q.x,p.y-q.y)<(R+o.radius*s.cam.k*s.grow)*.62f)clash=true;
      }
      if(clash&&i!=s.target.model)continue;
    }
    f.order[f.shown++]=uint8_t(i);
  }
  std::sort(f.order,f.order+f.shown,[&](int a,int b){return s.cam.at(models[a].x,models[a].y).y<s.cam.at(models[b].x,models[b].y).y;});
  f.markCount=s.show<.5f?collect(s,f.marks,maxMarks,N):0;
}
// What stands still on the plan, so it can be kept: ground, route bed, models.
template<int N> void drawBase(Raster<N>& r,const Frame& f,int y0,int y1,int slot){
  Ink<N> k{r,y0,y1,r.projected[slot]};
  drawGround(k,f.s);
  if(!f.s.plan){drawTrams(k,f.s);drawFerries(k,f.s);}
  if(f.s.show<.95f||f.s.plan)drawRoute(k,f.s,f.bits,f.bitCount);
  for(int i=0;i<f.shown;i++)drawModel(k,f.s,f.order[i],f.s.grow);
}
template<int N> void drawTop(Raster<N>& r,const Frame& f,int y0,int y1,int slot){
  Ink<N> k{r,y0,y1,r.projected[slot]};
  const Scene& s=f.s;
  if(s.plan)drawFerries(k,s);
  if(s.show<.5f)drawFlow(k,s,f.bits,f.bitCount);
  if(!s.plan)drawGulls(k,s);
  if(s.stray&&f.bitCount&&s.show<.5f){           // back to the route: a dashed line to its nearest point
    V a=s.cam.at(s.x,s.y);V q=along(drawTrack,s.metre);V b=s.cam.at(q.x,q.y);float d=hypotf(b.x-a.x,b.y-a.y);
    for(float t=18;t<d;t+=9)k.disc(a.x+(b.x-a.x)*t/d,a.y+(b.y-a.y)*t/d,2,rgb(palettes[s.light].accent));
  }
  drawMarks(k,s,f.marks,f.markCount);
  drawTarget(k,s);
  if(s.show<.5f)drawWalker(k,s,s.plan?.72f:1);
  if(s.arrived)drawParty(k,s,f.since);
  if(f.note)tag(k,s,f.note,120,s.side&&!s.plan&&s.show<.5f?66:34,150);
  drawPanel(k,s);
  drawBezel(k,s);
}
}
}
