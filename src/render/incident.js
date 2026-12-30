import * as THREE from 'three';
import { DT } from '../sim/constants.js';
import { surfaceY } from '../sim/sim.js';
import { trainCues } from './train.js';

const center=new THREE.Vector3();
function ripple(frame,water,s,t,time) {
  frame.localToWorld(center.set(t,0,-s));
  water.uniforms.uRipple.value.set(center.x,center.z,time,1);
}

export function bridgeEvent(S,e,fx,frame,water) {
  if (e.type==='slab' || e.type==='lip') {
    const y=surfaceY(S,e.s,e.t);
    fx.sparkBurst(e.s,e.t,y+.16,25,8);
  } else if (e.type==='splash') {
    ripple(frame,water,e.s,e.t,e.time);
    fx.spray.hit(e);
  }
}

export function soundTrain(S,frame,water,audio,trainView,live) {
  for(const cue of trainCues) {
    if (S.time < cue.time || S.time >= cue.time+DT) continue;
    const d=trainView ? 12 : Math.hypot(S.car.s-cue.s,S.route==='qb'?18:184);
    const pan=trainView?-.1:S.route==='qb'?-.77:.79;
    if (cue.type==='splash') ripple(frame,water,cue.s,cue.t,S.time);
    if (!live) continue;
    if (cue.type==='steel') audio.snap(d,pan);
    if (cue.type==='horn') audio.railHorn(d,pan);
    if (cue.type==='splash') audio.splash(d,pan);
  }
}
