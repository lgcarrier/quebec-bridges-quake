// All positions are bridge local. Stay above water, cut from the tipping
// bonnet to an exterior shot before the camera crosses a floor member.
import * as T from 'three';
import { REGIONS } from '../sim/regions.js';
const pos=new T.Vector3(), aim=new T.Vector3();
function point(camera, frame, lens) {
  camera.position.copy(frame.localToWorld(pos));
  camera.lookAt(frame.localToWorld(aim));
  camera.fov=lens;
  camera.updateProjectionMatrix();
}
export function fallCamera(camera, S, frame) {
  const c=S.car, age=S.time-c.fall.time;
  const y=Math.max(c.fall.floor,c.y);
  const spec=REGIONS[S.route];
  if(spec) {
    // Look along the open bay first. Move past the outer truss only
    // after the SUV has cleared the stringers and lower chord.
    const drop=spec.height(c.s)-y;
    const clear=T.MathUtils.smoothstep(drop,6,15);
    const swing=clear*T.MathUtils.smoothstep(age,.85,2.15);
    pos.set(T.MathUtils.lerp(6.9,c.t+15,swing),
      Math.max(c.fall.floor+3.5,y-10+13*swing),-c.s-11+swing*5);
    aim.set(c.t,y+.7,-c.s);
    return point(camera,frame,49);
  }
  // Keep the lens inside the deep truss while looking up through the
  // opening. Arc west as the vehicle clears the steelwork. The low sun is
  // behind the camera, with the second bridge on the horizon.
  const progress=T.MathUtils.smoothstep(age,.9,2.42);
  const under=S.route==='qb' ? -2.6 : -8.7;
  const startX=Math.max(under,c.t-10);
  const outward=S.route==='qb' && Math.abs(c.s)>137 ? .2*progress : progress;
  const eyeY=Math.max(c.fall.floor+5,y-7+progress*12);
  pos.set(startX+(c.t-17-startX)*outward,eyeY,-c.s-8+progress*2);
  aim.set(c.t, y+.7, -c.s);
  point(camera,frame,49);
}

export function trainCamera(camera, time, frame) {
  const cut = T.MathUtils.smoothstep(time,35,40);
  const z = Math.min(40,(time-36)*13 + 40);
  if(time<34.95) {
    // On approach fly beside the locomotive and expose the two-way road.
    pos.set(-45,62,z+34);
    aim.set(-6,50,z);
    point(camera,frame,48);
  } else if(time<36.48) {
    pos.set(-2.2,51.3,z+23);
    aim.set(-7.6,50.7,z+3);
    point(camera,frame,41);
  } else if(time<40.2) {
    const a = Math.min(3.21,Math.max(0,time-36));
    pos.set(-54-9*cut,52-35*cut,92+9*cut);
    aim.set(-11-7*cut, 50-4.52*a*a,40+11*a);
    point(camera,frame,42);
  } else {
    const pull=T.MathUtils.smoothstep(time,40.2,51);
    pos.set(-81-60*pull,14+37*pull,89-78*pull);
    aim.set(-10,24,29-38*pull);
    point(camera,frame,44);
  }
}
export function rearCamera(camera, S, frame) {
  const c=S.car;
  pos.set(c.t,c.y+3.6,-c.s-7);
  aim.set(c.t,c.y-1.5,-c.s+14);
  point(camera,frame,60);
}

// A look across the river follows the actual vehicles on the adjacent
// bridge, even if the driver has stopped on this one.
export function trackedCar(other) {
  return other.ai.find(a=>a.fall?.gap>=0 && other.time-a.fall.time<3.65);
}

export function adjacentCamera(camera, other, frame) {
  const subject=trackedCar(other);
  if(subject){
    const age=other.time-subject.fall.time, y=Math.max(2,subject.fall.y);
    const t=subject.t, z=-subject.s;
    if(age<.94) {
      // From above, look directly down the broken lane past the rear axle.
      pos.set(t+(t>5?-5:5),y+8,z+subject.dir*9);
    } else {
      const k=T.MathUtils.smoothstep(age,1.08,2.13);
      pos.set(t-10-10*k,Math.max(5,y-7+13*k),z-7);
    }
    aim.set(t,y+.53,z);
    point(camera,frame,46);
    return;
  }
  const side=other.route==='qb'?-1:1;
  const s=other.car.s;
  const active=other.gaps.find(g=>g.warn>=0 && g.s1>s-8 && g.s0<s+156);
  const target=active ? active.s0+6 : s+34;
  pos.set(side*58,84,-target+71);
  aim.set(0,42,-target);
  point(camera,frame,45);
}
