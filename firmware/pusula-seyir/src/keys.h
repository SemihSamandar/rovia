#pragma once
#include <stdint.h>
// Release events are timestamped outside the render loop.
struct WalkButton {
  enum Action { none, pause, zoom, next, sensor };
  uint32_t firstUp=0;
  bool pending=false;
  Action release(uint32_t up,uint32_t duration){
    if(duration<35)return none;
    if(duration>=750){
      pending=false;return duration>=2100?sensor:next;
    }
    if(pending&&up-firstUp<=480){
      pending=false;
      return zoom;
    }
    bool expire=pending;
    firstUp=up; pending=true;
    return expire?pause:none;
  }
  Action poll(uint32_t now){
    if(pending&&now-firstUp>480){pending=false;return pause;}
    return none;
  }
};
