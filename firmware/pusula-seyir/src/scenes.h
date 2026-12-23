#pragma once
// Travel props around the eyes, and the two scenes shown without eyes: the
// Bosphorus at sunset and the view from a plane window. No map anywhere.
namespace city {
namespace eyes {
// Rows of round puffs: height 0..1 of a cloud edge at x.
inline float puff(float x,float w,int salt){
  float n=floorf(x/w),u=(x/w-n)*2-1;
  return sqrtf(std::max(0.f,1-u*u))*(.55f+.45f*noise(int(n)+salt));
}
template<int N> void sunHat(Brush<N>& b,float dy,float in){
  if(in<=0)return;
  const float y=60+dy*.5f-46*(1-in);
  b.ellipse(120,y+7,92,13,0x081c18,.35f*in);                       // shadow on the brow
  b.ellipse(120,y-6,55,43,0xe0c088,1,y);b.ellipse(104,y-22,24,15,0xf0d8a8,.7f);
  b.ellipse(120,y,92,12.5f,0xb88c50);b.ellipse(120,y-2.5f,92,11.5f,0xe8cc98);
  b.ellipse(120,y-6,56,11,0x7c4424);b.ellipse(120,y-12,55.2f,11,0xe0c088);
  b.line(120,y-47,120,y-14,1,0xc09c60,.8f);b.disc(120,y-48,4,0xb88c50);
}
template<int N> void cameraLens(Brush<N>& b,float x,float y,float R,float hole,float in,float t){
  b.disc(x,y+2,R+4,0x04060c,in*.5f);
  b.disc(x,y,R+1,0x181c28,in);b.disc(x,y,R-1,0x4c5468,in);b.disc(x,y,R-4,0x282e3c,in);
  // Focus ring: grips that turn while focusing.
  const float turn=.5f*sinf(t*1.2f)+(1-hole)*.9f;
  for(int i=0;i<20;i++){
    float a=i*.31416f+turn,c=cosf(a),s=sinf(a);
    b.line(x+c*(R-8),y+s*(R-8),x+c*(R-4.5f),y+s*(R-4.5f),1.1f,0x8c98b0,in);
  }
  b.disc(x,y,R-10,0xd8a040,in);b.disc(x,y,R-11.5f,0x0c1020,in);
  // Glass, then six blades around the opening.
  const float G=R-14,H=std::max(.5f,G*.74f*hole);
  b.disc(x,y,G,0x202c50,in);
  b.box(x-G,y-G,x+G,y+G,0x5868a0,in,[=](float px,float py){
    float u=px-x,v=py-y,d2=u*u+v*v;if(d2>G*G)return 0.f;
    float a=fabsf(u),h=std::max(a*.866f+fabsf(v)*.5f,fabsf(v));      // hexagon
    if(h<H)return 0.f;
    float e=fabsf(fmodf(fabsf(u*.6f+v*.8f)+64,9)-4.5f);return .35f+.12f*e*.5f;});
  b.box(x-H-1,y-H-1,x+H+1,y+H+1,0x060814,in,[=](float px,float py){
    float a=fabsf(px-x),v=fabsf(py-y);return H-std::max(a*.866f+v*.5f,v)+.5f;});
  // Coated-glass reflections.
  b.glow(x+G*.25f,y+G*.42f,G*.75f,G*.5f,0x9040d0,in*.75f);b.glow(x-G*.2f,y-G*.35f,G*.8f,G*.55f,0x30a8c8,in*.6f);
  b.ellipse(x-G*.38f,y-G*.46f,G*.26f,G*.2f,0xf8f8f8,in*.92f);b.disc(x+G*.42f,y+G*.42f,G*.1f,0xf8f8f8,in*.6f);
}
// An airliner seen from the side, flying toward way (+1 right).
template<int N> void plane(Brush<N>& b,float x,float y,float way,float in,bool trail){
  if(in<=0||x<-190||x>430)return;
  const float d=way;
  auto P=[&](float u,float v){return V(x+d*u,y+v);};
  if(trail)for(int i=0;i<14;i++){
    float u=-28-i*11,w=2.6f-i*.12f;
    b.rect(x+d*u,y+1-w,x+d*(u-11),y+1+w,0xf8f8f8,in*(.7f-i*.05f));
  }
  b.poly({P(3,-2),P(-5,-2),P(-13,-12),P(-9,-12)},0xa8b8d0,in);        // far wing
  b.line(x-d*17,y,x+d*15,y,5,0x90a4c0,in);b.line(x-d*17,y-.8f,x+d*15.5f,y-.8f,4.4f,0xf8f8f8,in);
  b.poly({P(-14,-3),P(-21,-3),P(-26,-15),P(-20,-15)},0xe83838,in);    // tail
  b.poly({P(-16,0),P(-21,0),P(-27,4),P(-23,4)},0xb8c4d8,in);
  b.line(x-d*15,y+1.6f,x+d*14,y+1.6f,.7f,0xe83838,in);
  for(int i=0;i<6;i++)b.disc(x+d*(8-i*4),y-1.6f,1,0x3878b8,in);
  b.poly({P(17,-3),P(13,-4),P(13,-1.6f),P(19,-1.6f)},0x305880,in);    // cockpit
  b.poly({P(5,1),P(-4,1),P(-15,14),P(-10,14)},0xd0d8e8,in);           // near wing
  b.line(x-d*3,y+8,x+d*2,y+8,1.8f,0x8898b0,in);                       // engine
}
template<int N> void cloudBank(Brush<N>& b,float t,float in){
  if(in<=0)return;
  float top[N];
  const float drop=(1-in)*60;
  for(int x=0;x<N;x++)top[x]=210+drop-16*puff(x+t*9,46,5)-4*sinf(x*.02f+t*.2f);
  b.layer(top,0xb8dcf0,0x90c4e4,195,240,.9f);
  for(int x=0;x<N;x++)top[x]=224+drop-17*puff(x+t*17+20,58,31);
  b.layer(top,0xf8f8f8,0xd0e4f4,208,240);
}
template<int N> void gull(Brush<N>& b,float x,float y,float s,float t,float way,float in){
  const float f=sinf(t*8.5f),e=f*7*s,m=f*2.5f*s;
  for(int k=0;k<2;k++){
    const unsigned c=k?0xf8f8f8:0x203848;const float o=k?0:1.1f,a=in*(k?1:.45f);
    b.line(x,y,x-9*s,y-5*s-m,1.9f*s+o,c,a);b.line(x-9*s,y-5*s-m,x-19*s,y-2*s-e,1.3f*s+o,c,a);
    b.line(x,y,x+9*s,y-5*s-m,1.9f*s+o,c,a);b.line(x+9*s,y-5*s-m,x+19*s,y-2*s-e,1.3f*s+o,c,a);
    b.line(x-way*6*s,y+1.4f*s,x+way*6*s,y,2.4f*s+o,c,a);
  }
  b.disc(x-19*s,y-2*s-e,1.5f*s,0x404858,in);b.disc(x+19*s,y-2*s-e,1.5f*s,0x404858,in);
  b.line(x+way*7*s,y,x+way*10.5f*s,y+.8f*s,1.1f*s,0xf8a020,in);
}
// A Bosphorus ferry, s=1: 72 px long; night 0..1 darkens it and lights the windows.
template<int N> void ferryBoat(Brush<N>& b,float x,float y,float s,float way,float t,float night,float in){
  const int dim=int(night*150);
  auto C=[&](unsigned c){return blend(c,0x141c38,dim);};
  auto P=[&](float u,float v){return V(x+way*u*s,y+v*s);};
  auto R=[&](float u0,float v0,float u1,float v1,unsigned c){b.rect(x+way*u0*s,y+v0*s,x+way*u1*s,y+v1*s,c,in);};
  for(int i=0;i<5;i++){
    float u=fmodf(t*.35f+i*.2f,1);
    b.disc(x+way*(-4-34*u)*s,y-(33+15*u)*s,(2+5*u)*s,C(0xe0e4ec),in*.5f*(1-u)*fminf(1,u*6));
  }
  R(-5,-33,3,-21,C(0xf8c030));R(-5,-33.5f,3,-30,C(0x202028));          // funnel
  R(9,-27,17,-20,C(0xf0f0e8));R(-20,-20.5f,21,-12,C(0xf8f4e8));R(-29,-12.5f,29,-3,C(0xf8f8f8));
  R(-21,-21,22,-19.6f,C(0xb87840));R(-30,-13,30,-11.8f,C(0xb87840));
  const unsigned glass=night>.4f?0xf8d060:0x386088;
  for(int i=0;i<9;i++)R(-25+i*6,-9.5f,-21.5f+i*6,-6,glass);
  for(int i=0;i<6;i++)R(-17+i*6,-17.6f,-13.5f+i*6,-14.6f,glass);
  R(12,-25.5f,16,-22.5f,glass);
  b.poly({P(-35,-3.5f),P(37,-3.5f),P(31,8),P(-30,8)},C(0x283048),in);
  b.poly({P(-35,-3.5f),P(37,-3.5f),P(36,-1.5f),P(-34,-1.5f)},C(0xe04038),in);
}
template<int N> void seaAndFerry(Brush<N>& b,float t,float in){
  if(in<=0)return;
  const float drop=(1-in)*70;
  float top[N];
  for(int x=0;x<N;x++)top[x]=190+drop+2.6f*sinf(x*.07f+t*1.1f)+1.5f*sinf(x*.031f-t*.7f);
  b.layer(top,0x40a8c0,0x186888,186,240);
  float u=fmodf(t/19,1),x=-50+340*u;
  ferryBoat(b,x,197+drop+1.6f*sinf(t*1.6f),1.05f,1,t,0,in);
  for(int x=0;x<N;x++)top[x]=207+drop+3.4f*sinf(x*.055f-t*1.5f)+1.6f*sinf(x*.12f+t);
  for(int x=0;x<N;x++)top[x]-=1.6f;
  b.layer(top,0xd8f4f8,0xd8f4f8,0,1,.8f);                               // foam
  for(int x=0;x<N;x++)top[x]+=2.6f;
  b.layer(top,0x2890b0,0x0c4868,204,240);
}
// Tea in a tulip glass, with its red and white saucer.
template<int N> void teaGlass(Brush<N>& b,float t,float in){
  if(in<=0)return;
  const float x0=120,y0=163+(1-in)*80,H=55;
  b.ellipse(x0,y0+H+3,45,9.5f,0x180810,.5f*in);
  b.ellipse(x0,y0+H,43,9,0xf0ece4,in);b.ellipse(x0,y0+H-1,37,7,0xd03830,in);b.ellipse(x0,y0+H-1.2f,31,5.6f,0xf8f4ec,in);
  auto half=[](float v){     // half width down the glass, v 0..1
    float w=20-7.5f*bump(v,.42f,.36f)+1.5f*bump(v,.78f,.24f);
    return v>.88f?w-9*(v-.88f)*(v-.88f)*69:w;};
  for(int y=std::max(b.y0,int(y0));y<=std::min(b.y1-1,int(y0+H));y++){
    float v=(y-y0)/H,w=half(v);
    for(int x=int(x0-w)-1;x<=int(x0+w)+1;x++){
      float d=fabsf(x-x0);int k=cover(w-d+.5f);if(!k)continue;
      float u=(x-x0)/w;
      unsigned c;int a=int(in*256);
      if(v<.17f){c=0xe8f0f4;a=int(a*(.22f+.5f*u*u*u*u));}
      else{
        c=blend(0xe85818,0x8c1c0c,int(clamp(u*u*.8f+(v-.17f)*.45f,0,1)*256));
        if(v<.21f)c=0xf89048;
        if(v>.93f){c=blend(c,0xf0f0f0,120);}
      }
      if(fabsf(u+.55f)<.10f&&v<.9f){c=blend(c,0xf8f8f8,150);a=std::max(a*4/5,a);}
      if(d>w-1.3f)c=blend(c,0xf8f8f8,130);
      b.dot(x,y,c,k*a>>8);
    }
  }
  b.ellipse(x0,y0+.17f*H,16.5f,2.6f,0xf8a058,in*.8f);
  for(int s=-1;s<=1;s+=2)b.line(x0+s*19.5f-1,y0,x0+s*19.5f+1,y0,.9f,0xf8f8f8,in);
  b.line(x0-19,y0,x0+19,y0,.7f,0xf8f8f8,in*.55f);
  // Spoon.
  b.line(x0+28,y0+H-3,x0+52,y0+H-9,1.3f,0xd0d4dc,in);b.ellipse(x0+26,y0+H-2.4f,6,2.6f,0xe8ecf0,in);
  // Steam: three wavering ribbons, soft at the edges and fading as they rise.
  for(int y=std::max(b.y0,int(y0-90));y<std::min(b.y1,int(y0-2));y++){
    const float v=(y0-3-y)/87;
    for(int k=0;k<3;k++){
      const float x=x0+(k-1)*11+(3+8*v)*sinf(v*5.5f-t*2.1f+k*2.1f),w=3.2f+5*v;
      const float a=in*.62f*sinf(clamp(v,0,1)*3.1416f)*(.75f+.25f*sinf(t*.9f+k*2));
      for(int i=int(x-w);i<=int(x+w)+1;i++){float d=(i-x)/w,q=1-d*d;if(q>0)b.dot(i,y,0xf8f0e8,int(q*q*a*256));}
    }
  }
}
// ---- Scenes without eyes -----------------------------------------------------
// The eyelid that opens onto a scene and closes over it, open 0..1.
template<int N> void lid(Brush<N>& b,float open){
  if(open>=1)return;
  const float H=open*230;
  for(int y=b.y0;y<b.y1;y++){
    float d=1-fabsf(y+.5f-N*.5f)/std::max(H,.01f);
    unsigned c=blend(0x0a1630,0x16305a,y*256/N);
    if(d<=0){b.fill(y,c);continue;}
    int w=int(130*sqrtf(d));
    if(w>=N/2)continue;
    b.fill(y,c,0,N/2-w-1);b.fill(y,c,N/2+w,N-1);
  }
}
template<int N> void minaret(Brush<N>& b,float x,float base,float h,float w,unsigned c){
  b.rect(x-w,base-h,x+w,base+2,c);b.rect(x-w-1.2f,base-h*.68f,x+w+1.2f,base-h*.68f+2.2f,c);
  b.poly({V(x-w-.6f,base-h),V(x+w+.6f,base-h),V(x,base-h-11)},c);
}
template<int N> void bosphorusScene(Brush<N>& b,float time){
  // 40 seconds: the sun sets behind the city, the lights come on, a new day breaks.
  const float u=fmodf(time,40)/40;
  const float night=ease((u-.34f)/.22f)*(1-ease((u-.88f)/.12f)),sunY=u<.88f?78+92*ease(u/.46f):170-92*ease((u-.88f)/.12f);
  const int n=int(night*256),low=int(ease((sunY-78)/80)*256);
  const unsigned high=blend(blend(0x3878c0,0x5c3c90,low),0x080e28,n),mid=blend(blend(0x90b8d8,0xe05c78,low),0x142048,n),
    glow=blend(blend(0xf8dca0,0xf89848,low),0x304070,n);
  const float sea=156;
  for(int y=b.y0;y<b.y1;y++){
    float v=y/sea;
    unsigned c;
    if(v<1)c=v<.55f?blend(high,mid,int(v/.55f*256)):blend(mid,glow,int((v-.55f)/.45f*256));
    else{float w=(y-sea)/(N-sea);c=blend(blend(glow,mid,int(std::min(1.f,w*1.6f)*256)),blend(0x103858,0x060c20,n),int((.38f+.5f*w)*256));}
    b.fill(y,c);
  }
  if(night>.05f){
    for(int i=0;i<26;i++){
      float x=240*noise(i*3+1),y=100*noise(i*3+2),tw=.55f+.45f*sinf(time*2.2f+i*1.9f);
      b.disc(x,y,.7f+.6f*noise(i*3+3),0xf8f8f0,night*tw);
    }
    b.box(156,36,188,68,0xf8f0d0,night,[](float x,float y){
      float a=x-172,c=y-52,d=x-179,e=y-47;return std::min((225-a*a-c*c)/30,(d*d+e*e-182)/27)+.5f;});
  }
  if(sunY<169){b.glow(104,sunY,62,62,0xf8e0a0,.55f*(1-night),sea-1);b.ellipse(104,sunY,19,19,blend(0xf8f0b8,0xf87040,low),1,sea-1);}
  // Far hills, then the city against the light.
  float top[N];
  for(int x=0;x<N;x++)top[x]=sea-13-6*sinf(x*.031f+.6f)-3*sinf(x*.083f);
  const unsigned far=blend(blend(mid,0x503860,120),0x101838,n),ink=blend(0x2c1c40,0x060a1c,n);
  b.layer(top,far,far,0,1,1,int(sea)+1);
  for(int x=0;x<N;x++){
    float hill=8+8*bump(x,58,62)+7*bump(x,122,52);
    top[x]=x<176?sea-hill-5*noise(x/8+11)*(x%8<7):sea-3-2*sinf(x*.2f);
  }
  b.layer(top,ink,ink,0,1,1,int(sea)+1);
  // Galata Tower.
  b.rect(38,sea-54,52,sea,ink);b.rect(35.5f,sea-56,54.5f,sea-52,ink);b.rect(38.5f,sea-62,51.5f,sea-55,ink);
  b.poly({V(36.5f,sea-61.5f),V(53.5f,sea-61.5f),V(45,sea-82)},ink);b.line(45,sea-88,45,sea-80,.7f,ink);
  // Hagia Sophia.
  b.disc(122,sea-27,17.5f,ink);b.disc(104,sea-19,11,ink);b.disc(140,sea-19,11,ink);b.rect(96,sea-24,148,sea,ink);
  b.line(122,sea-50,122,sea-42,.8f,ink);
  minaret(b,88,sea,49,1.9f,ink);minaret(b,156,sea,49,1.9f,ink);minaret(b,98,sea,43,1.7f,ink);minaret(b,146,sea,43,1.7f,ink);
  // The bridge.
  const float deck=sea-15;
  b.rect(172,deck-1.2f,240,deck+1.2f,ink);
  for(int k=0;k<2;k++){float x=190+k*58;b.rect(x-2.6f,deck-35,x-.6f,sea,ink);b.rect(x+.6f,deck-35,x+2.6f,sea,ink);}
  for(int i=0;i<14;i++){
    auto cable=[&](float x){float d=(x-219)/29;return deck-34+30*(1-std::min(1.f,d*d));};
    float x=190+i*4.f;
    b.line(x,cable(x),x+4,cable(x+4),.75f,ink);if(i)b.line(x,cable(x),x,deck,.4f,ink,.7f);
  }
  b.line(190,deck-34,170,deck,.75f,ink);
  // Windows and bridge lights after dark.
  if(night>.02f){
    for(int i=0;i<34;i++){
      float x=8+164*noise(i+200),y=sea-2-11*noise(i+300);
      b.rect(x,y-1.6f,x+1.7f,y,0xf8c858,night*(noise(i+int(time*.4f+i*.3f)*7)>.18f?1:.15f));
    }
    for(int i=0;i<3;i++)b.rect(43.8f,sea-46+i*13,46.2f,sea-42+i*13,0xf8c858,night);
    b.rect(39.5f,sea-60,50.5f,sea-58,0xf8c858,night*.9f);
    for(int i=0;i<5;i++)b.rect(110+i*5.5f,sea-29,112+i*5.5f,sea-26,0xf8c858,night);
    for(int i=0;i<13;i++)b.disc(176+i*5,deck-1.5f,1,i&1?0x78c8f8:0xf878a8,night*(.6f+.4f*sinf(time*3-i*.7f)));
  }
  // Light on the water: broken streaks under the sun or the moon.
  const float lx=lerp(104,172,night),la=night>.5f?.5f:.8f*(1-ease((sunY-150)/20)*.6f);
  for(int y=std::max(b.y0,int(sea)+2);y<b.y1;y++){
    if(y%3==2)continue;
    float w=(y-sea)*.22f+7,k=noise(y/3+int(time*3+y*.13f)*17);
    float x=lx+(k-.5f)*w*1.3f+3*sinf(time*1.7f+y*.4f),h=w*(.35f+.65f*noise(y/3*7+int(time*2.3f)));
    for(int i=std::max(0,int(x-h));i<=std::min(N-1,int(x+h));i++){float d=1-fabsf(i-x)/h;b.dot(i,y,night>.5f?0xe8e8d8:0xf8d890,int(clamp(d*1.6f,0,1)*la*256));}
  }
  float f=fmodf(time/26,1);
  ferryBoat(b,300-360*f,185+1.3f*sinf(time*1.4f),.95f,-1,time,night,1);
  for(int x=0;x<N;x++)top[x]=205+2.8f*sinf(x*.05f+time*1.2f)+1.4f*sinf(x*.11f-time*.9f);
  const unsigned wave=blend(blend(0x285878,0x5c3c68,low>>1),0x0a1430,n);
  b.layer(top,blend(wave,0xf8f8f8,40),wave,203,212,.92f);
  if(night<.6f)for(int i=0;i<3;i++){
    float g=fmodf(time/17+i*.045f,1);
    gull(b,-30+300*g,72-22*g+i*13+4*sinf(time+i*2),.62f-.08f*i,time+i*.7f,1,1-night*1.6f);
  }
}
template<int N> void windowScene(Brush<N>& b,float time){
  // The glass is the plane's window. Day turns to gold and back in 44 seconds.
  const float warm=.5f-.5f*cosf(time*6.2832f/44);const int w=int(warm*256);
  const unsigned high=blend(0x1458b0,0x4c3888,w),low=blend(0xa8dcf8,0xf8a868,w);
  for(int y=b.y0;y<b.y1;y++)b.fill(y,blend(high,low,int(clamp((y-10)/165.f,0,1)*256)));
  const float sx=74,sy=70+46*warm;
  b.glow(sx,sy,66,66,0xf8f0c8,.7f);b.disc(sx,sy,14,0xf8f8e0);
  auto cloud=[&](float x,float y,float s,float a){
    const unsigned c=blend(0xf8f8f8,0xf8c8b8,w),d=blend(0xc0d8ec,0xc07898,w);
    b.ellipse(x,y+5*s,30*s,8*s,d,a);b.disc(x-13*s,y,10*s,c,a);b.disc(x+3*s,y-5*s,14*s,c,a);b.disc(x+17*s,y+1*s,9*s,c,a);b.ellipse(x,y+4*s,28*s,6*s,c,a);
  };
  for(int i=0;i<3;i++){float x=300-fmodf(time*(7+i*3)+i*130,380);cloud(x,54+i*27,.55f+.2f*i,.85f);}
  // A sea of clouds below, in three depths.
  float top[N];
  for(int x=0;x<N;x++)top[x]=164-9*puff(x+time*6,27,3);
  b.layer(top,blend(0xc8e4f4,0xe89890,w),blend(0xa0c8e4,0xa86890,w),154,190);
  for(int x=0;x<N;x++)top[x]=182-15*puff(x+time*13,44,17);
  b.layer(top,blend(0xe8f4f8,0xf8b8a0,w),blend(0xb4d4ec,0xb87098,w),166,214);
  // The wing, flexing a little, with a red winglet and a blinking light.
  const float f=1.6f*sinf(time*1.3f)+.8f*sinf(time*3.1f);
  const unsigned metal=blend(0xd8e0ec,0xe0b8b0,w),shade=blend(0x8898b4,0x885870,w);
  b.poly({V(245,142),V(245,184),V(104,151+f),V(110,145+f)},shade);
  b.poly({V(245,142),V(245,176),V(104,149+f),V(110,144.5f+f)},metal);
  b.line(240,168,128,149.5f+f,.7f,shade,.9f);b.line(196,155,190,164,.7f,shade,.9f);b.line(160,150+f*.5f,155,157+f*.5f,.7f,shade,.9f);
  b.poly({V(103,151+f),V(113,146+f),V(104,122+f),V(98,122+f)},0xe03838);
  b.disc(101,121+f,fmodf(time,1.4f)<.16f?3.4f:1.2f,0xf8f8f8);
  for(int x=0;x<N;x++)top[x]=214-19*puff(x+time*27,66,41);
  b.layer(top,blend(0xf8f8f8,0xf8d0b8,w),blend(0xd0e4f4,0xd890a0,w),194,238);
  // Window frame: cabin panel, rubber seal, a sheen on the pane.
  b.line(70,52,46,92,5,0xf8f8f8,.13f);b.line(84,50,52,104,2,0xf8f8f8,.13f);
  b.ring(119.5f,119.5f,103,2,0x384050,.9f);
  b.ring(119.5f,119.5f,113,9.5f,0xe4e0d8,1);b.ring(119.5f,119.5f,105.5f,1.6f,0xa8a49c,1);b.ring(119.5f,119.5f,112,1,0xf8f8f8,.8f);
}
}
}
