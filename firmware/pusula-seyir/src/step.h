#pragma once
#include <stdint.h>
#include <math.h>

// Prototype detector. Input is the norm of acceleration in g. Require a
// downward threshold crossing, a subsequent rise and an inter-step lockout.
struct StepDetector {
  float base=1,filtered=0;
  bool armed=false;
  uint32_t last=0,trough=0;
  bool update(float g,float dt,uint32_t ms){
    if(!isfinite(g)||g<0.45f||g>2.1f||dt>0.2f){armed=false;filtered=0;return false;}
    base+=dt/(0.8f+dt)*(g-base);
    filtered+=dt/(0.045f+dt)*(g-base-filtered);
    if(filtered< -0.042f){armed=true;trough=ms;}
    if(ms-trough>550)armed=false;
    if(armed&&filtered>0.075f){
      armed=false;
      if(ms-last>=320){last=ms;return true;}
    }
    return false;
  }
};
