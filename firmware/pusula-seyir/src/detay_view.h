#pragma once
// Detailed map ("detay") view: plain light ground with flat building plots and
// the six stops as detailed models. The chase camera of the Seyir demo, the slow
// orbit around a stop's model while its story plays, and the stop pins.
namespace city {
inline float easeStep(float t){t=clamp(t,0,1);return t*t*(3-2*t);}
// show: 0 = chase camera .. 1 = orbiting stop `stop`; turn: seconds since arrival.
template<int N> void detayCamera(Raster<N>& r,float s,int dir,float roll,float pitch,float show,int stop,float turn){
  const float reach=30,aim=.64f;                    // 17.9 m up, 24.1 m behind the walker
  V loc=place(s);
  float a=heading(s,dir)+roll*.21f,angle=.36f+pitch*.14f;
  float alt=reach*sinf(aim),back=reach*cosf(aim);
  float x=loc.x-back*sinf(a),y=loc.y-back*cosf(a);
  if(show>0&&stop>=0&&stop<6){
    const float* fc=detayFocus[stop];
    float f=easeStep(show),base=atan2f(fc[0]-loc.x,fc[1]-loc.y),oa=base+turn*.085f+roll*.6f;
    float D=fc[3]*(1-.3f*pitch),ox=fc[0]-sinf(oa)*D,oy=fc[1]-cosf(oa)*D,oalt=fc[2]*.55f+D*.32f;
    float oang=atan2f(oalt-fc[2]*.62f,D)+.02f;
    float d=oa-a;d=atan2f(sinf(d),cosf(d));
    x+=(ox-x)*f;y+=(oy-y)*f;alt+=(oalt-alt)*f;a+=d*f;angle+=(oang-angle)*f;
  }
  r.cam.setupPose(x,y,alt,a,angle,2*atanf(120/146.f),330,N,loc);
  // Only the stops stand up on this map, so nothing needs lowering; the route is drawn wide.
  r.routeWidth=4.6f;r.routeBehind=40;r.lower=false;r.squash=1;r.detay=true;r.solidFrom=detayFirstLandmark;
}
// Numbered pins above the stops. state bit i: stop i visited; next: stop walked to.
template<int N> void detayPins(Raster<N>& r,unsigned visited,int next,int hidden,float time){
  const float k=N/240.f;
  const Camera& cam=r.cam;
  for(int i=0;i<6;i++){
    if(i==hidden)continue;
    const float* p=detayPin[i];
    V a=cam.project(p[0],p[1],0),b=cam.project(p[0],p[1],p[2]+sinf(time*3+i)*.8f);
    if(a.z<=0||b.z<=0||b.z<1/560.f)continue;
    float rad=clamp(cam.f*b.z*2.2f,4*k,13*k),x=b.x,y=b.y;
    if(x<-rad||x>N+rad||y<-3*rad||y>N+rad)continue;
    unsigned col=(visited>>i&1)?0x7ee081:i==next?0xff4f6d:0xffd23f,ink=0x091731;
    r.stroke(a,V(x,y+rad),.6f*k,rgb(ink));
    r.triangle(V(x-rad*.85f,y+rad*.4f),V(x+rad*.85f,y+rad*.4f),V(x,y+rad*1.9f),rgb(ink),true);
    r.circle(x,y,rad+1,rgb(ink));
    r.triangle(V(x-rad*.7f,y+rad*.4f),V(x+rad*.7f,y+rad*.4f),V(x,y+rad*1.6f),rgb(col),true);
    r.circle(x,y,rad,rgb(col));
    if(rad>=7*k){r.circle(x,y,rad*.66f,rgb(0xfaffff));printLabel(r,11+i,int(x),int(y),ink);}
    else r.circle(x,y,std::max(1.f,rad*.4f),rgb(0xfaffff));
  }
}
// While a story plays: stop number at the top, speaker with moving bars at the bottom.
template<int N> void detayStory(Raster<N>& r,int stop,float time){
  const float k=N/240.f;
  auto P=[&](float x,float y){return V(x*k,y*k);};
  Color ink=rgb(0x0d1b3a);
  r.stroke(P(100,28),P(140,28),15*k,ink);
  r.triangle(P(98,31),P(110,31),P(104,41),rgb(0xff4f6d),true);
  r.circle(104*k,26*k,7*k,rgb(0xff4f6d));r.circle(104*k,26*k,2.6f*k,rgb(0xfaffff));
  printLabel(r,11+stop,int(134*k),int(28*k),0xffffff);
  r.stroke(P(100,213),P(140,213),11*k,ink);
  for(int y=int(210*k);y<=int(216*k);y++)r.span(y,int(99*k),int(103*k),rgb(0xffffff));
  r.triangle(P(101,213),P(109,205.5f),P(109,220.5f),rgb(0xffffff),true);
  for(int i=0;i<4;i++){
    float h=2+5*fabsf(sinf(time*(5+i*1.7f)+i*1.3f));
    r.stroke(P(116+i*6,213-h),P(116+i*6,213+h),1.5f*k,rgb(i%2?0x62faff:0xffd23f));
  }
}
}
