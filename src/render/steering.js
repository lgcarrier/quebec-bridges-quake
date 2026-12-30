import * as THREE from 'three';
import { group, box, oval, mesh, tube, batch } from './trim.js';
import { driverHand, gloveMaterial, gripAngle, rimRadius } from './hands.js';
const pi=Math.PI;
const ring=(g,m,r,t,x,y,z,segments=48)=>mesh(g,m,new THREE.TorusGeometry(r,t,22,segments),x,y,z);

// The column shroud stays still. Its rear section drops underneath the
// instrument lens, and the two bosses pick up the stalks at their roots.
function shroud(column,m){
  const shell=group(column);
  box(shell,m.plastic,.129,.081,.222,0,-.063,-.201,.021,-.422);
  box(shell,m.plastic,.120,.091,.079,0,-.0105,-.0855,.019);
  for(const s of [-1,1]){
    // Match the downward bend of the stalk where it exits the housing.
    const socket=group(shell,s*.060,.017,-.093);
    socket.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),
      new THREE.Vector3(s,-.59,-.53).normalize());
    mesh(socket,m.plastic,new THREE.CylinderGeometry(.016,.022,.032,24));
    mesh(socket,m.plastic,new THREE.CylinderGeometry(.017,.017,.003,24),0,.012);
  }
  batch(shell);
}

// A trimmed rim, two rubberized wheel switches, and a recessed mountain emblem.
function rim(w,m){
  const r=rimRadius;
  // A short spindle bridges the running clearance behind the rotating hub.
  mesh(w,m.darkMetal,new THREE.CylinderGeometry(.026,.026,.030,32),0,0,-.05,pi/2);
  mesh(w,m.plastic,new THREE.CylinderGeometry(.048,.037,.035,48),0,0,-.0265,pi/2);
  ring(w,m.darkMetal,.038,.0013,0,0,-.041,48);
  ring(w,m.black,r,.0188,0,0,0,112);
  const polar=(a,r,z)=>[Math.cos(a)*r,Math.sin(a)*r,z];
  for(const sign of [-1,1]){
    const angle=sign===1 ? 0 : pi;
    const patch=mesh(w,m.grip,new THREE.TorusGeometry(r,.0194,20,52,1.4));
    patch.rotation.z=angle-.7;
    for(const end of [-.7,.7]){
      const a=end+angle;
      const join=ring(w,m.darkMetal,.0193,.00085,...polar(a,r,0),24);
      join.rotation.set(-pi/2,0,a,'ZYX');
    }
    // Low thumb rest above the switch cluster, clear of the finger pads
    // behind the rim as well as the palm rolling over its face.
    oval(w,m.grip,sign*.155,.019,0,.014,.022,.011,0,0,sign*-.35);
    // sculpted spokes with metal reveals
    box(w,m.alloy,.123,.059,.029,sign*.106,-.018,-.003,.013,0,0,sign*.19);
    box(w,m.plastic,.121,.056,.03,sign*.107,-.021,0,.011,0,0,sign*.19);
    // Keep all three keys on the exposed spoke, outside the horn pad.
    const buttons=group(w,sign*.1295,-.016,.023,0,0,sign*.19);
    box(buttons,m.lacquer,.060,.043,.013,0,0,-.009,.006);
    // Ribbed rocker with backlit cruise, lane and sound pictograms.
    for(const j of [-1,0,1]) {
      const xKey=j*.0175;
      box(buttons,m.black,.016,.036,.008,xKey,0,0,.002);
      const ink=(...points)=>tube(buttons,m.lettering,
        points.map(([x,y])=>[xKey+x*.001,y*.001,.00438]),.0005,9,5);
      if(j===0){
        box(buttons,m.darkMetal,.014,.007,.004,0,0,.005,.002);
        for(let k=-3;k<=3;k++)box(buttons,m.alloy,.0008,.005,.0009,k*.002,0,.007);
        ink([-4,10],[4,10]);ink([0,6],[0,14]);ink([-4,-10],[4,-10]);
      }else if(j===sign){
        ink([-4,7],[0,10],[4,7]);ink([-4,-7],[0,-10],[4,-7]);
      }else if(sign<0){
        ink([-5,6],[-4,10],[0,12],[4,10],[5,6]);ink([0,6],[3,11]);
        ink([-3,-4],[-5,-13]);ink([3,-4],[5,-13]);ink([-1,-7],[1,-7]);
      }else{
        ink([-5,7],[-5,10],[-1,13],[-1,4],[-5,7]);
        ink([2,12],[4,9],[2,6]);ink([-5,-8],[-1,-11],[4,-8]);
      }
    }
    box(w,m.alloy,.018,.11,.019,sign*.027,-.119,-.006,.006,0,0,-sign*.21);
    box(w,m.black,.02,.116,.021,sign*.031,-.119,-.002,.006,0,0,-sign*.21);
  }
  // French seam inside the rim, centre witness stripe, and padded airbag
  for(let i=0;i<210;i++){
    const a=2*pi*i/210;
    box(w,m.thread,.0037,.00082,.00092,...polar(a,.1658,.0141),0,0,0,a+pi/2);
  }
  const stripe=mesh(w,m.copper,new THREE.TorusGeometry(r,.0191,24,5,.047));
  stripe.rotation.z=pi/2-.0235;
  box(w,m.plastic,.197,.161,.053,0,-.013,.011,.026);
  box(w,m.darkMetal,.188,.157,.045,0,-.012,.021,.022);
  box(w,m.black,.182,.154,.047,0,-.011,.026,.023);
  ring(w,m.alloy,.028,.0021,0,0,.0505);
  mesh(w,m.lacquer,new THREE.CircleGeometry(.027,52),0,0,.051);
  for(const k of [-1,1]){
    const tri=new THREE.Shape();
    tri.moveTo(-.019*k,-.011); tri.lineTo(.0,.019); tri.lineTo(.0,.004); tri.lineTo(-.01*k,-.011);
    mesh(w,k>0?m.alloy:m.copper,new THREE.ShapeGeometry(tri),0,0,.052);
  }
  box(w,m.alloy,.014,.002,.001,0,-.01,.052);
  // Sew the horn pad along a continuous return around the shoulders.
  for (const sign of [-1,1]){
    for(let i=0;i<20;i++){
      const y=.036-i*.0048;
      box(w,m.hemp,.00069,.0028,.00063,sign*.067,y,.04965);
    }
    for(let i=0;i<4;i++){
      const a=(i+.5)*pi/8;
      box(w,m.hemp,.0029,.00068,.00063,sign*(.054+.013*Math.cos(a)),
        .038+.013*Math.sin(a),.04965,0,0,-sign*(pi/2-a));
    }
    for(let i=0;i<11;i++)
      box(w,m.hemp,.0029,.00069,.00063,sign*(.0024+.00492*i),.051,.04965);
  }
  ring(w,m.darkMetal,.031,.0008,0,0,.0498);
  batch(w);
  // Local occlusion follows the grip around the wheel. It falls off
  // sooner on the inside edge where only the thumb wraps the leather.
  const leather=w.children.find(part=>part.material===m.grip).geometry;
  const p=leather.attributes.position, color=new Uint8Array(3*p.count);
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)), y=p.getY(i);
    const along=(Math.atan2(y,x)-gripAngle)*r;
    const inside=1-THREE.MathUtils.smoothstep(Math.hypot(x,y),r-.024,r-.006);
    const d=Math.abs(along-.009*inside);
    const shade=1-.73*(1-THREE.MathUtils.smoothstep(d,.034-.019*inside,.054-.014*inside));
    color.fill(255*shade,3*i,3*i+3);
  }
  leather.setAttribute('color',new THREE.BufferAttribute(color,3,true));
  m.grip.vertexColors=true;
}

export function steering(root,m,geometry) {
  const column=group(root,-.38,1.121,-.354,-.32);
  shroud(column,m);
  const wheel=group(column);
  wheel.name='Steering wheel';
  rim(wheel,m);
  const glove=gloveMaterial();
  const left=driverHand(wheel,m,-1,geometry,glove),right=driverHand(wheel,m,1,geometry,glove);
  let previousTime=-1,previousSteer=0;
  return (steer,time)=>{
    // Progressive steering ratio keeps both grips planted even at parking lock.
    const target=-1.12*Math.tanh(steer*6.9);
    const dt=time-previousTime;
    // A key release can reverse the rack within a few physics ticks. Limit
    // arm speed and damp that impulse without varying with refresh rate.
    if(dt<0 || dt>.16 || (dt===0 && steer!==previousSteer)) wheel.rotation.z=target;
    else if(dt>0) {
      const response=1-Math.exp(-dt*24);
      wheel.rotation.z+=THREE.MathUtils.clamp((target-wheel.rotation.z)*response,-dt*5.9,dt*5.9);
    }
    previousTime=time; previousSteer=steer;
    left(wheel.rotation.z,root); right(wheel.rotation.z,root);
  };
}
