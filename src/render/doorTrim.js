import * as THREE from 'three';
import { box, group, mesh, roundedPath } from './trim.js';

// Long axis of the cup is local X, positive local Z faces the occupant.
// Make an open bezel so the black backplate really sits behind the latch.
function pull(g,m,s) {
  const recess = group(g,s*.790,.960,-.319,0,-s*Math.PI/2);
  recess.name = 'Door release';
  const rim = roundedPath(new THREE.Shape(),.238,.089,.021);
  rim.holes.push(roundedPath(new THREE.Path(),.225,.076,.016));
  mesh(recess,m.plastic,new THREE.ExtrudeGeometry(rim,{
    depth:.014, bevelThickness:.0016, bevelSize:.0016, bevelSegments:2, curveSegments:5,
  }));
  mesh(recess,m.shadow,new THREE.ExtrudeGeometry(roundedPath(new THREE.Shape(),.232,.082,.019),{
    depth:.005, bevelEnabled:false, curveSegments:5,
  }),0,0,-.001);
  box(recess,m.lacquer,.036,.057,.035,-s*.089,.004,.019,.008);
  box(recess,m.darkMetal,.028,.046,.009,-s*.089,.004,.034,.004);

  // A single satin casting leaves the hinge and turns back towards the cup
  // at the free end. The finger clearance changes along the length.
  const lever = new THREE.CylinderGeometry(1,1,1,20,36);
  const p = lever.attributes.position, ease = THREE.MathUtils.smoothstep;
  const soft = a => Math.sign(a)*Math.sqrt(Math.abs(a));
  for (let i=0;i<p.count;i++) {
    // Concentrate rings at the tip so the rounded end keeps its silhouette.
    const t = 1-(.5-p.getY(i))**1.5;
    const cap = Math.max(0,(t-.938)/.062);
    const r = Math.sqrt(1-.993*cap*cap);
    const arch = .023+.026*ease(t,0,.27)-.009*ease(t,.64,1);
    const rise = .011-.009*t+.003*Math.sin(Math.PI*t);
    p.setXYZ(i,s*(-.093+.188*t),rise-s*.012*r*soft(p.getX(i)),arch+.009*r*soft(p.getZ(i)));
  }
  lever.computeVertexNormals();
  mesh(recess,m.alloy,lever);
}

// The driver's elbow sweeps across the rear of the armrest in a tight turn.
// Keep its mounting edge fixed and narrow the ledge behind the switches.
const inset = z => .635*THREE.MathUtils.smoothstep(z,-.112,.248);
function armrest(g,m,s) {
  function pad(w,h,d,x,y,z,r) {
    if (s>0) return box(g,m.black,w,h,d,x,y,z,r);
    // Three rings round each end. Keep intermediate stations on the long
    // faces so the bevel starts behind the controls and never lifts them.
    const geo = new THREE.BoxGeometry(7,7,32,7,7,32);
    const {position,normal} = geo.attributes;
    const size = new THREE.Vector3(w-2*r,h-2*r,(d-2*r)/26);
    const q = new THREE.Vector3(), n = new THREE.Vector3();
    const limit = new THREE.Vector3(.5,.5,13), low = limit.clone().negate();
    for (let i=0;i<position.count;i++) {
      n.fromBufferAttribute(position,i);
      q.copy(n).clamp(low,limit);
      n.sub(q).normalize();
      q.multiply(size).addScaledVector(n,r);
      const station = z+q.z, k = inset(station);
      const derivative = (inset(station+.0005)-inset(station-.0005))*1000;
      const offset = x-q.x-.794;
      q.x += offset*k;
      n.x /= 1-k;
      n.z -= n.x*offset*derivative;
      n.normalize();
      position.setXYZ(i,q.x,q.y,q.z);
      normal.setXYZ(i,n.x,n.y,n.z);
    }
    return mesh(g,m.black,geo,-x,y,z);
  }
  pad(.109,.108,.761,.7435,.791,-.0285,.030);
  pad(.121,.051,.735,.7365,.8415,-.0225,.016);
  pad(.108,.031,.451,.739,.870,.1095,.015);
  for (let i=0;i<84;i++) {
    const z = -.35+i*.008;
    const x = t => s*THREE.MathUtils.lerp(.6759,.794,s<0 ? inset(t) : 0);
    const angle = Math.atan((x(z+.0024)-x(z-.0024))/.0048);
    box(g,m.hemp,.0008,.001,.0048,x(z),.845,z,0,0,angle);
  }
}

function controls(g,m,s) {
  // Both ends of the switch surround sit on the same support. The passenger
  // gets one window switch, the driver gets four and the child lock.
  const driver = s < 0;
  const seat = group(g,s*.735,.867,-.256);
  seat.name = 'Window controls';
  const w = driver ? .098 : .062, d = driver ? .208 : .106;
  box(seat,m.darkMetal,w,.008,d,0,.003,0,.004);
  box(seat,m.lacquer,w-.006,.006,d-.006,0,.006,0,.003);
  for (const x of driver ? [-.021,.021] : [0]) {
    for (const z of driver ? [-.023,.050] : [0]) {
      box(seat,m.shadow,.039,.004,.062,x,.009,z,.002);
      const key = group(seat,x,.014,z,.115);
      box(key,m.black,.034,.015,.053,0,0,0,.005);
      // The lip and etched window symbol share the rocker pivot.
      box(key,m.alloy,.031,.003,.006,0,.008,-.018,.001);
      for (const sign of [-1,1]) {
        box(key,m.lettering,.001,.00036,.007,sign*.005,.00756,.005);
        box(key,m.lettering,.011,.00036,.001,0,.00756,.005+sign*.004);
      }
    }
  }
  if (driver) {
    box(seat,m.black,.062,.011,.025,0,.012,-.077,.004);
    box(seat,m.glow,.012,.0008,.002,0,.0176,-.077);
  }
}

export function doorTrim(g,m,s) {
  const door = group(g);
  door.name = s<0 ? 'Driver door' : 'Passenger door';
  // Interior carrier starts at |X|=.790. Only the armrest and latch step
  // past the veneer, both aft of the dashboard's side return.
  box(door,m.black,.156,.683,1.826,s*.868,.788,-.041,.018);
  // Support the rear-facing mirror stalk below its lower inside corner.
  box(door,m.black,.064,.057,.252,s*.899,1.151,-.794,.018);
  box(door,m.hide,.116,.042,1.640,s*.831,1.134,-.027,.006);

  // A single backing supports the narrow strips and the stitched vertical
  // return. All dimensions below are measured from the visible inner face.
  const strip = (material,x,y,h,depth,r) =>
    box(door,material,depth,h,1.574,s*(x+depth/2),y,-.017,r);
  strip(m.shadow,.777,1.068,.095,.018,.002);
  strip(m.black,.773,1.097,.032,.013,.003);
  strip(m.glow,.772,1.078,.0018,.007,.0006);
  strip(m.alloy,.7715,1.072,.007,.011,.002);
  strip(m.wood,.773,1.048,.040,.010,.002);
  strip(m.copper,.7715,1.025,.004,.011,.0015);

  // Each stitch crosses the surface by less than half a millimetre.
  box(door,m.black,.002,.0008,1.432,s*.798,1.1551,-.004);
  for (let i=0;i<179;i++) {
    const z = -.716+i*.008;
    box(door,m.thread,.001,.0008,.0048,s*.791,1.1551,z);
    box(door,m.thread,.0008,.001,.0048,s*.7729,1.096,z);
  }

  pull(door,m,s);
  armrest(door,m,s);
  controls(door,m,s);
}
