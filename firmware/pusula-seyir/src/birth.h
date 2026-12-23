#pragma once
#include "reel.h"
// The start-up film: a flash closes, a drop of light grows, divides in two and
// blinks; then eyes of many shapes rush by, slower and slower, until the flow of
// waiting faces (reel.h) takes over from the last one, reel::row[0].
//   birth::pose(p,seconds);                 once per frame, until `length`
//   birth::draw(raster,y0,y1,p);            for each band of rows
namespace city {
namespace birth {
using eyes::Brush;using eyes::ease;using eyes::lerp;using eyes::blend;
constexpr float grow=.75f,part=3.05f,shutAt=4.45f,tryAt=4.95f;       // in the film's own time
constexpr float hurry=2.f;                                            // the birth plays this much faster
constexpr float wheelAt=tryAt/hurry,length=wheelAt+3.1f;
constexpr unsigned night=reel::night,skin=0xd8a8b4,light=0xf8e0f0;
constexpr float handover=64;                                          // the flow's clock when the film ends: a quiet moment
constexpr int spokes=64;
constexpr int turns=17;                                               // faces on the wheel, the last is faces[0]
struct Pose{
  float t,hole;                        // flash: radius of the dark hole, <0 = no flash
  float cx[2],cy[2],join,squash,slim;       // the drop: one body or two
  float big[2][spokes+1],core[2][spokes+1];float reach;
  int face;reel::Live live;float clock,arc;
};
inline void outline(float* out,float R,float wob,float t,float seed){
  for(int i=0;i<=spokes;i++){
    const float a=(i%spokes)*6.2831853f/spokes;
    out[i]=R*(1+wob*(.085f*sinf(3*a+1.3f*t+seed)+.06f*sinf(2*a-1.7f*t+seed*2)+.04f*sinf(5*a+2.1f*t+seed*3)));
  }
}
inline void pose(Pose& p,float seconds){
  const float t=std::min(seconds*hurry,tryAt+.001f);p.clock=seconds;
  p.t=t;p.hole=t<.5f?4+150*powf(t/.5f,2.6f):-1;
  p.reach=0;p.face=-1;p.arc=0;
  if(t>=grow&&t<shutAt+.2f){
    // It grows in heartbeats: each beat pushes it out, then it eases back a little.
    const float u=clamp((t-grow)/(part-grow),0,1),beat=t*2.6f,f=beat-floorf(beat);
    float R=5+69*powf(u,1.9f);R*=1+.10f*expf(-f*5)*sinf(f*9);
    const float s=ease((t-part)/1.15f);
    R=lerp(R,60,s);p.slim=1+.42f*s;      // each half turns tall and narrow, like an eye
    const float recoil=sinf(clamp((t-part-.75f)/.5f,0,1)*3.1416f)*5;
    for(int i=0;i<2;i++){
      const float side=i?1:-1;
      p.cx[i]=120+side*(s*47+recoil);p.cy[i]=118+(1-u)*2;
      outline(p.big[i],R,1,t*1.6f,i*s*2.4f);outline(p.core[i],R*.52f,1.9f,t*1.9f,1.7f+i*s*1.9f);
    }
    p.join=30*ease(s*3)*(1-ease((s-.82f)/.18f));
    p.squash=1-.965f*ease((t-shutAt)/.16f);
    p.reach=R*1.3f+10;
    if(t>shutAt+.13f){p.reach=0;}
  }
  if(t>=shutAt+.13f&&t<tryAt)p.arc=1;
  if(seconds>=wheelAt){
    // Every face stays a little longer than the one before it.
    float since=seconds-wheelAt,stay=.085f;int i=0;
    while(i<turns-1&&since>=stay){since-=stay;stay*=1.105f;i++;}
    p.face=(turns-1-i)*3%reel::faceCount;
    p.live=reel::life(seconds-length+handover);
    const float calm=ease((seconds-wheelAt-1.9f)/1.1f);          // the wheel's own moves give way to the flow's
    p.live.x*=calm;p.live.lid*=calm;p.live.cheek*=calm;p.live.open=lerp(1,p.live.open,calm);
    p.live.gx=lerp(.8f*sinf(seconds*9),p.live.gx,calm);p.live.gullX=-99;
    p.live.scale*=1+.13f*expf(-since*16)*cosf(since*34);
    p.live.open*=ease((seconds-wheelAt)/.1f);
    const float v=(seconds-wheelAt-.55f)/.5f;                     // once round the ball
    if(v>0&&v<1)p.live.x+=v<.5f?-250*v*v*4:250*(1-v)*(1-v)*4;
  }
}
inline float at(const float* o,float a){const int i=std::min(spokes-1,std::max(0,int(a)));return o[i]+(o[i+1]-o[i])*(a-i);}
inline float melt(float a,float b,float k){if(k<.5f)return std::max(a,b);const float h=std::max(k-fabsf(a-b),0.f)/k;return std::max(a,b)+h*h*k*.25f;}
// Signed pixels inside the drop (o) and inside its bright core (c).
inline void field(const Pose& p,float x,float y,float& o,float& c){
  float f[2]={-99,-99},g[2]={-99,-99};
  const int n=p.cx[1]-p.cx[0]<.01f?1:2;           // one body until it divides
  const float dy=(y-p.cy[0])/p.squash;
  for(int i=0;i<n;i++){
    const float dx=(x-p.cx[i])*p.slim,q=dx*dx+dy*dy;
    if(q>p.reach*p.reach)continue;
    const float d=sqrtf(q),a=reel::turn(dx,dy)*spokes;f[i]=at(p.big[i],a)-d;g[i]=at(p.core[i],a)-d;
  }
  o=melt(f[0],f[1],p.join)*p.squash+.5f;c=melt(g[0],g[1],p.join*1.15f)*p.squash+.5f;
}
// In blocks of 4 x 4: only those on an edge are worked out pixel by pixel.
template<int N> void body(Brush<N>& b,const Pose& p){
  const int x0=std::max(0,int(p.cx[0]-p.reach))&~3,x1=std::min(N-1,int(p.cx[1]+p.reach)+1);
  const int top=std::max(b.y0,int(p.cy[0]-p.reach*p.squash)-1),end=std::min(b.y1-1,int(p.cy[0]+p.reach*p.squash)+1);
  for(int by=top&~3;by<=end;by+=4)for(int bx=x0;bx<=x1;bx+=4){
    float o,c;field(p,bx+1.5f,by+1.5f,o,c);
    if(o<-7)continue;
    const int ya=std::max(by,top),yb=std::min(by+3,end),xb=std::min(bx+3,N-1);
    const bool flat=o>7&&(c>7||c<-7);
    const unsigned whole=c>0?light:skin;
    for(int y=ya;y<=yb;y++)for(int x=bx;x<=xb;x++){
      if(flat){b.r.pixels[y*N+x]=eyes::pack(whole,x,y);continue;}
      field(p,float(x),float(y),o,c);
      if(o>0)b.dot(x,y,c>=1?light:blend(skin,light,eyes::cover(c)),eyes::cover(o));
    }
  }
}
template<int N> void draw(Raster<N>& r,int y0,int y1,const Pose& p){
  Brush<N> b{r,y0,y1};
  if(p.hole>=0){
    for(int y=y0;y<y1;y++)b.fill(y,light);
    b.disc(120,120,p.hole,night);
    return;
  }
  if(p.face>=0){
    const float t=p.clock-length+handover;
    for(int y=y0;y<y1;y++)b.fill(y,night);
    reel::sparkles(b,t,4);
    reel::wear(b,reel::faces[p.face],p.live,t);
    reel::backdrop(b,t,ease((p.clock-wheelAt-.3f)/1.5f));       // the city rises
    return;
  }
  for(int y=y0;y<y1;y++)b.fill(y,night);
  if(p.reach>0)body(b,p);
  if(p.arc>0)reel::arcs(b,0,0,light);
}
}
}
