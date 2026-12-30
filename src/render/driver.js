import { MathUtils } from 'three';
import { batch, box, group, tube } from './trim.js';
import { driverBoot } from './driverBoot.js';
import { driverJacket } from './driverJacket.js';
import { denim, trouserLeg } from './driverLegs.js';

const { clamp, lerp, smoothstep }=MathUtils;
const floor=.47;
const gas={x:-.242,z:-.408,yaw:-.067,angle:.79,travel:.24};
const brake={x:-.40,z:-.393,yaw:.114,angle:.855,travel:.197};

function footwell(root,m) {
  const well=group(root);
  well.name='Driver footwell';
  // Moulded rubber winter mat with a raised lip and transverse heel pad.
  box(well,m.shadow,.625,.013,.891,-.453,.462,-.251,.006);
  for(let i=0;i<32;i++){
    const x=-.75+i*.0185;
    box(well,m.plastic,.005,.004,.841,x,.468,-.249,.0015);
  }
  for(const s of [-1,1]) box(well,m.plastic,.009,.011,.86,-.453+s*.302,.469,-.25,.003);
  box(well,m.shadow,.452,.006,.146,-.42,.467,-.356,.003);
  for(let i=0;i<11;i++)
    box(well,m.plastic,.444,.002,.006,-.42,.469,-.41+i*.011,.001);
  // Left footrest. The fixed shoe shares this inclined plane.
  const rest=group(well,-.553,floor,-.397,.727,.096);
  rest.rotation.order='YXZ';
  box(rest,m.black,.132,.032,.278,0,-.02,-.139,.011);
  for(let i=0;i<17;i++) box(rest,m.plastic,.123,.005,.008,0,-.0025,-.014-i*.015,.002);
  // Cushion, side bolsters and seat back.
  box(well,m.black,.448,.134,.502,-.385,.589,.123,.052,.072);
  box(well,m.black,.453,.745,.176,-.385,.941,.442,.066,.128);
  for(const s of [-1,1]){
    box(well,m.black,.087,.166,.49,-.385+s*.193,.635,.13,.042,.112);
    tube(well,m.hemp,[[-.385+s*.193,.74,-.06],[-.385+s*.193,.72,.14],[-.385+s*.193,.704,.252]],.0013);
  }
  batch(well);
  return rest;
}

// The tread surface is local Y=0. The sole and pad rotate about the
// same heel line during compression, so even the edge stays in contact.
function pedal(parent,m,spec) {
  const wide=spec===brake;
  const pivot=group(parent,spec.x,floor,spec.z,spec.angle);
  pivot.name=wide?'Brake pedal':'Accelerator';
  const w=wide ? .138 : .082, d=wide ? .099 : .214, z=-.201;
  box(pivot,m.shadow,w+.005,.019,d+.005,0,-.017,z,.009);
  box(pivot,m.alloy,w,.008,d,0,-.009,z,.004);
  const n=wide?5:12;
  for(let i=0;i<n;i++) for(const side of [-1,1]){
    const x=side*(w*.25-.002);
    box(pivot,m.plastic,w*.5-.011,.006,.009,x,-.003,z+(i-(n-1)/2)*.016,.002);
  }
  box(pivot,m.plastic,.025,.037,.20,0,-.038,-.131,.008);
  box(pivot,m.shadow,.042,.055,.08,0,-.033,-.049,.008);
  batch(pivot);
  return pivot;
}

export function driver(root,m) {
  const body=group(root);
  body.name='Driver';
  const rest=footwell(body,m);
  driverJacket(body,m);
  const left=driverBoot(body,m,-1),right=driverBoot(body,m,1);
  left.position.copy(rest.position);
  left.quaternion.copy(rest.quaternion);
  const jeans=denim();
  trouserLeg(body,jeans,-1)(left);
  const bend=trouserLeg(body,jeans,1);
  const accelerator=pedal(body,m,gas),stop=pedal(body,m,brake);

  // Signed travel. The middle interval is a free step between released
  // pedals. Beyond either endpoint, ankle flexion depresses just that pad.
  function pose(q) {
    accelerator.rotation.x=gas.angle-gas.travel*Math.max(0,q-1);
    stop.rotation.x=brake.angle-brake.travel*Math.max(0,-q-1);
    const t=smoothstep(q,-1,1);
    const arc=4*t*(1-t);
    // Turn the toe within the plane of the tread. The ball of the foot
    // stays centred even though the heel travels less than the toe.
    const yaw=lerp(brake.yaw,gas.yaw,t);
    right.position.set(lerp(brake.x,gas.x,t)+.195*Math.sin(yaw)+.009*arc,
      floor+.032*arc*(1-arc),lerp(brake.z,gas.z,t)+.064*arc);
    right.rotation.set(lerp(stop.rotation.x,accelerator.rotation.x,t)+.075*arc,yaw,0);
    bend(right);
  }

  let previous, time=0, q=0;
  pose(q);
  return (car,seconds)=>{
    const dt=seconds-time;
    const target=car.brake>.05 ? -1-car.brake : car.throttle>.05 ? 1+car.throttle : 0;
    let next=q;
    if(previous!==car || dt<0 || dt>.16) next=target;
    else if(dt>0) next+=clamp(target-q,-dt*15,dt*15);
    previous=car;
    time=seconds;
    if(next!==q){
      q=next;
      pose(q);
    }
  };
}
