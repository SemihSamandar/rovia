#pragma once
#include <initializer_list>
// Colour, timing and anti-aliased shapes for the eyes and scenes (eyes.h, scenes.h).
// Not CITY_HOT: Bluetooth needs that internal RAM to connect.
namespace city {
namespace eyes {
inline float ease(float t){t=clamp(t,0,1);return t*t*(3-2*t);}
inline float lerp(float a,float b,float t){return a+(b-a)*t;}
inline float bump(float t,float at,float half){float d=fabsf(t-at)/half;return d<1?1-d*d:0;}
inline float noise(int n){unsigned h=unsigned(n)*2654435761u;h^=h>>15;h*=2246822519u;h^=h>>13;return (h&0xffff)/65536.f;}
// 24-bit mix, w 0..256.
inline unsigned blend(unsigned a,unsigned b,int w){
  unsigned rb=((a&0xff00ff)*(256-w)+(b&0xff00ff)*w)>>8,g=((a&0xff00)*(256-w)+(b&0xff00)*w)>>8;
  return (rb&0xff00ff)|(g&0xff00);
}
inline int cover(float d){return d<=0?0:d>=1?256:int(d*256);}
inline Color pack(unsigned c,int x,int y){
  static const uint8_t bayer[16]={0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5};
  unsigned d=bayer[(y&3)<<2|(x&3)];
  c+=(d>>1)*0x010001u+((d>>2)<<8);
  return rgb(c&0xf8fcf8);
}
inline unsigned unpack(Color c){
#ifdef ARDUINO
  return unsigned(c>>11)<<19|unsigned((c>>5)&63)<<10|unsigned(c&31)<<3;
#else
  return c;
#endif
}
// Anti-aliased shapes blended over the picture, clipped to rows [y0,y1).
template<int N> struct Brush{
  Raster<N>& r;int y0,y1;
  void dot(int x,int y,unsigned c,int w){
    if(w<=0||x<0||x>=N)return;
    Color& q=r.pixels[y*N+x];
    q=pack(w>=256?c:blend(unpack(q),c,w),x,y);
  }
  template<class F> void box(float ax,float ay,float bx,float by,unsigned c,float alpha,F f){
    int l=std::max(0,int(floorf(ax))),rr=std::min(N-1,int(ceilf(bx)));
    int k=int(clamp(alpha,0,1)*256);if(!k)return;
    for(int y=std::max(y0,int(floorf(ay)));y<=std::min(y1-1,int(ceilf(by)));y++)
      for(int x=l;x<=rr;x++){int w=cover(f(float(x),float(y)));if(w)dot(x,y,c,w*k>>8);}
  }
  void disc(float cx,float cy,float R,unsigned c,float alpha=1){
    if(R<.3f)return;
    float inv=.5f/R;
    box(cx-R-1,cy-R-1,cx+R+1,cy+R+1,c,alpha,[=](float x,float y){x-=cx;y-=cy;return (R*R-x*x-y*y)*inv+.5f;});
  }
  // A blurred spot (cheeks).
  void glow(float cx,float cy,float a,float b,unsigned c,float alpha,float cut=1e9f){
    float ia=1/(a*a),ib=1/(b*b);
    box(cx-a,cy-b,cx+a,std::min(cut,cy+b),c,alpha,[=](float x,float y){x-=cx;y-=cy;float f=1-x*x*ia-y*y*ib;return f<=0?0:f*f;});
  }
  void ring(float cx,float cy,float R,float w,unsigned c,float alpha){
    if(R<2||w<.2f)return;
    float inv=.5f/R;
    int k=int(clamp(alpha,0,1)*256);
    for(int y=std::max(y0,int(cy-R-w-1));y<=std::min(y1-1,int(cy+R+w+1));y++){
      float dy=y-cy,o=(R+w+1)*(R+w+1)-dy*dy,in=(R-w-1)*(R-w-1)-dy*dy;
      if(o<=0)continue;
      float xo=sqrtf(o),xi=in>0&&R>w+1?sqrtf(in):0;
      for(int s=-1;s<=1;s+=2){
        int a=int(s<0?cx-xo:cx+xi),b=int(s<0?cx-xi:cx+xo);
        if(s>0&&xi==0)a++;
        for(int x=std::max(0,a);x<=std::min(N-1,b);x++){
          float dx=x-cx;dot(x,y,c,cover(w-fabsf((dx*dx+dy*dy-R*R)*inv)+.5f)*k>>8);
        }
      }
    }
  }
  void line(float ax,float ay,float bx,float by,float w,unsigned c,float alpha=1){
    float dx=bx-ax,dy=by-ay,q=1/(dx*dx+dy*dy+1e-6f),inv=.5f/w;
    box(std::min(ax,bx)-w-1,std::min(ay,by)-w-1,std::max(ax,bx)+w+1,std::max(ay,by)+w+1,c,alpha,[=](float x,float y){
      x-=ax;y-=ay;float t=clamp((x*dx+y*dy)*q,0,1);x-=t*dx;y-=t*dy;return (w*w-x*x-y*y)*inv+.5f;});
  }
  // Four-pointed sparkle.
  void spark(float cx,float cy,float R,unsigned c,float alpha=1){
    if(R<1)return;
    float inv=1/R;
    box(cx-R,cy-R,cx+R,cy+R,c,alpha,[=](float x,float y){
      float s=sqrtf(fabsf(x-cx)*inv)+sqrtf(fabsf(y-cy)*inv);return (1-s)*R*.55f+.25f;});
  }
  // `cut`: nothing below this row.
  void ellipse(float cx,float cy,float a,float b,unsigned c,float alpha=1,float cut=1e9f){
    if(a<.5f||b<.5f)return;
    float ia=1/(a*a),ib=1/(b*b),k=std::min(a,b)*.5f;
    box(cx-a-1,cy-b-1,cx+a+1,std::min(cut,cy+b+1),c,alpha,[=](float x,float y){x-=cx;y-=cy;return (1-x*x*ia-y*y*ib)*k+.5f;});
  }
  void rect(float ax,float ay,float bx,float by,unsigned c,float alpha=1){
    if(ax>bx)std::swap(ax,bx);
    box(ax,ay,bx,by,c,alpha,[=](float x,float y){return std::min(std::min(x-ax,bx-x),std::min(y-ay,by-y))+.5f;});
  }
  // Convex polygon of up to six corners, in either direction.
  void poly(std::initializer_list<V> pts,unsigned c,float alpha=1){
    const int n=int(pts.size());const V* q=pts.begin();
    float ex[6],ey[6],eo[6],area=0,l=1e9f,t=1e9f,rr=-1e9f,bb=-1e9f;
    for(int i=0;i<n;i++){
      const V &a=q[i],&d=q[(i+1)%n];area+=a.x*d.y-d.x*a.y;
      l=std::min(l,a.x);rr=std::max(rr,a.x);t=std::min(t,a.y);bb=std::max(bb,a.y);
    }
    if(rr<0||l>=N||bb<y0||t>=y1)return;
    const float s=area>0?1:-1;
    for(int i=0;i<n;i++){
      const V &a=q[i],&d=q[(i+1)%n];float dx=d.x-a.x,dy=d.y-a.y,m=s/sqrtf(dx*dx+dy*dy+1e-6f);
      ex[i]=-dy*m;ey[i]=dx*m;eo[i]=-(ex[i]*a.x+ey[i]*a.y)+.5f;
    }
    box(l-1,t-1,rr+1,bb+1,c,alpha,[&](float x,float y){
      float d=9;for(int i=0;i<n;i++)d=std::min(d,ex[i]*x+ey[i]*y+eo[i]);return d;});
  }
  // Everything below the line top[x], from colour a at `from` to colour b at `to`.
  void layer(const float* top,unsigned a,unsigned b,float from,float to,float alpha=1,int until=N){
    float hi=1e9f;for(int x=0;x<N;x++)hi=std::min(hi,top[x]);
    const int k=int(alpha*256);
    for(int y=std::max(y0,int(hi)-1);y<std::min(y1,until);y++){
      const unsigned c=blend(a,b,int(clamp((y-from)/(to-from),0,1)*256));
      Color four[4];for(int x=0;x<4;x++)four[x]=pack(c,x,y);
      Color* row=r.pixels+y*N;
      for(int x=0;x<N;x++){
        const float d=y-top[x]+.5f;
        if(d<=0)continue;
        if(d>=1&&k>=256)row[x]=four[x&3];else dot(x,y,c,cover(d)*k>>8);
      }
    }
  }
  // One row in one colour.
  void fill(int y,unsigned c,int l=0,int rr=N-1){
    Color four[4];for(int x=0;x<4;x++)four[x]=pack(c,x,y);
    Color* row=r.pixels+y*N;for(int x=l;x<=rr;x++)row[x]=x-l<4?four[x&3]:row[x-4];
  }
  void wash(unsigned c,float alpha){
    const int k=int(clamp(alpha,0,1)*256);
    if(k)for(int y=y0;y<y1;y++)for(int x=0;x<N;x++)dot(x,y,c,k);
  }
  void heart(float cx,float cy,float R,unsigned c,float alpha=1);
};
// Distance to a heart of half width R around the origin, y down (after Inigo Quilez), positive inside.
inline float heartIn(float x,float y,float R){
  const float k=1.72f*R;
  x=fabsf(x)/k;y=.56f-y/k;
  float d;
  if(y+x>1){float u=x-.25f,w=y-.75f;d=sqrtf(u*u+w*w)-.35355f;}
  else{
    float w=y-1,m=.5f*std::max(x+y,0.f),u=x-m,q=y-m;
    d=sqrtf(std::min(x*x+w*w,u*u+q*q));if(x<y)d=-d;
  }
  return -d*k;
}
template<int N> void Brush<N>::heart(float cx,float cy,float R,unsigned c,float alpha){
  if(R<1)return;
  box(cx-R-1,cy-R-1,cx+R+1,cy+R+1,c,alpha,[=](float x,float y){return heartIn(x-cx,y-cy,R)+.5f;});
}
}
}
