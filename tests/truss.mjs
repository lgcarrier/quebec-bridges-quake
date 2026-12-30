// node tests/truss.mjs — inspect the actual boxes, including inclined braces.
import assert from 'node:assert/strict';
import { Box3, Matrix4, Raycaster, Texture, Vector3 } from 'three';
import { OBB } from 'three/addons/math/OBB.js';
import { buildQB, QB } from '../src/render/qb.js';
import { QB_ROAD } from '../src/sim/constants.js';
import { cascade } from '../src/sim/collapse.js';
import { quebecGaps } from '../src/sim/quebec.js';

// The signs only need a drawing surface when rasterizing their lettering.
const context = new Proxy({}, {get: () => () => {}});
globalThis.document = {createElement: () => ({getContext: () => context})};
const placeholder = new Texture();
const bridge = buildQB(new Proxy({}, {get: () => placeholder}));
delete globalThis.document;
const mesh = name => bridge.getObjectByName('QB ' + name);
const floor = mesh('road floor'), joint = mesh('rail release');
const point = (x,y,s) => new Vector3(x,y,-s);
const box = (x,r,y,h,s,t) => new Box3(point(x,y,t), point(r,h,s));
const clear = {
  train: box(-9.5,-5.7,47.68,53.5,-556,556),
  walkway: box(10.95,12.26,48.09,50.3,-556,554),
  derailment: box(-12.47,-3.05,5,47.65,-81.24,32.49),
};
const cuts = quebecGaps().map(({s0,s1,t0,t1}) => ({
  s0,s1, volume:box(t0+QB_ROAD.offset+.14,Math.min(10.73,t1+QB_ROAD.offset-.14),12.55,47.61,s0,s1)
}));
const parts = [], m = new Matrix4(), unit = box(-.5,.5,-.5,.5,-.5,.5);
const wave = cascade('qb');
for(const batch of [mesh('steel'),floor,mesh('fittings'),joint]) {
  assert(batch.count > 0 && batch.count <= batch.instanceMatrix.count);
  for(let i=0;i<batch.count;i++) {
    batch.getMatrixAt(i,m);
    const id = batch.name + ' ' + i;
    assert(m.elements.every(Number.isFinite) && m.determinant()>0,id);
    const obb = new OBB().fromBox3(unit).applyMatrix4(m);
    // Only the eight transverse girders in the animated rail lot are
    // structural interfaces. Rails and sleepers leave with the same bay.
    if(batch===joint && obb.halfSize.x<4) continue;
    const bounds=unit.clone().applyMatrix4(m).expandByScalar(.0001);
    parts.push({id,obb,batch,bounds});
    if(batch===floor) for(const end of [wave.start,wave.end])
      assert(bounds.min.z>=-end-.001 || bounds.max.z<=-end+.001,id+' spans the rear wave limit');
    for(const [key,volume] of Object.entries(clear)) {
      if(key==='derailment' && batch===joint) continue;
      assert(!obb.intersectsBox3(volume),id+' obstructs '+key);
    }
    for(const {s0,s1,volume} of cuts) {
      const s = -obb.center.z;
      // Same release margin as floorCut in the two deck shaders.
      if(batch===floor && s>s0-4.6 && s<s1+4.6) continue;
      assert(!obb.intersectsBox3(volume),id+' obstructs opening at '+s0);
    }
  }
}
assert.equal(parts.filter(p=>p.batch===joint).length,8);

// Sweep along the bridge and join touching members. Checking connectivity
// catches entire unsupported assemblies, not just a detached bolt.
function root(p) {
  if(p.parent) p.parent=root(p.parent);
  return p.parent || p;
}
parts.sort((a,b)=>a.bounds.min.z-b.bounds.min.z);
for(let i=0;i<parts.length;i++) {
  const a=parts[i];
  for(let j=i+1;j<parts.length && parts[j].bounds.min.z<=a.bounds.max.z;j++) {
    const b=parts[j];
    if(!a.bounds.intersectsBox(b.bounds) || !a.obb.intersectsOBB(b.obb,1e-6)) continue;
    const u=root(a),v=root(b);
    if(u!==v) v.parent=u;
  }
}
for(const p of parts) assert(root(p)===root(parts[0]),p.id+' is detached');

for(const sign of [-1,1]) for(const side of [-1,1]) {
  for(const [s,x,y] of [[QB.cant,14.45,12.5],[QB.anch,13.4,43.05]]) {
    const top=point(side*x,y,sign*s);
    const ray=new Raycaster(top.clone().setY(60),new Vector3(0,-1,0));
    assert(ray.intersectObject(mesh('granite'))[0].point.distanceTo(top)<.001);
    assert(parts.some(p=>p.obb.containsPoint(top)),'Missing bearing at '+s);
  }
}
for(const [batch,pt] of [[floor,point(1.05,47.55,8)],[mesh('steel'),point(11.87,47.74,8)]])
  assert(parts.some(p=>p.batch===batch && p.obb.containsPoint(pt)),'Unsupported deck');

const start=joint.instanceMatrix.array.slice();
for(const t of [36,39,44]) bridge.userData.update(t,1);
assert(joint.instanceMatrix.array.every(Number.isFinite));
assert.notDeepEqual(joint.instanceMatrix.array,start);
bridge.userData.update(88,1);
assert(!joint.visible);
bridge.userData.update(0,0);
assert(joint.visible);
assert.deepEqual(joint.instanceMatrix.array,start);
console.log('Québec truss OK, %d connected members, %d openings, train rewind OK',parts.length,cuts.length);
