// Check the cabin and driver without a browser or a GPU.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { dashboardTrim } from '../src/render/dashboard.js';
import { centreConsole } from '../src/render/centreConsole.js';
import { doorTrim } from '../src/render/doorTrim.js';
import { finishes } from '../src/render/trim.js';
import { driver } from '../src/render/driver.js';

const m=finishes(), dash=new THREE.Group();
const lcd={panel:new THREE.MeshBasicMaterial(),nav:new THREE.MeshBasicMaterial()};
dashboardTrim(dash,m,lcd);
centreConsole(dash,m,lcd);

// Project the actual mesh bounds onto the lateral axis only where a part
// reaches the door. The hinge, cowl and windshield surround meet farther
// forward, out of the opening. This includes the vanes, brightwork and tabs.
function atDoor(root,side) {
  const edges=[];
  root.updateMatrixWorld();
  root.traverse(o=>{
    if(!o.isMesh) return;
    const {min,max}=new THREE.Box3().setFromObject(o,true);
    if(max.z<-.847 || min.z>-.46 || max.y<.73) return;
    edges.push(side<0 ? [-max.x,-min.x] : [min.x,max.x]);
  });
  assert.ok(edges.length);
  return edges;
}
for(const side of [-1,1]) {
  const door=new THREE.Group();
  doorTrim(door,m,side);
  const panel=Math.min(...atDoor(door,side).map(v=>v[0]));
  const end=Math.max(...atDoor(dash,side).map(v=>v[1]));
  const gap=(panel-end)*1000;
  console.log(side<0 ? 'Driver' : 'Passenger','dash to door',gap.toFixed(2),'mm');
  assert.ok(gap>=8 && gap<20,'Dashboard end must leave a narrow reveal inside the door');
}

// Look across the lower instruments and the upper navigation corners from
// the driver's eye. Hands and the steering wheel can legitimately pass here.
const ray=new THREE.Raycaster();
for(const [name,mat] of Object.entries(lcd)) {
  const screen=dash.getObjectByProperty('material',mat);
  const box=new THREE.Box3().setFromBufferAttribute(screen.geometry.attributes.position);
  let count=0;
  for(const dx of [-.03,0,.03]) for(const dz of [-.04,0,.04]) {
    const eye=new THREE.Vector3(-.38+dx,1.4,.15+dz);
    for(let i=-4;i<=4;i++) for(let j=-4;j<=4;j++) {
      const point=new THREE.Vector3(i*.23*box.max.x,j*.23*box.max.y,0);
      screen.localToWorld(point);
      ray.set(eye,point.sub(eye).normalize());
      const first=ray.intersectObject(dash)[0];
      assert.equal(first?.object===screen,true,`${name} obstructed at ${i},${j} from ${dx},${dz}`);
      count++;
    }
  }
  console.log(name,count,'unobstructed rays');
}

// Sweep actual boot and tread meshes. A ray from just inside the rubber
// pad must meet the underside of the sole within 1 mm of the surface.
const cabin=new THREE.Group(), move=driver(cabin,m);
const part=name=>cabin.getObjectByName(name);
const gas=part('Accelerator'), brake=part('Brake pedal');
const left=part('Left boot'), right=part('Right boot');
const car={throttle:0,brake:0};
move(car,0);
cabin.updateMatrixWorld();
const planted=left.matrixWorld.clone(), rest=right.position.clone();
const released=[gas.rotation.x,brake.rotation.x];
function contact(pedal){
  const out=new THREE.Vector3(0,1,0).applyQuaternion(pedal.quaternion);
  for(const x of [-.018,.018]){
    const p=pedal.localToWorld(new THREE.Vector3(x,-.004,pedal===brake?-.201:-.193));
    ray.set(p,out);
    const hit=ray.intersectObject(right)[0];
    assert(hit && Math.abs(hit.distance-.004)<.001,pedal.name+' detached from sole');
  }
}
function step(time){
  move(car,time);
  cabin.updateMatrixWorld();
  assert(left.matrixWorld.equals(planted),'left foot left the rest');
  const drive=gas.rotation.x<released[0], stop=brake.rotation.x<released[1];
  assert(!(drive && stop),'both pedals down');
  if(drive || stop) contact(drive?gas:brake);
}
car.throttle=1;
for(let i=1;i<=24;i++) step(i/120);
assert(gas.rotation.x<released[0]-.15);
function knee(){
  // The patella is the highest part of the seated leg. Ignore the fixed
  // hip and the swinging cuff when measuring lateral movement.
  const p=part('Right leg').geometry.attributes.position;
  const top=new THREE.Box3().setFromBufferAttribute(p).max.y;
  const cap=new THREE.Box3(), v=new THREE.Vector3();
  for(let i=0;i<p.count;i++) if(p.getY(i)>top-.025) cap.expandByPoint(v.fromBufferAttribute(p,i));
  return cap.getCenter(v).x;
}
const x=knee();
// The simulation briefly reports both inputs while pressure decays.
car.brake=1;
let air=false;
for(let i=25;i<=64;i++){
  const last=right.position.clone();
  step(i/120);
  assert(last.distanceTo(right.position)<.035,'discontinuous step');
  if(right.position.z>gas.position.z+.035){
    assert.deepEqual([gas.rotation.x,brake.rotation.x],released);
    air=true;
  }
}
assert(air && brake.rotation.x<released[1]-.15 && knee()<x-.035,'knee must follow the foot across to the brake');
const braked=right.matrix.clone();
car.brake=car.throttle=0;
step(64/120);
assert(right.matrix.equals(braked),'foot moved while paused');
move({...car},0);
assert(right.position.equals(rest),'stale foot pose after retry');
console.log('Planted left boot, right knee travel, pedal contact and release passed.');
