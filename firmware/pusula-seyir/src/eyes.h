#pragma once
#include "brush.h"
// What the card shows whenever no phone is connected: one travelling character
// in eleven moods, and two scenes without eyes (scenes.h). Everything is a
// function of time, so a frame can be drawn by two cores (and by the host
// preview) from the same Pose:
//   Pose p=eyes::pose(time,look);      once per frame
//   eyes::draw(raster,y0,y1,p);        for each band of rows
// Shading is done in 24-bit colour and packed to RGB565 with an ordered
// dither. Edges are anti-aliased from the implicit form of each shape, e.g.
// (1-u²-v²)*radius/2 pixels for an ellipse, so no square roots per pixel.
// Not CITY_HOT: Bluetooth needs that internal RAM to connect.
// Channels stay <= 0xf8 so that the dither never overflows.
namespace city {
namespace eyes {
enum {happy,curious,sleepy,love,excited,explorer,photographer,flight,istanbul,ferry,tea,
      bosphorus,window,moods};
inline bool scenic(int m){return m>=bosphorus;}
struct Style{
  float a,b,iris,pupil;             // eye half width/height, iris and pupil radius (px)
  float top,topTilt,topCurve;       // upper lid edge in eye half heights (-1.3 = open); tilt > 0: inner end lower
  float bot,botCurve;               // lower lid edge (1.3 = open); curve > 0: the middle is higher
  float gazeX,gazeY,roamX,roamY;    // resting look and how far it wanders (px)
  float brow,browTilt,browCurve;    // brow height above the eye centre, inner end lower when tilt > 0
  unsigned irisLight,irisDark,lid,skyTop,skyBottom;
};
const Style styles[moods]={
  // happy
  {44,49,32,24, -1.3f,0,.25f,   .32f,.48f,   0,-8,8,3,   66,-.06f,7, 0xf8c040,0xb04a00,0x4a90d8,0x2468b0,0x0d2c5c},
  // curious
  {42,48,31,22, -1.2f,0,.25f,   1.3f,0,      0,-1,13,6,  63,-.05f,6, 0x86ec70,0x14702c,0x2cac9c,0x128078,0x063438},
  // sleepy
  {43,46,31,22, -.05f,-.10f,.16f, 1.05f,.1f, 0,7,4,2,    54,-.12f,4, 0xc0a8f8,0x5038a8,0x6456b0,0x342a70,0x120d30},
  // love
  {43,48,34,27, -1.2f,0,.25f,   .84f,.3f,    0,-1,5,3,   63,-.10f,7, 0xf8c0d8,0xe04888,0xe06098,0xa82864,0x480c34},
  // excited
  {45,52,35,27, -1.35f,0,.2f,   .92f,.32f,   0,-2,5,4,   70,-.08f,9, 0x70f4e4,0x08808c,0xf8a040,0xd86c1c,0x581c0c},
  // explorer: the pupils are compasses
  {43,46,35,28, -1.2f,0,.25f,   .95f,.25f,   0,1,3,2,    60,0,6,     0xf8d880,0x8c5c18,0xc8a468,0x3c7c58,0x0c2c24},
  // photographer: the right eye is a lens
  {43,47,31,23, -1.0f,0,.25f,   .95f,.22f,   3,0,3,2,    63,-.04f,6, 0x88b8e8,0x284878,0x6c7890,0x3c4460,0x10131f},
  // flight
  {43,48,32,23, -1.3f,0,.25f,   .86f,.30f,   0,0,0,0,    61,-.06f,6, 0x78d0f8,0x1858a8,0x68b4e8,0x1c74c8,0x68b4e0},
  // istanbul: the skyline shines in the pupils
  {45,50,37,31, -1.3f,0,.25f,   .88f,.30f,   0,-1,2,1,   67,-.10f,7, 0xf8c860,0xa83c20,0xd87850,0x6c2c64,0x24103c},
  // ferry
  {42,45,31,23, -1.2f,0,.25f,   .80f,.32f,   0,0,3,2,    60,-.07f,6, 0x70e0d0,0x106878,0x50b0c8,0x2888b0,0x105070},
  // tea
  {41,42,30,22, -.42f,-.10f,.16f, .62f,.40f, 0,5,3,1,    52,-.12f,6, 0xe8a868,0x7c3c14,0xd89068,0x8c3c34,0x34141c},
  // bosphorus, window: no eyes, but they greet a phone with these
  {43,48,32,23, -1.3f,0,.25f,   .62f,.42f,   0,-2,4,2,   64,-.06f,7, 0x80e4f8,0x1068b0,0x3a78b8,0x0a1630,0x16305a},
  {43,48,32,23, -1.3f,0,.25f,   .62f,.42f,   0,-2,4,2,   64,-.06f,7, 0x80e4f8,0x1068b0,0x3a78b8,0x0a1630,0x16305a},
};
// What the caller controls.
struct Look{
  int mood=0,from=0;       // current mood, and the one it replaces
  float since=9;           // seconds since the mood changed
  float shown=9;           // seconds since the face came up (it wakes up from closed eyes)
  float greet=0;           // 0..1 while greeting a phone that has just connected
  float tiltX=0,tiltY=0;   // -1..1, the pupils slide this way
  float hint=9;            // seconds since the button was used
  float sleep=0;           // 0..1 while dozing off because the card lies still
  float woke=9;            // seconds since it was picked up again
  int place=0,count=1;     // which one of the row, for the dots after a press
  int hintKind=0;          // 0: mood number, 1: automatic on, 2: automatic off
};
struct Eye{float x,y,a,b,ix,iy,iris,pupil,top,tilt,topCurve,bot,botCurve,brow,browTilt,browCurve;};
struct Pose{
  Eye eye[2];
  float shown;
  float show;              // 0..1 props and scenes of this mood: they leave before a change and arrive after it
  float sleep,needleX,needleY,lens,hole,flash,planeX,planeY,planeWay,gullX,gullY;
  int mood;float time,since,greet,close,hint;int hintKind,place,count;
  unsigned irisLight,irisDark,lid,skyTop,skyBottom;
};
inline Pose pose(float time,const Look& k){
  Pose p;
  // A change of mood happens behind a blink: values glide, the pupil's shape swaps while the eyes are shut.
  const float turn=ease(k.since/.44f);
  int mood=k.since<.2f?k.from:k.mood;
  const Style &s0=styles[k.from],&s1=styles[k.mood];
  auto v=[&](float Style::*m){return lerp(s0.*m,s1.*m,turn);};
  auto hue=[&](unsigned Style::*m){return blend(s0.*m,s1.*m,int(turn*256));};
  p.irisLight=hue(&Style::irisLight);p.irisDark=hue(&Style::irisDark);p.lid=hue(&Style::lid);
  p.show=k.since<.2f&&k.from!=k.mood?1-k.since/.2f:ease((k.since-.2f)/.35f);
  if(k.from==k.mood)p.show=1;
  p.sleep=k.sleep;p.shown=k.shown;p.needleX=0;p.needleY=-1;p.lens=0;p.hole=1;p.flash=0;p.planeX=-99;p.planeY=0;p.planeWay=1;p.gullX=-99;p.gullY=0;
  p.skyTop=hue(&Style::skyTop);p.skyBottom=hue(&Style::skyBottom);
  const float t=k.since;   // each mood plays from its own start
  // Look around: hold a point, then a quick jump to the next one.
  const float hold=mood==excited?.8f:mood==sleepy?3.4f:mood==curious?1.25f:1.9f;
  float cell=floorf(time/hold);int c=int(cell);
  float jump=ease((time-cell*hold)/(mood==sleepy?.8f:.15f));
  auto roam=[&](int salt){return lerp(noise(c*2+salt),noise(c*2+2+salt),jump)*2-1;};
  float gx=v(&Style::gazeX)+roam(1)*v(&Style::roamX),gy=v(&Style::gazeY)+roam(1000)*v(&Style::roamY);
  // Blinks at uneven moments, now and then a double one.
  float shut=0;
  {
    const float every=mood==excited?2.4f:3.6f;
    float n=floorf(time/every),u=time-n*every,at=.5f+noise(int(n)+77)*(every-1.2f);
    shut=bump(u,at,.11f);
    if(noise(int(n)+500)>.7f)shut=fmaxf(shut,bump(u,at+.3f,.10f));
  }
  shut=fmaxf(shut,clamp(bump(k.since,.2f,.24f)*1.5f,0,1));
  shut=fmaxf(shut,1-ease((k.shown-.25f)/.45f));
  if(scenic(mood))shut=1-ease(k.greet/.16f);
  float bob=sinf(time*1.7f)*1.4f,breathe=1+.012f*sinf(time*1.7f+1),shake=0,pupil=1,scale=1,lift=0;
  float topAdd=0,browAdd=0,wink=0,uneven=0,bliss=0;
  switch(mood){
    case happy:bob=-fabsf(sinf(time*2.6f))*4.5f+2;break;
    case curious:uneven=.11f*ease(sinf(time*.9f)*2+.5f)-.02f;browAdd=2*sinf(time*1.8f);break;
    case sleepy:{
      // Lids sink for five seconds, a nod, then a start.
      float u=fmodf(t,6.2f);
      topAdd=u<5.2f?.62f*ease(u/5.0f):u<5.4f?.62f*(1-ease((u-5.2f)/.2f))-.25f*ease((u-5.2f)/.2f):-.25f*(1-ease((u-5.4f)/.8f));
      bob+=u<5.2f?7*ease(u/5.2f):7*(1-ease((u-5.2f)/.25f));
      browAdd=u<5.2f?-3*ease(u/5):-3+7*bump(u,5.5f,.5f)+3*ease((u-5.2f)/.4f);
    }break;
    case love:{
      float u=fmodf(time,1.05f);
      pupil=1+.13f*bump(u,.12f,.12f)+.09f*bump(u,.38f,.14f);bob*=.8f;
    }break;
    case excited:bob=-fabsf(sinf(time*5.4f))*8+4;scale=1+.025f*sinf(time*10.8f);pupil=1+.05f*sinf(time*7);break;
    case explorer:{
      // The needle spins, swings and settles on a new bearing every five seconds.
      const float turnTime=5;
      float n=floorf(time/turnTime),u=time-n*turnTime,a=noise(int(n)+40)*6.2832f,b=noise(int(n)+39)*6.2832f,w=clamp(u/2.2f,0,1);
      float ang=a+(b-a-12.5664f)*(1-w)*(1-w)+(u>2.2f?.5f*expf(-(u-2.2f)*1.7f)*sinf((u-2.2f)*8):0);
      p.needleX=sinf(ang);p.needleY=-cosf(ang);
      lift=8;bob*=.7f;
      if(u>2.2f){gx=lerp(gx,p.needleX*7,.8f);gy=lerp(gy,p.needleY*4+1,.8f);}
    }break;
    case photographer:{
      // Aim (one eye squints), focus, shutter, flash, then a look at the result.
      float u=fmodf(time,5.2f);
      p.lens=p.show;
      wink=ease((u-1.2f)/.2f)*(1-ease((u-3.3f)/.25f))*.92f;
      p.hole=1-.45f*bump(u,1.9f,.35f)-.3f*bump(u,2.35f,.25f);
      p.hole=std::min(p.hole,1-bump(u,2.85f,.13f));
      p.flash=u>2.88f?expf(-(u-2.88f)*6.5f):0;if(p.flash<.02f)p.flash=0;
      gx=lerp(gx,8,wink);bob*=.4f;if(u>3.4f&&u<4.6f)bob-=4*fabsf(sinf((u-3.4f)*5.2f));
      lift=2;
    }break;
    case flight:{
      const float pass=6;
      float n=floorf(time/pass),u=(time-n*pass)/pass;
      p.planeWay=int(n)&1?-1:1;
      float s=u*2-1;                       // -1..1 across the sky
      p.planeX=120+p.planeWay*s*175;p.planeY=36+13*s*s;
      gx=clamp((p.planeX-120)*.115f,-13,13);gy=-9+5*s*s;
      browAdd=3*(1-s*s);lift=12;
    }break;
    case istanbul:pupil=1+.02f*sinf(time*2);scale=1+.01f*sinf(time*2);break;
    case ferry:{
      // A gull crosses in front of the eyes, which follow it.
      const float pass=7.5f;
      float n=floorf(time/pass),u=(time-n*pass)/pass,way=int(n)&1?-1:1;
      if(u<.62f){
        float s=u/.62f*2-1;
        p.gullX=120+way*s*150;p.gullY=96-26*s+9*sinf(s*6);p.planeWay=way;
        float f=ease((1.05f-fabsf(s))/.25f);
        gx=lerp(gx,clamp((p.gullX-120)*.13f,-13,13),f);gy=lerp(gy,(p.gullY-104)*.16f,f);
      }
      lift=-16;bob=2.5f*sinf(time*1.5f);
    }break;
    case tea:{
      // A blissful pause: the eyes close into a smile while the steam rises.
      float u=fmodf(time,6.5f);
      bliss=ease((u-3)/.5f)*(1-ease((u-5.4f)/.4f));
      lift=-22;bob*=.7f;gy=lerp(gy,8,.7f);browAdd=3*bliss;
    }break;
  }
  // Picked up after a nap: eyes wide open for a moment.
  if(k.woke<1.6f){float hit=expf(-k.woke*2.2f);scale*=1+.08f*hit;pupil*=1-.45f*hit;browAdd+=8*hit;shut*=1-hit;}
  // The head goes with a glance, a moment behind the pupils.
  float headX=0;
  if(mood==happy||mood==curious||mood==love||mood==excited){
    const float late=ease((time-cell*hold-.09f)/.4f);
    gx*=1.35f;headX=lerp(noise(c*2+1),noise(c*2+3),late)*20-10;
  }
  gx+=clamp(k.tiltX,-1,1)*9;gy+=clamp(k.tiltY,-1,1)*8;
  // Greeting: any mood turns into a big smile on the night blue the map opens from.
  const float g=ease(k.greet/.22f);
  const float close=k.greet>.86f?ease((k.greet-.86f)/.12f):0;
  if(g>0){
    int w=int(g*256);
    p.skyTop=blend(p.skyTop,0x0a1630,w);p.skyBottom=blend(p.skyBottom,0x16305a,w);p.lid=blend(p.lid,0x3a78b8,w);
    p.irisLight=blend(p.irisLight,0x80e4f8,w);p.irisDark=blend(p.irisDark,0x1068b0,w);
    gx*=1-g;gy*=1-g;shut*=1-g;wink*=1-g;shake*=1-g;topAdd*=1-g;uneven*=1-g;
    bob=lerp(bob,-10-fabsf(sinf(k.greet*9))*5,g);
  }else{
    float w=1-ease(k.shown/.6f);
    if(w>0){p.skyTop=blend(p.skyTop,0x0a1630,int(w*256));p.skyBottom=blend(p.skyBottom,0x16305a,int(w*256));}
  }
  // A new mood's place on the screen is taken while the eyes are shut.
  const float turnLift=(1-g);
  const float limit=mood==istanbul?6:mood==explorer?8:13;
  gx=clamp(gx,-limit,limit);gy=clamp(gy,-10,12);
  for(int i=0;i<2;i++){
    Eye& e=p.eye[i];
    float side=i?1:-1,size=scale*(1+side*uneven);
    e.a=v(&Style::a)*size*(2-breathe);e.b=v(&Style::b)*size*breathe;
    e.x=120+side*(v(&Style::a)+4.5f)+shake+headX*(1-g);e.y=122+bob+lift*turnLift;
    e.ix=e.x+gx-side*1.5f;e.iy=e.y+gy;
    e.iris=v(&Style::iris)*size;e.pupil=v(&Style::pupil)*size*pupil;
    float top=v(&Style::top)+topAdd,bot=v(&Style::bot),tc=v(&Style::topCurve),bc=v(&Style::botCurve),tilt=v(&Style::topTilt);
    if(g>0){top=lerp(top,-1.3f,g);tilt*=1-g;bot=lerp(bot,.34f,g);bc=lerp(bc,.46f,g);tc=lerp(tc,.25f,g);}
    // Closing: both lids meet low on the eye, in a soft downward curve.
    float cl=fmaxf(fmaxf(shut,close),mood==photographer?(i==0?wink:0):0);
    cl=fmaxf(cl,fmaxf(k.sleep,bliss));
    const float meet=.34f;
    e.top=lerp(top,meet,cl);e.bot=lerp(bot,meet,cl);
    e.tilt=tilt*(1-cl)*side*-1;e.topCurve=lerp(tc,-.2f,cl);e.botCurve=lerp(bc,-.2f,cl);
    if(bliss>0&&cl==bliss){e.topCurve=lerp(tc,.42f,cl);e.botCurve=lerp(bc,.42f,cl);e.top+=.12f*cl;e.bot+=.12f*cl;}   // closed in a smile
    e.brow=v(&Style::brow)*(1+side*uneven*.6f)+browAdd-cl*3;
    e.browTilt=v(&Style::browTilt)*(1-g)*side*-1;e.browCurve=lerp(v(&Style::browCurve),8,g);
  }
  p.mood=mood;p.time=time;p.since=k.since;p.greet=k.greet;p.close=close;p.hint=k.hint;p.hintKind=k.hintKind;p.place=k.place;p.count=k.count;
  return p;
}
// Pupils with a picture; u,v run over -1..1 across the pupil.
// A compass: navy dial, brass ticks, red and white needle.
inline unsigned compassAt(float u,float v,float nx,float ny,float R){
  float d2=u*u+v*v;
  unsigned c=blend(0x204878,0x081428,int(std::min(1.f,d2)*256));
  if(d2>.60f&&d2<.86f){
    float a=fabsf(u),b=fabsf(v),m=std::min(a,b);
    float t=std::min(m,fabsf(a-b)*.7071f);
    int w=cover((.055f-t)*R+.5f);if(w)c=blend(c,m<.2f?0xf8e0a0:0xb89050,w);
  }
  float along=u*nx+v*ny,off=fabsf(u*ny-v*nx),len=fabsf(along);
  int w=cover((.24f*(1-len*1.22f)-off)*R+.5f);
  if(w)c=blend(c,along>0?(u*ny-v*nx>0?0xf84838:0xc02820):(u*ny-v*nx>0?0xf8f8f8:0xb8c4d8),w);
  w=cover((.0169f-d2)*3.8f*R+.5f);
  return w?blend(c,0xf8d070,w):c;
}
// Galata Tower (left eye) or Hagia Sophia (right eye) against the evening sky.
inline bool galataAt(float u,float v){
  float a=fabsf(u);
  if(v>.52f)return true;
  if(v>.30f&&(a>.34f)&&int((u+2)*5)%3!=0)return true;
  if(v>-.22f)return a<.19f;
  if(v>-.32f)return a<.26f;
  if(v>-.40f)return a<.20f;
  return a<.25f*(v+.86f)*2.17f;
}
inline bool sofiaAt(float u,float v){
  float a=fabsf(u);
  if(v>.38f)return true;
  if(v>.12f&&a<.56f)return true;
  if(u*u+(v-.02f)*(v-.02f)<.105f&&v<.12f)return true;                      // great dome
  if((a-.36f)*(a-.36f)+(v-.16f)*(v-.16f)<.034f&&v<.2f)return true;         // half domes
  if(a<.022f&&v>-.42f&&v<0)return true;                                    // finial
  float m=fabsf(a-.70f);
  return v>-.30f?m<.05f:v>-.56f&&m<.055f*(v+.56f)*3.85f;                    // minarets
}
inline unsigned skylineAt(float u,float v,float px,bool left,float time){
  unsigned c=v<0?blend(0x583090,0xe05070,int(clamp(v+1,0,1)*256)):blend(0xe05070,0xf8c058,int(clamp(v*2,0,1)*256));
  int n=0;
  for(int i=0;i<4;i++){float a=u+(i&1?.25f:-.25f)*px,b=v+(i&2?.25f:-.25f)*px;n+=left?galataAt(a,b):sofiaAt(a,b);}
  if(!n)return c;
  c=blend(c,0x180a28,n*64);
  // Lit windows.
  if(n==4){
    float a=fabsf(u);
    float glow=.75f+.25f*sinf(time*3+u*9);
    bool lit=left?(a<.05f&&((v>-.12f&&v<-.03f)||(v>.12f&&v<.21f)||(v>.34f&&v<.42f)))
                 :(v>.22f&&v<.31f&&(a<.05f||fabsf(a-.2f)<.05f||fabsf(a-.4f)<.05f))||(v>.0f&&v<.07f&&(a<.035f||fabsf(a-.15f)<.035f));
    if(lit)c=blend(c,0xf8d068,int(glow*256));
  }
  return c;
}
template<int N> void ball(Raster<N>& r,int y0,int y1,const Pose& p,const Eye& e){
  const float ia=1/e.a,ib=1/e.b,soft=std::min(e.a,e.b)*.5f;
  const float R=e.iris,P=std::max(2.f,e.pupil),ir=1/(R*R),ip=1/(P*P);
  const bool heart=p.mood==love&&p.greet<=0,star=p.mood==excited&&p.greet<=0;
  const bool dial=p.mood==explorer&&p.greet<=0,city=p.mood==istanbul&&p.greet<=0,left=e.x<120;
  const unsigned lash=blend(p.skyBottom,0x080410,150),lidLow=blend(p.lid,p.skyBottom,70),lidHigh=blend(p.lid,0xf8f8f8,46);
  const float iP=1/P;
  const unsigned ink=0x0c0814,inkLow=blend(ink,p.irisDark,130);
  // Highlights follow the pupil only part of the way, like reflections of a fixed lamp.
  const float hx=e.ix-R*.34f,hy=e.iy-R*.40f,hr=R*(dial||city?.15f:.27f),lx=e.ix+R*.36f,ly=e.iy+R*.42f,lr=R*.13f;
  const float hri=.5f/hr,lri=.5f/lr,shadeK=1/(e.b*.36f);
  const float halo=1.16f,haloK=1/(halo*halo-1);
  int first=std::max(y0,int(e.y-e.b*halo)),last=std::min(y1-1,int(e.y+e.b*halo)+1);
  for(int y=first;y<=last;y++){
    float v=(y-e.y)*ib,vv=v*v;
    if(vv>=halo*halo)continue;
    float half=e.a*sqrtf(halo*halo-vv);
    int l=std::max(0,int(e.x-half)),rr=std::min(N-1,int(e.x+half)+1);
    Color* row=r.pixels+y*N;
    float dyi=y-e.iy,dyi2=dyi*dyi;
    // Worked out once per row: lid colour, and whether the highlights reach this row.
    const unsigned rowSkin=blend(lidHigh,lidLow,int(clamp(v*.5f+.5f,0,1)*256));
    const float down=dyi/R,reach=(R+1)*(R+1);
    const unsigned rowPupil=heart?blend(0x980c3c,0xe81850,int(clamp(.6f-down*.8f,0,1)*256)):blend(ink,inkLow,int(clamp(down*1.5f,0,1)*256));
    const bool bigRow=fabsf(y-hy)<hr*1.8f+1,smallRow=fabsf(y-ly)<lr+1;
    for(int x=l;x<=rr;x++){
      float u=(x-e.x)*ia,uu=u*u,f=uu+vv;
      int in=cover((1-f)*soft+.5f);
      unsigned under=0;
      if(in<256){
        // Soft socket shadow around the eye.
        under=unpack(row[x]);
        float s=(halo*halo-f)*haloK;
        if(s>0){s=std::min(s,1.f);under=blend(under,0x04020c,int(s*s*96));}
        if(!in){if(s>0)row[x]=pack(under,x,y);continue;}
      }
      // Lids: how far this pixel is below the upper edge and above the lower one.
      float up=(v-(e.top+e.tilt*u+e.topCurve*uu))*e.b,low=((e.bot+e.botCurve*uu)-v)*e.b;
      float open=std::min(up,low);
      unsigned c=0;
      if(open<-4&&f<.8f){row[x]=pack(rowSkin,x,y);continue;}   // plain lid
      if(open>-.5f){
        // White, shaded toward the rim and under the upper lid.
        float dx=x-e.ix,d2=dx*dx+dyi2,q=d2*ir;
        int w=d2<reach?cover((1-q)*R*.5f+.5f):0;
        if(w<256)c=blend(0xf8f8f8,0xa8b4d8,int(f*f*(v>0?150:190)));
        if(w){
          // Iris: dark rim, bright crescent at the bottom, fine rays.
          int k;
          if(heart)k=d2*ip<.3f?256:cover(heartIn(dx,dyi,P)+.5f);
          else k=cover((1-d2*ip)*P*.5f+.5f);
          unsigned s=rowPupil;
          if(k){
            if(dial)s=compassAt(dx*iP,dyi*iP,p.needleX,p.needleY,P);
            else if(city)s=skylineAt(dx*iP,dyi*iP,iP,left,p.time);
          }
          const unsigned core=s;
          if(k<256){
            float a=fdiv(dyi,fabsf(dx)+fabsf(dyi)+.01f),light=.42f+.55f*down+.20f*q;
            int ray=int((a+1)*21+(dx>0?3:0))&7;
            light+=((ray*5)&7)*.022f-.08f;
            if(q>.78f)light-=(q-.78f)*3.4f;
            s=blend(p.irisDark,p.irisLight,int(clamp(light,0,1)*256));
            if(k)s=blend(s,core,k);
          }
          c=w<256?blend(c,s,w):s;
        }
        float shade=up*shadeK;
        if(shade<1&&e.top>-1.15f){shade=1-std::max(0.f,shade);c=blend(c,0x140c30,int(shade*shade*120));}
        else if(v<-.45f)c=blend(c,0x202850,int((-.45f-v)*110));
        // Highlights lie on top of iris and pupil.
        float ax=x-hx,ay=y-hy;
        if(!bigRow){}
        else if(star){
          float m=hr*1.75f;ax=fabsf(ax);ay=fabsf(ay);
          if(ax<m&&ay<m){
            float s=(1-sqrtf(ax/m)-sqrtf(ay/m))*m*.55f+.4f,o=(hr*hr*.36f-ax*ax-ay*ay)/hr+.5f;
            c=blend(c,0xf8f8f8,cover(std::max(s,o)));
          }
        }else{float s=(hr*hr-ax*ax-ay*ay)*hri+.5f;if(s>0)c=blend(c,0xf8f8f8,cover(s));}
        ax=x-lx;ay=y-ly;
        float s=smallRow?(lr*lr-ax*ax-ay*ay)*lri+.5f:0;if(s>0)c=blend(c,0xf8f8f8,cover(s)*200>>8);
      }else c=0;
      int vis=cover(open+.5f);
      if(vis<256){
        unsigned skin=rowSkin;
        if(f>.8f)skin=blend(skin,p.skyBottom,int(std::min(1.f,(f-.8f)*3)*90));
        c=blend(skin,c,vis);
      }
      // Lash line along the upper edge, a thin crease along the lower one.
      if(e.top>-1.2f){int w=cover(2.3f-fabsf(up+.8f)+.5f);if(w)c=blend(c,lash,w);}
      if(e.bot<1.1f){int w=cover(1.1f-fabsf(low+.3f)+.5f);if(w)c=blend(c,lash,w*150>>8);}
      if(in<256)c=blend(under,c,in);
      row[x]=pack(c,x,y);
    }
  }
}
template<int N> void brows(Brush<N>& b,const Pose& p){
  if(p.mood==explorer&&p.greet<=0)return;   // under the hat
  const unsigned c=blend(p.lid,0xf8f8f8,100);
  for(int i=0;i<2;i++){
    const Eye& e=p.eye[i];
    const float L=25,x0=e.x+(i?3:-3),yb=e.y-e.brow+3;
    b.box(x0-L-1,yb-20,x0+L+1,yb+20,c,1-p.close,[&](float x,float y){
      float u=(x-x0)/L,uu=u*u;if(uu>=1)return 0.f;
      float w=4.4f*sqrtf(1-uu)*(1-.25f*u*(i?1:-1));
      return w-fabsf(y-(yb+e.browTilt*u*L+e.browCurve*uu))+.5f;
    });
  }
}
}
}
#include "scenes.h"
namespace city {
namespace eyes {
template<int N> void extras(Brush<N>& b,const Pose& p){
  const float t=p.time;float in=p.show*(1-p.sleep);
  switch(p.mood){
    case explorer:sunHat(b,p.eye[0].y-122-8,in);break;
    case photographer:{
      if(p.lens>0)cameraLens(b,p.eye[1].x,p.eye[1].y,46*(.6f+.4f*p.lens),p.hole,p.lens,t);
      // Viewfinder corners and the red light.
      const float a=in*.85f;
      for(int i=0;i<4;i++){
        float h=i&1?1:-1,w=i&2?1:-1,x=120+h*70,y=119+w*78;
        b.line(x,y,x-h*17,y,1.3f,0xf8f8f8,a);b.line(x,y,x,y-w*17,1.3f,0xf8f8f8,a);
      }
      b.disc(120,30,4,0xf84040,in*(fmodf(t,1.1f)<.7f?1:.25f));
      b.wash(0xf8f8f8,p.flash*in*.95f);
    }break;
    case flight:plane(b,p.planeX,p.planeY,p.planeWay,in,true);cloudBank(b,t,in);break;
    case istanbul:
      for(int i=0;i<5;i++){
        static const uint8_t at[5][2]={{52,48},{120,26},{190,50},{70,200},{172,202}};
        float u=fmodf(t*.55f+i*.37f,1);b.spark(at[i][0],at[i][1],(6+5*noise(i))*sinf(u*3.1416f),0xf8d878,in);
      }break;
    case ferry:
      seaAndFerry(b,t,in);
      if(p.gullX>-60)gull(b,p.gullX,p.gullY,1.25f,t,p.planeWay,in);
      break;
    case tea:teaGlass(b,t,in);break;
    case sleepy:
      in=p.show;
      for(int i=0;i<3;i++){
        float u=fmodf(t*.30f+i/3.f,1),s=3+7*u,x=172+26*u+4*sinf(u*7+i),y=62-44*u,a=in*fminf(1,u*5)*(1-ease((u-.7f)/.3f));
        const unsigned c=0xd8ccf8;float w=.9f+u;
        b.line(x-s,y-s,x+s,y-s,w,c,a);b.line(x+s,y-s,x-s,y+s,w,c,a);b.line(x-s,y+s,x+s,y+s,w,c,a);
      }break;
    case love:
      for(int i=0;i<6;i++){
        float u=fmodf(t*.26f+i*.37f,1),side=i&1?1:-1;
        float x=120+side*(30+24*noise(i+3)+34*u*(1-u))+5*sinf(t*2+i),y=214-196*u;
        if(u<.75f&&u>.2f)continue;   // not across the eyes
        b.heart(x,y,4+4*noise(i+9),i%3?0xf87898:0xf8b8d0,in*fminf(1,u*8)*(1-ease((u-.88f)/.12f)));
      }break;
    case happy:{
      for(int s=-1;s<=1;s+=2)b.glow(120+s*68,p.eye[0].y+48,22,13,0xf87888,in*.5f);
    }break;
    case excited:
      for(int i=0;i<7;i++){
        static const uint8_t at[7][2]={{44,58},{120,28},{197,60},{120,194},{66,196},{175,198},{84,36}};
        float u=fmodf(t*.9f+i*.39f,1),s=sinf(u*3.1416f);
        b.spark(at[i][0],at[i][1],(8+6*noise(i))*s,i&1?0xf8f8f8:0xf8e070,in);
      }break;
  }
}
template<int N> void footer(Brush<N>& b,const Pose& p,bool dots){
  // Bottom line: after a press the mood's place in the row (or the automatic
  // mode's sign), otherwise three dots waiting for the phone.
  const float y=219;
  float h=1-ease((p.hint-1.5f)/.3f);
  if(h>0&&p.hintKind==0){
    for(int i=0;i<p.count;i++){
      float a=(i-(p.count-1)*.5f)*.075f,x=120+112*sinf(a),yy=112*cosf(a)+118;
      if(yy>232)yy=232;
      b.disc(x,yy-3,i==p.place?4:2.f,i==p.place?0xf8f8f8:blend(p.lid,0xf8f8f8,60),h);
    }
  }else if(h>0){
    b.line(104,y-4,136,y-4,11,0x080c18,h*.8f);
    if(p.hintKind==1)for(int i=0;i<2;i++){float x=113+i*10;b.line(x,y-9,x+5,y-4,1.5f,0x70f0a0,h);b.line(x+5,y-4,x,y+1,1.5f,0x70f0a0,h);}
    else for(int i=0;i<2;i++)b.line(116+i*8,y-8,116+i*8,y,1.7f,0xf8d060,h);
  }else if(dots){
    float back=ease((p.hint-1.8f)/.3f);
    for(int i=0;i<3;i++){
      float u=fmodf(p.time*1.1f+3-i*.2f,1.7f),a=u<.5f?sinf(u*6.2832f):0;
      b.disc(108+i*12,y,2+1.2f*a,blend(p.lid,0xf8f8f8,int(40+170*a)),back);
    }
  }
}
template<int N> void draw(Raster<N>& r,int y0,int y1,const Pose& p){
  if(scenic(p.mood)&&p.greet<=0){
    Brush<N> b{r,y0,y1};
    if(p.mood==bosphorus)bosphorusScene(b,p.time);else windowScene(b,p.time);
    lid(b,p.show*ease((p.shown-.1f)/.5f));
    footer(b,p,false);
    return;
  }
  // Background, only on the round glass; the corners stay black.
  const float c=N*.5f-.5f;
  for(int y=y0;y<y1;y++){
    Color* row=r.pixels+y*N;
    float dy=y-c;int half=int(sqrtf(std::max(0.f,(c+1)*(c+1)-dy*dy)));
    int l=std::max(0,int(c)-half),rr=std::min(N-1,int(c)+1+half);
    unsigned sky=blend(p.skyTop,p.skyBottom,y*256/N);
    Color four[4];for(int x=0;x<4;x++)four[x]=pack(sky,x,y);
    std::fill(row,row+l,Color(0));std::fill(row+rr+1,row+N,Color(0));
    for(int x=l;x<=rr;x++)row[x]=four[x&3];
  }
  Brush<N> b{r,y0,y1};
  const float g=p.greet;
  if(g>0){
    // A ring spreads from the face.
    float u=clamp(g/.6f,0,1),w=clamp((g-.15f)/.6f,0,1);
    b.ring(120,112,50+76*ease(u),4*(1-u)+.4f,0x40c8f8,1-u);
    b.ring(120,112,50+76*ease(w),3*(1-w)+.4f,0x3088c8,g>.15f?1-w:0);
  }
  for(int i=0;i<2;i++)if(!(i&&p.lens>.98f&&g<=0))ball(r,y0,y1,p,p.eye[i]);
  brows(b,p);
  if(g>0){
    // Connected: a green badge with a tick pops in below the eyes.
    float s=clamp((g-.25f)/.2f,0,1);s=(s<1?s*(1+.7f*sinf(s*3.1416f)):1)*(1-p.close);
    if(s>.08f){
      const float x=120,y=196;
      b.disc(x,y,17*s,0x0c2030);b.disc(x,y,14.5f*s,0x30d078);
      b.line(x-6.5f*s,y+.5f*s,x-1.8f*s,y+5.2f*s,2*s,0xf8f8f8);b.line(x-1.8f*s,y+5.2f*s,x+7*s,y-5*s,2*s,0xf8f8f8);
    }
    return;
  }
  extras(b,p);
  footer(b,p,p.mood!=ferry&&p.mood!=tea&&p.mood!=flight&&p.sleep<.5f);
}
}
}
