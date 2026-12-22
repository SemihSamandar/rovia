#pragma once
// The card's face while no phone is connected, and the greeting when one
// connects. No map is drawn behind the face, so the card also idles cheaply.
//   face(r, time, greet)  whole screen: two eyes that blink and look around,
//                         three waiting dots. greet 0..1 plays the greeting:
//                         the eyes smile, a ring spreads, a tick appears.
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
template<int N> void face(Raster<N>& r,float time,float greet){
  using namespace idle;
  const float k=N/240.f;
  for(int y=0;y<N;y++)r.span(y,0,N-1,rgb(back(y,N)));
  const Color eye=rgb(0x8fe9ff),glow=rgb(0x1d4f7a);
  // Greeting: a ring spreads from the face (first 0.6 of the greeting).
  if(greet>0){
    float g=clamp(greet/.6f,0,1);
    ring(r,120*k,112*k,(34+84*ease(g))*k,(1-g)*3.2f*k,rgb(0x41c8ff));
    if(g>.25f)ring(r,120*k,112*k,(34+84*ease(g-.25f))*k,(1.25f-g)*2*k,rgb(0x2a78b8));
  }
  // Blink: every 3.7 s, and a double blink every third time. Look: a slow glance left and right.
  float cyc=fmodf(time,3.7f),open=1;
  auto lid=[&](float at){float d=fabsf(cyc-at)/.09f;if(d<1)open=std::min(open,d*d);};
  lid(3.4f);
  if(int(time/3.7f)%3==2)lid(3.1f);
  float look=sinf(time*.45f)*sinf(time*.17f+1)*9,bob=sinf(time*1.3f)*1.6f;
  float smile=ease(greet/.3f),close=greet>.82f?ease((greet-.82f)/.18f):0;
  if(smile>0){look*=1-smile;open=1;}
  for(int side=-1;side<=1;side+=2){
    float x=(120+side*31+look)*k,y=(110+bob)*k;
    if(smile<.5f){
      // Open eye: an upright rounded bar, squeezed flat while blinking.
      float h=(15*open+1)*(1-smile*2)+1;
      r.stroke({x,y-h*k},{x,y+h*k},15*k,glow);
      r.stroke({x,y-h*k},{x,y+h*k},12.5f*k,eye);
    }else{
      // Smiling eye: an arch, from a disc with its lower part cut away.
      float s=(smile-.5f)*2*(1-close),rad=15*k*s;
      if(rad>1){
        r.circle(x,y+3*k,rad+2.5f*k,glow);
        r.circle(x,y+3*k,rad,eye);
        Color b=rgb(back(int(y/k+8)*N/240,N));
        r.circle(x,y+11*k,rad*1.02f,b);
        for(int j=int(y+3*k+rad*.45f);j<=int(y+3*k+rad+3*k);j++)r.span(j,int(x-rad-3*k),int(x+rad+3*k),b);
      }
    }
  }
  if(greet<=0){
    // Waiting for the phone: three dots, lit one after the other.
    for(int i=0;i<3;i++){
      float p=fmodf(time*1.15f-i*.22f,1.6f),a=p<.5f?sinf(p*6.2832f):0;
      r.circle((108+i*12)*k,178*k,(2.2f+1.3f*std::max(0.f,a))*k,a>.2f?rgb(0x8fe9ff):rgb(0x3b6f9c));
    }
  }else if(greet>.3f){
    // Connected: a green badge with a tick pops in below the eyes.
    float s=ease((greet-.3f)/.25f)*(1-close);
    if(s>.05f){
      float x=120*k,y=176*k,q=k*s;
      r.circle(x,y,15*q,rgb(0x0d2233));
      r.circle(x,y,13*q,rgb(0x2fd27a));
      r.stroke({x-6*q,y+.5f*q},{x-1.5f*q,y+5*q},1.9f*q,rgb(0xffffff));
      r.stroke({x-1.5f*q,y+5*q},{x+6.5f*q,y-4.5f*q},1.9f*q,rgb(0xffffff));
    }
  }
}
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
