#pragma once
#include "eyes.h"
// Flat, lively eyes that flow by while the card waits, between the moods and
// scenes of eyes.h. They glance about, turn, blink, squint, smile and now and
// then dash off one side and come back from the other, over the skyline of the
// city the trip goes to (Istanbul for now: a new city needs a skyline and faces).
//   Live l=reel::life(time,shown);           how the eyes behave, once per frame
//   reel::draw(raster,y0,y1,face,l,time);    for each band of rows
namespace city {
namespace reel {
using eyes::Brush;using eyes::ease;using eyes::lerp;using eyes::blend;using eyes::noise;using eyes::bump;
constexpr unsigned night=0x070914;
enum Shape{oval,heart,star,lidded,bead,tulip,cat,simit};
struct Face{Shape shape;unsigned c,pupil;};
const Face faces[]={
  {bead,0x1850c8,0x101828},{cat,0x98d848,0x101418},{tulip,0xe84058,0xf8d060},{heart,0xf87828,0xf8e8f0},
  {simit,0xd08038,0x301808},{oval,0x18b0e8,0xf0e8f8},{star,0xf8c838,0xf8f0d0},{lidded,0xa878f0,0xf0f060}};
constexpr int faceCount=sizeof faces/sizeof*faces;
// The whole row: numbers below `flat` are moods of eyes.h, the rest are faces above.
constexpr int flat=100;
const uint8_t row[]={flat+0,flat+1,eyes::happy,flat+2,eyes::istanbul,flat+3,eyes::ferry,flat+4,eyes::curious,flat+5,eyes::tea,
                     flat+6,eyes::bosphorus,flat+7,eyes::love,eyes::photographer,eyes::explorer,eyes::excited,eyes::flight,eyes::window};
constexpr int rowCount=sizeof row;
struct Live{
  float x=0,y=0,scale=1,open=1;      // the pair: place, size, 0 = shut
  float gx=0,gy=0,pupil=1;           // look, -1..1
  float lid=0,cheek=0;               // upper lid down, lower lid up in a smile
  float gullX=-99,gullY=0,gullWay=1;
};
inline Live life(float t,float tiltX=0,float tiltY=0){
  Live l;
  // A look is held, then the pupils jump and the head follows a moment later.
  constexpr float hold=1.15f;
  const int n=int(floorf(t/hold));const float u=t-n*hold;
  auto lookX=[](int k){const float a=noise(k*5+3);return a<.30f?0.f:(noise(k*5+4)<.5f?-1:1)*(.55f+.45f*noise(k*5+6));};
  auto lookY=[](int k){return (noise(k*5+7)-.45f)*.9f;};
  const float eye=ease((u-.02f)/.13f),head=ease((u-.10f)/.38f);
  l.gx=lerp(lookX(n-1),lookX(n),eye);l.gy=lerp(lookY(n-1),lookY(n),eye);
  l.x=lerp(lookX(n-1),lookX(n),head)*15;l.y=lerp(lookY(n-1),lookY(n),head)*7+1.6f*sinf(t*1.9f);
  l.scale=1+.012f*sinf(t*1.9f+1);
  // An expression every few seconds: sly, a smile, surprise, or none.
  constexpr float moodTime=3.7f;
  const int m=int(floorf(t/moodTime));const float v=t-m*moodTime,in=ease((v-.3f)/.16f)*(1-ease((v-2.3f)/.18f)),kind=noise(m*11+2);
  if(kind<.24f)l.lid=.46f*in;
  else if(kind<.50f){l.cheek=in;l.y-=6*in*fabsf(sinf(v*5.2f));}
  else if(kind<.64f){const float hit=in*expf(-std::max(0.f,v-.4f)*.9f);l.scale*=1+.11f*hit;l.pupil=1-.42f*hit;}
  // Blinks, now and then two.
  const float every=2.9f;const int b=int(floorf(t/every));const float w=t-b*every,at=.4f+noise(b+77)*1.7f;
  float shut=bump(w,at,.10f);if(noise(b+500)>.65f)shut=std::max(shut,bump(w,at+.27f,.09f));
  l.open=1-shut;
  // Out on one side, back in on the other.
  constexpr float dash=12.5f;
  const int d=int(floorf(t/dash));const float q=(t-d*dash-9.4f)/.9f;
  if(q>0&&q<1){
    const float way=noise(d*3+1)<.5f?-1:1;
    l.x+=way*(q<.12f?-14*ease(q/.12f):q<.5f?-14+264*powf((q-.12f)/.38f,2):-250*powf((1-q)/.5f,2.4f));
    l.gx=way;l.lid*=1-ease(q/.1f);
  }
  // A gull flies over and the eyes go with it.
  constexpr float pass=17;
  const int g=int(floorf(t/pass));const float s=(t-g*pass-3.5f)/3.6f;
  if(s>0&&s<1){
    l.gullWay=g&1?-1:1;l.gullX=120+l.gullWay*(s*2-1)*150;l.gullY=44-10*sinf(s*3.1416f);
    const float f=ease(s*6)*ease((1-s)*6);
    l.gx=lerp(l.gx,clamp((l.gullX-120)/95,-1,1),f);l.gy=lerp(l.gy,-.9f,f);l.x=lerp(l.x,(l.gullX-120)*.09f,f);l.lid*=1-f;l.cheek*=1-f;
  }
  l.gx=clamp(l.gx+tiltX*.6f,-1.1f,1.1f);l.gy=clamp(l.gy+tiltY*.5f,-1,1);
  return l;
}
// Istanbul from the water, 480 pixels round: heights above the ground line.
inline float skyline(int x){
  auto dome=[&](float c,float r,float base){const float d=(x-c)/r;return fabsf(d)<1?base+r*.86f*sqrtf(1-d*d):0.f;};
  auto box=[&](float c,float w,float h){return fabsf(x-c)<=w?h:0.f;};
  auto needle=[&](float c,float h){const float d=fabsf(x-c);return d<=1.6f?h+(1.6f-d)*5:d<=2.6f?h*.62f:0.f;};
  float h=5+4*floorf(noise(x/9+40)*2.6f);
  // A great mosque with four minarets
  h=std::max({h,box(90,34,9),dome(90,20,13),dome(68,11,9),dome(112,11,9),needle(48,42),needle(60,37),needle(120,37),needle(132,42)});
  // Galata Tower
  const float g=fabsf(x-215.f);h=std::max({h,box(215,7,31),box(215,8.5f,27)*(h<20),g<8?33+(8-g)*2.1f:0.f});
  // The old mosque with the wide dome
  h=std::max({h,box(300,28,12),dome(300,21,12),dome(277,9,10),dome(323,9,10),needle(266,33),needle(334,33)});
  // Maiden's Tower, alone on its rock
  if(x>385&&x<455)h=std::max({2.f,box(420,13,8),box(424,4.5f,24),needle(424,29)});
  return h;
}
// Drawn after the eyes: their lids are painted in the colour of the night.
template<int N> void backdrop(Brush<N>& b,float t,float rise=1){
  static uint8_t heights[480];static bool made=false;
  if(!made){for(int i=0;i<480;i++)heights[i]=uint8_t(skyline(i));made=true;}      // the same values whichever core is first
  const float go=t*5;const int whole=int(go);const float part=go-whole;
  for(int x=0;x<N;x++){
    const int i=(x+whole)%480,j=(i+1)%480;
    const float top=226+(1-rise)*60-(heights[i]*(1-part)+heights[j]*part);
    for(int y=std::max(b.y0,int(top)-1);y<b.y1;y++){
      const int w=eyes::cover(y-top+.5f);if(!w)continue;
      const bool lit=y>top+4&&y<224&&(i%7==3)&&(y%6==2)&&noise(i*31+y)>.45f;
      b.dot(x,y,y>=226?blend(0x142850,night,(y-226)*18):lit?0xf0b850:0x1c2c58,w);
    }
  }
}
template<int N> void sparkles(Brush<N>& b,float t,int count,float strength=1){
  for(int i=0;i<count;i++){                 // each somewhere new every time it lights
    const float q=t*1.1f+i*.37f;const int n=int(floorf(q));const float f=q-n;
    const float a=noise(n*7+i*31)*6.283f,d=62+44*noise(n*13+i*17+5);
    b.spark(120+d*cosf(a),112+d*sinf(a)*.9f,(5+8*noise(n+i*9))*sinf(f*3.1416f)*strength,0xf8e8f0);
  }
}
inline float turn(float x,float y){           // angle in turns, good to a quarter of a degree
  const float ax=fabsf(x),ay=fabsf(y),m=std::max(ax,ay);
  if(m<1e-3f)return 0;
  const float q=std::min(ax,ay)/m;
  float a=q*(.7853982f+.273f*(1-q));
  if(ay>ax)a=1.5707963f-a;
  if(x<0)a=3.1415927f-a;
  if(y<0)a=6.2831853f-a;
  return a/6.2831853f;
}
// Two shut eyes: thin curves, a little lower in the middle (upward in a smile).
template<int N> void arcs(Brush<N>& b,float x,float y,unsigned c,float bend=9){
  for(int s=-1;s<=1;s+=2)for(int i=0;i<8;i++){
    const float u=i/4.f-1,v=(i+1)/4.f-1;
    b.line(120+x+s*47+u*34,y+137-u*u*bend,120+x+s*47+v*34,y+137-v*v*bend,1.9f,c);
  }
}
template<int N> void wear(Brush<N>& b,const Face& k,const Live& l,float t){
  if(l.open<.07f){arcs(b,l.x,l.y,k.c,l.cheek>.5f?-9:9);return;}
  const float o=l.open;
  if(k.shape==cat)for(int s=-1;s<=1;s+=2){      // whiskers
    const float x=120+l.x*.8f,y=l.y*.7f;
    for(int i=0;i<2;i++)b.line(x+s*62,176+i*8+y,x+s*96,170+i*15+y+2*sinf(t*2+i),1,0x8890a8,.8f);
    if(s>0){b.poly({{x-6,168+y},{x+6,168+y},{x,175+y}},0xe898a8);}
  }
  for(int s=-1;s<=1;s+=2){
    // The eye on the side it turns to comes nearer the edge and gets narrower.
    const float size=l.scale*(1+s*l.gx*.05f),A=42*size*(1-.10f*std::max(0.f,s*l.gx)),B=50*size;
    const float cx=120+s*47+l.x,cy=lerp(134,120,o)+l.y;
    if(cx<-A-4||cx>N+A+4)continue;
    const float px=cx-s*3+l.gx*13,py=cy+(3+l.gy*12)*o;
    if(k.shape==heart)b.box(cx-A*1.1f,cy-B*o,cx+A*1.1f,cy+B*o,k.c,1,[=](float x,float y){return eyes::heartIn(x-cx,(y-cy)/o,A)*o+.5f;});
    else if(k.shape==star)b.box(cx-B,cy-B*o,cx+B,cy+B*o,k.c,1,[=](float x,float y){
      x-=cx;y=(y-cy)/o;const float d=sqrtf(x*x+y*y);
      float a=turn(-y,x)*5+.5f;a=fabsf((a-floorf(a))*2-1);                    // 0 at a point, 1 at a notch
      return (B*.94f*(.50f+.50f*powf(1-a,1.5f))-d)*.7f*o+.5f;});
    else{
      const float ia=1/(A*A),ib=1/(B*B*o*o),kk=A*.5f;
      const float cut=k.shape==lidded?cy-B*o*.22f:-99;const bool cup=k.shape==tulip;
      b.box(cx-A-1,cy-B*o-1,cx+A+1,cy+B*o+1,k.c,1,[=](float x,float y){
        const float dx=x-cx,dy=y-cy;float d=(1-dx*dx*ia-dy*dy*ib)*kk+.5f;
        if(cut>-99)d=std::min(d,y-cut+.5f+dx*s*-.10f);
        if(cup){float w=fabsf(dx)/A*1.5f;w=fabsf(w-floorf(w+.5f))*2;d=std::min((1-dx*dx*ia*1.1f-(dy>0?dy*dy*ib:0))*kk+.5f,(dy+B*o*(.72f-.50f*w))*.6f);}
        return d;});
    }
    const float P=l.pupil*size;
    if(k.shape==bead){       // the blue bead against the evil eye
      const float mx=(cx+px)*.5f,my=(cy+py)*.5f;
      b.ellipse(mx,my,A*.70f,B*.70f*o,0xf4f4f8);b.ellipse(lerp(mx,px,.6f),lerp(my,py,.6f),A*.48f,B*.48f*o,0x50b8f0);b.ellipse(px,py,A*.25f*P,B*.25f*o*P,k.pupil);
    }else if(k.shape==simit){  // a ring with sesame, the eye looks through it
      b.ellipse(cx,cy,A*.93f,B*.93f*o,0xe09848,.55f);
      for(int i=0;i<22;i++){const float a=i*.2856f+noise(i)*.2f,r=.70f+.21f*noise(i+30);b.ellipse(cx+A*r*cosf(a),cy+B*o*r*sinf(a),2.2f,1.5f*o+.3f,0xf8e8c0);}
      b.ellipse(cx,cy,A*.56f,B*.56f*o,0xf8f0e0);b.ellipse(lerp(cx,px,.8f),lerp(cy,py,.8f),A*.27f*P,B*.27f*o*P,k.pupil);
    }else if(k.shape==cat){
      b.ellipse(px,py,(5.5f+5*(l.pupil<1?0:l.cheek))*size,31*size*o,k.pupil);b.ellipse(px+5,py-13*o,4.2f,5*o,0xf8f8f8);
    }else{
      const float w=k.shape==star||k.shape==heart?10:k.shape==oval?17:12;
      b.ellipse(px,py+(k.shape==lidded?11:k.shape==tulip?8:1)*o,w*P,w*1.45f*P*o,k.pupil);
    }
    if(l.lid>.02f){          // sly: the lid comes down, lower toward the nose
      const float y=cy-B*o*1.05f+l.lid*B*o*1.35f,z=5*l.lid;
      b.poly({{cx-A-4,cy-B-6},{cx+A+4,cy-B-6},{cx+A+4,y-s*z},{cx-A-4,y+s*z}},night);
    }
    if(l.cheek>.02f)b.ellipse(cx,cy+B*o*(1.95f-.55f*l.cheek),A*1.3f,B*o*.95f,night);
    if(k.shape==cat){        // ears that twitch, standing behind the lids' edge
      const float x=120+l.x*.8f,y=l.y*.7f,flick=s>0?bump(fmodf(t,3.1f),1.4f,.16f)*7:bump(fmodf(t,4.3f),2.9f,.16f)*7;
      b.poly({{x+s*36,58+y},{x+s*(76+flick),24+y+flick*.5f},{x+s*90,80+y},{x+s*66,64+y}},0x586078);
      b.poly({{x+s*50,56+y},{x+s*(74+flick*.8f),36+y+flick*.5f},{x+s*81,70+y},{x+s*66,60+y}},0xe898a8);
    }
  }
}
// `count`/`place`: the row of dots after a press of BOOT, h = how visible.
template<int N> void draw(Raster<N>& r,int y0,int y1,int face,const Live& l,float t){
  Brush<N> b{r,y0,y1};
  for(int y=y0;y<y1;y++)b.fill(y,night);
  sparkles(b,t,4);
  if(l.gullX>-90)eyes::gull(b,l.gullX,l.gullY,1.f,t,l.gullWay,1);
  wear(b,faces[face],l,t);
  backdrop(b,t);
}
// Night outside a circle: 0 = all covered, 1 = open.
template<int N> void curtain(Raster<N>& r,int y0,int y1,float open){
  if(open>=1)return;
  const float R=ease(open)*172;
  Brush<N> b{r,y0,y1};
  for(int y=y0;y<y1;y++){
    const float dy=y-120.f,h=R*R-dy*dy;
    if(h<=0){b.fill(y,night);continue;}
    const int w=int(sqrtf(h));
    if(120-w>0)b.fill(y,night,0,120-w-1);
    if(120+w<N-1)b.fill(y,night,120+w+1,N-1);
  }
}
}
}
