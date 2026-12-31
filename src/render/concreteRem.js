// The guideway is structurally independent of the game road. Stations are
// shared with the two bank continuations so both tracks meet at grade.
import * as T from 'three';
import { forms, metal, luminous } from './concreteForms.js';

const sides=[-1,1], rail=0xb7c2c9, dark=0x293239, zinc=0x889098, ice=0xdde7ef;
const track=-25.75, spacing=2.2;
const lime=0x9ac932, glass=0x163541;
const head=.25, contact=5.5;

function guideway(parent,{height}) {
  const body=forms();
  for(let s=-650;s<650;s+=10) {
    const strip=(x,dy,w,h,tone)=>{
      const cut=u=>{
        const y=height(u)+dy;
        return [[x-w/2,y-h/2,u],[x+w/2,y-h/2,u],[x+w/2,y+h/2,u],[x-w/2,y+h/2,u]];
      };
      body.loft(cut(s),cut(s+10),tone,false);
    };
    strip(track,-.31,10.5,.62,0xb9bbb9);
    strip(track,-1.8,7.74,2.45,0x737e85);
    strip(track,-2.92,8.28,.19,0x495869);
    for(const side of sides) {
      const x=track+side*spacing, edge=track+side*5.13;
      strip(x,.03,3.23,.06,0x535459);
      strip(edge,.28,.24,.58,zinc);
      strip(edge,.94,.088,.09,rail);
      strip(edge,.574,.31,.06,ice);
      for(let at=s;at<s+10;at+=2.5) body.beam(edge,height(at)+.73,at,.085,.47,.085,rail);
      for(const dir of sides) {
        strip(x+dir*.7175,head-.102,.128,.204,0x7e8183);
        strip(x+dir*.7175,head-.026,.15,.052,rail);
      }
      strip(x,contact,.034,.03,0x765345);
      strip(x,contact+.68,.035,.031,dark);
      if(s%20===0) body.beam(x,height(s)+contact+.34,s,.03,.68,.03,dark);
      if((s+650)%40===0) {
        const y=height(s);
        body.beam(edge,y+3.42,s,.21,6.96,.19,zinc);
        body.rod([edge,y+5,s],[x,y+6.36,s],.054,dark);
        body.beam((x+edge)/2,y+6.36,s,3.65,.119,.12,zinc);
        body.rod([edge,y+6.63,s],[x,y+6.36,s],.034,dark);
        body.beam(x,y+6.22,s,.112,.32,.115,dark);
      }
    }
  }
  body.finish(parent,'REM · rails et caténaires',metal());
}

function metroCar(terminal,rear=false) {
  const root=new T.Group(), car=forms(), windows=forms();
  root.name='REM · voiture';
  const flank=(s,w,top)=>{
    const a=w*.5;
    return [[-a+.21,.63,s],[a-.21,.63,s],[a,1.04,s],[a,top-.42,s],
      [a-.34,top,s],[-a+.34,top,s],[-a,top-.42,s],[-a,1.04,s]];
  };
  const start=terminal ? -8.25 : -9.56;
  car.loft(flank(start,2.92,3.76),flank(9.56,2.92,3.76),0xefefed);
  if(terminal) {
    const cap=flank(-10.06,2.62,3.68);
    for(const point of cap) point[2]+=(point[1]-.63)*.29;
    car.loft(cap,flank(start,2.92,3.76),lime);
    const pane=(x,y,w,h,tone,batch)=>{
      const p=(u,v)=>[u,v,-10.078+(v-.63)*.29];
      batch.face([p(x-w/2,y-h/2),p(x+w/2,y-h/2),p(x+w/2,y+h/2),p(x-w/2,y+h/2)],tone);
    };
    pane(0,2.53,2.39,1.72,glass,car);
    for (const dir of sides) {
      pane(dir*.93,1.49,.49,.16,rear?[5,.08,.03]:[9,8,6.4],windows);
      pane(dir*1.08,1.29,.19,.13,rear?[3,.04,.02]:[5.7,4.6,3.2],windows);
      car.beam(dir*1.46,1.54,-8.55,.054,1.34,.79,lime);
    }
    car.beam(0,.67,-9.99,1.97,.38,.34,dark);
    car.beam(0,.46,-10,2.52,.22,.3,0x687372);
  }
  const len=9.56-start, center=(9.56+start)/2;
  car.beam(0,.64,center,2.21,.58,len,dark);
  for(const dir of sides) {
    const x=dir*1.466;
    car.beam(x,2.39,center,.03,1.52,len-.02,glass);
    car.beam(x,1.11,center,.024,.21,len-.02,lime);
    car.beam(x,3.23,center,.024,.12,len-.02,lime);
    for(let bay=0;bay<3;bay++) {
      const s=center+(bay-1)*len/3;
      car.beam(x+dir*.028,2.06,s,.039,2.34,1.72,0xced4d5);
      car.beam(x+dir*.053,2.05,s,.02,2.31,.038,0x344043);
      for(const side of sides) {
        car.beam(x+dir*.055,2.4,s+side*.435,.032,1.23,.629,glass);
        const z=s+side*1.93;
        windows.beam(x+dir*.021,2.4,z,.018,1.06,1.847,[.56,.55,.34]);
        car.beam(x+dir*.036,2.43,z,.034,1.14,.056,dark);
        // Seated passengers silhouette against the warm interior strip.
        if ((bay+side)*dir!==2) {
          car.beam(x+dir*.04,2.02,z+.52,.037,.36,.37,0x242d35);
          car.beam(x+dir*.04,2.26,z+.52,.037,.2,.22,0x282e35);
        }
      }
    }
    const bogie=dir*6.18;
    car.beam(0,.42,bogie,2.18,.48,2.8,dark);
    for(const j of sides) car.rod([-1.1,.34,bogie+j*.96],[1.1,.34,bogie+j*.96],.34,dark,10);
    car.beam(0,3.83,dir*4.49,1.81,.25,3.8,zinc);
  }
  if(!terminal) {
    for(const side of sides) {
      car.rod([.37*side,3.76,-1],[.37*side,4.55,-2.48],.055,dark);
      car.rod([.37*side,4.55,-2.48],[.37*side,contact-head-.04,-1.15],.05,dark);
    }
    car.beam(0,contact-head-.04,-1.15,1.68,.079,.143,dark);
    car.beam(0,2.08,9.89,2.56,2.68,.72,0x3e464d);
    car.beam(0,2.08,-10.145,2.48,2.68,1.26,0x34383c);
    for(let i=-3;i<=3;i++) car.beam(0,2.08,-10.145+.16*i,2.57,2.76,.072,0x4e545b);
  }
  car.finish(root,'REM · caisse et châssis',metal());
  windows.finish(root,'REM · éclairage intérieur',luminous());
  return root;
}
export function buildRem(parent,spec) {
  guideway(parent,spec);
  const front=metroCar(true), wagon=metroCar(false);
  const cars=[front,wagon,wagon.clone(),metroCar(true,true)];
  parent.add(...cars);
  // Explicit pose from the game clock makes replays and pause deterministic.
  return (time,intensity=0)=>{
    for(let j=0;j<cars.length;j++) {
      const car=cars[j], s=718-23.75*time+20.29*j;
      car.visible=Math.abs(s)<1070;
      if(!car.visible) continue;
      const slope=Math.atan2(spec.height(s+6.18)-spec.height(s-6.18),12.36);
      car.position.set(track-spacing,spec.height(s)+head,-s);
      car.rotation.set(slope,j>=2 ? Math.PI:0,intensity*.011*Math.sin(time*4+j*.26));
    }
  };
}
