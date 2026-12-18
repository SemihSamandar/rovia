#pragma once
namespace city {
// Estimate turns from the footpath on either side of a graph node.
struct Maneuver { float distance; int side; };
inline Maneuver nextTurn(float s, int dir) {
  const Track& tr=walkTrack;
  for(int i=dir>0?1:tr.n-2;i>0&&i<tr.n-1;i+=dir){
    float d=tr.pts[i][2];
    if((d-s)*dir<=.6f)continue;
    V p=sample(d-dir*7),q=sample(d),r=sample(d+dir*7);
    float a=atan2f(r.x-q.x,r.y-q.y)-atan2f(q.x-p.x,q.y-p.y);
    a=atan2f(sinf(a),cosf(a));
    if(fabsf(a)>=.60f)return {(d-s)*dir,a>0?1:-1};
  }
  return {dir>0?length-s:s,0};
}
// Rovia's next manoeuvre (Guide message), when it has sent one: side -1/0/+1.
inline bool guideValid=false;
inline int guideSide=0;
inline float guideDistance=0;
inline void turnBadge(Raster<240>& r,float s,int dir){
  Maneuver m=(!pilot()&&guideValid)?Maneuver{guideDistance,guideSide}:nextTurn(s,dir);
  if(!m.side)return;
  const int n=int(m.distance+.5f);
  int digits=n>=1000?4:n>=100?3:n>=10?2:1;
  int half=15+4*digits;
  r.stroke({float(127-half),22},{float(113+half),22},9,rgb(0x0e324a));
  auto fg=rgb(0x8de2ff);
  float x=120-half+6.f;
  r.stroke({x,27},{x,21},1,fg);
  r.stroke({x,21},{x+m.side*4,21},1,fg);
  for(int j:{-1,1})r.stroke({x+m.side*4,21},{x+m.side,21+j*3.f},1,fg);
  printLabel(r,9,120+half-8,23,0xa0dcff);
  for(int v=n,i=0;i<digits;i++,v/=10)printLabel(r,10+v%10,120+half-17-8*i,22,0xffffff);
}
}
