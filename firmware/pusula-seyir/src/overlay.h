#pragma once
namespace city {
template<int N> void printLabel(Raster<N>& r,int idx,int cx,int cy,unsigned color) {
  const Label &l=labels[idx];
  for(int i=0;i<l.h;i++)for(int j=0;j<l.w;j++){
    int x=j+cx-l.w/2,y=i+cy-l.h/2;
    if(x<0||x>=N||y<0||y>=N)continue;
    int a=l.mask[i*l.w+j];if(!a)continue;
    auto &dst=r.pixels[y*N+x];
#ifdef ARDUINO
    unsigned fg=rgb(color),bg=dst;
    dst=((((fg&0xf800)*a+(bg&0xf800)*(256-a))>>8)&0xf800) |
        ((((fg&2016)*a+(bg&2016)*(256-a))>>8)&2016) |
        (((fg&31)*a+(bg&31)*(256-a))>>8);
#else
    unsigned bg=dst;
    dst=((((color&0xff00ff)*a+(bg&0xff00ff)*(256-a))>>8)&0xff00ff) | ((((color&0xff00)*a+(bg&0xff00)*(256-a))>>8)&0xff00);
#endif
  }
}
template<int N> void annotate(Raster<N>& r,float s,int dir){
  const float k=N/240.f;int l=pilot()?zone(s):targetSite;
  auto &cam=r.cam;
  if(!pilot()){
    // Rovia route: a pin on the stop at the end of the route.
    V end=along(walkTrack,walkTrack.len);
    V p=cam.project(end.x,end.y,0),q=cam.project(end.x,end.y,cam.persp?9:0);
    if(!(cam.persp&&(p.z<0||q.z<0))&&hypotf(p.x/k-120,p.y/k-120)<114){
      if(!cam.persp)q={p.x,p.y-16*k,0};
      r.stroke(p,q,1.1f*k,rgb(0x7a1d12));
      r.circle(q.x,q.y,5.2f*k,rgb(0xffffff));
      r.circle(q.x,q.y,4*k,rgb(0xe5402e));
    }
  }
  if(l>=0){
  auto site=sites[l];
  V pt=cam.project(site[0],site[1],site[2]);
  // A tall landmark's top can leave the screen when the camera is close: pin
  // the label lower on the building instead (at y = 60), if its base is in view.
  if(pt.y<60*k&&!cam.persp){
    V base=cam.project(site[0],site[1],0);
    float h=(base.y-60*k)/(cam.c*cam.k);
    if(h>0)pt=cam.project(site[0],site[1],std::min(h,site[2]));
  }
  float x=pt.x/k,y=pt.y/k;
  float w=labels[l].w/(2*k)+6;
  float cy=clamp(y-23,44,190);
  float space=sqrtf(std::max(0.f,114*114-powf(fabsf(cy-120)+7,2)));
  float cx=clamp(x,120-space+w,120+space-w);
  if(!(cam.persp&&pt.z<0)&&y>=57&&hypotf(x-120,y-120)<112&&space>w&&hypotf(cx-x,cy-y)<45&&
    (fabsf(cx-cam.ax/k)>w+15||fabsf(cy-cam.ay/k)>24)){
    r.stroke({x*k,(y-2)*k},{cx*k,cy*k},.8f*k,rgb(0xa1511d));
    r.circle(x*k,(y-2)*k,2.2f*k,rgb(0xffffff));
    r.circle(x*k,(y-2)*k,1.5f*k,rgb(0xb65725));
    V a((cx-w+7)*k,cy*k),b((cx+w-7)*k,cy*k);
    r.stroke(a,b,8.3f*k,rgb(0xb98b67));r.stroke(a,b,7.6f*k,rgb(0xfffdf8));
    printLabel(r,l,int(cx*k),int(cy*k),0x813912);
  }
  }
  int val=ceilf(dir>0?length-s:s);
  int digits=val>=1000?4:val>=100?3:val>=10?2:1;
  float dx=labels[10].w/k+.7f;
  float half=(dx*digits+labels[9].w/k+20)*.5f;
  r.stroke({(120-half+6)*k,217*k},{(120+half-6)*k,217*k},9*k,rgb(0x102d42));
  float xx=(120+half-6-labels[9].w/(2*k))*k;
  printLabel(r,9,int(xx),int(218*k),0x96e1ff);
  xx-=labels[9].w*.5f+k*dx*.5f+2*k;
  for(int j=0;j<digits;j++){
    printLabel(r,10+val%10,int(xx-j*dx*k),int(217*k),0xffffff);val/=10;
  }
  float xx2=(120-half+2)*k;
  r.circle(xx2,214*k,1.38f*k,rgb(0x89e3fd));
  r.stroke({xx2,217*k},{xx2,219*k},1.48f*k,rgb(0x89e3fd));
  r.circle(xx2+4*k,216*k,1.38f*k,rgb(0xffffff));
  r.stroke({xx2+4*k,219*k},{xx2+4*k,221*k},1.46f*k,rgb(0xffffff));
}
}
