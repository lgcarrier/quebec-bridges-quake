// Geometry checks run before shaders, in metres, with +Z toward the rear.
import assert from 'node:assert/strict';
import { Group, Matrix4, MeshBasicMaterial, Ray, Vector3 } from 'three';
import { CAR, TYPES } from '../src/sim/sim.js';
import { coachwork, runningGear, trafficModel } from '../src/render/coachwork.js';
import { VehicleSet } from '../src/render/vehicles.js';
import { TIRE, TAIL, HEAD, AMBER } from '../src/render/vehicleParts.js';

const fleet=new VehicleSet(new Group(),Object.fromEntries(Object.keys(TYPES).map(k=>[k,1])),new MeshBasicMaterial());
const wheelbase=CAR.a+CAR.b;
const lock=Math.atan2(wheelbase*Math.tan(.58),wheelbase-CAR.halfTrack*Math.tan(.58));

// Every boundary edge of the transparent passenger-car glass must sit on
// a solid trim or body vertex. Heavy vehicles have inset, overlapping seals.
function checkSeams(label,solid,glass) {
  const key=(p,i)=>[p.getX(i),p.getY(i),p.getZ(i)].join('/');
  const frame=new Set(), border=new Map();
  for (let i=0;i<solid.attributes.position.count;i++) frame.add(key(solid.attributes.position,i));
  const index=glass.index.array;
  for (let i=0;i<index.length;i+=3) for(let j=0;j<3;j++) {
    const a=index[i+j], b=index[i+(j+1)%3], pair=Math.min(a,b)+'/'+Math.max(a,b);
    if (border.has(pair)) border.delete(pair);
    else border.set(pair,[a,b]);
  }
  assert.ok(border.size>0,label+' missing pane perimeter');
  for (const i of new Set([...border.values()].flat()))
    assert.ok(frame.has(key(glass.attributes.position,i)),label+' unseated glass edge at '+i);
}

// Probe the swept tire crown against the triangles of the fixed body.
// The hub and half-shafts are inside the tire, below the ray origins.
function checkArch(label,solid,gear,side,z,hero) {
  const {position:p,aAxle:pivot}=solid.attributes;
  const ix=solid.index.array, {radius:r,track,stroke}=gear;
  const x=track*side, triangles=[];
  for(let i=0;i<ix.length;i+=3) {
    const a=ix[i], b=ix[i+1], c=ix[i+2];
    if (pivot.getW(a) || Math.min(p.getY(a),p.getY(b),p.getY(c))>2*r+stroke+.005 ||
        Math.min(p.getZ(a),p.getZ(b),p.getZ(c))>z+r+.08 || Math.max(p.getZ(a),p.getZ(b),p.getZ(c))<z-r-.08 ||
        Math.max(p.getX(a)*side,p.getX(b)*side,p.getX(c)*side)<track-.37) continue;
    triangles.push([a,b,c].map(j=>new Vector3().fromBufferAttribute(p,j)));
  }
  const ray=new Ray(),hit=new Vector3();
  for(const turn of hero&&z<0 ? [-lock,-.4,0,.4,lock] : [0]) {
    const s=Math.sin(turn),c=Math.cos(turn);
    for(const across of [-.19,0,.19]) for(let j=-6;j<=6;j++) {
      const a=j*Math.PI/12, u=across*r;
      ray.direction.set(-s*Math.sin(a),Math.cos(a),c*Math.sin(a));
      ray.origin.set(x+c*u,r+stroke,z+s*u).addScaledVector(ray.direction,.16);
      for (const tri of triangles) {
        if (!ray.intersectTriangle(...tri,false,hit)) continue;
        const distance=ray.origin.distanceTo(hit)+.16;
        assert.ok(distance>=r-.0001,label+' tire through body at '+hit.toArray());
      }
    }
  }
}

function checkModel(label,lod,solid,glass,gear,hero=false) {
  for(const mesh of [solid,glass].filter(Boolean)) {
    for(const attr of Object.values(mesh.attributes)) if(!attr.isInstancedBufferAttribute)
      assert.ok(attr.array.every(Number.isFinite),label+' non-finite attribute');
    assert.ok(mesh.index.array.every(i=>i<mesh.attributes.position.count),label+' invalid index');
  }
  const {position:p,aAxle:a,aMat:m}=solid.attributes;
  for (const mat of [TIRE,HEAD,TAIL,AMBER]) assert.ok(m.array.includes(mat),label+' missing material '+mat);
  solid.computeBoundingBox();
  assert.ok(Math.abs(solid.boundingBox.min.y)<.0001,label+' not resting on deck');
  if(!lod && gear.radius<.5) checkSeams(label,solid,glass);
  for (const z of gear.axles) for(const side of [-1,1]) {
    let touches=false;
    for(let i=0;i<p.count;i++){
      if(m.getX(i)!==TIRE || p.getY(i)>.0001 || Math.abs(p.getZ(i)-z)>.001 ||
          Math.abs(p.getX(i)-gear.track*side)>.2) continue;
      if(lod<2){
        assert.ok(Math.abs(a.getZ(i)-z)<.001 && Math.abs(a.getX(i)-gear.track*side)<.001,label+' wheel pivot');
        assert.equal(a.getW(i),z===gear.axles[0]?1:2,label+' axle index');
      }
      touches=true;
    }
    assert.ok(touches,label+' missing tire on deck at '+z);
    if(lod<2) checkArch(label,solid,gear,side,z,hero);
  }
}

const hero=coachwork('suv',0,true);
checkModel('Boréal',0,hero.solid,hero.glazing,runningGear('suv',true),true);
let count=1;
for(const [model,levels] of Object.entries(fleet.types)) {
  const type=['sport','alpine'].includes(model)?'suv':model==='wagon'?'sedan':model;
  const id=[1,2,3].find(i=>trafficModel(type,i)===model);
  assert.ok(id,model+' never selected');
  for(const [lod,{body,glass,gear}] of levels.entries()) {
    checkModel(model+' LOD '+lod,lod,body.geometry,glass?.geometry,gear);
    count++;
    // Hard braking and lane change on a level deck. The shadow stays level
    // while the suspension counteracts the deflection of the body.
    fleet.begin(0,0,null,'qb');
    fleet.push(type,0,48,-[12,45,135][lod],.4,-.024,.028,0x804435,[1,1,1,0],id);
    fleet.end();
    assert.equal(body.count,1,model+' wrong LOD');
    if (glass) assert.deepEqual(glass.instanceMatrix.array,body.instanceMatrix.array);
    if(lod===2) continue;
    const mat=new Matrix4(),contact=new Matrix4();
    body.getMatrixAt(0,mat);
    fleet.contact.getMatrixAt(0,contact);
    const {aRide}=body.geometry.attributes, {aTires}=fleet.contact.geometry.attributes;
    assert.ok(Math.abs(aTires.getZ(0)-gear.track)<.001);
    for(const z of gear.axles) for(const x of [-gear.track,gear.track]){
      const travel=z*aRide.getX(0)+x*aRide.getY(0);
      assert.ok(Math.abs(travel)<=gear.stroke+.00001);
      assert.ok(Math.abs(new Vector3(x,travel,z).applyMatrix4(mat).y-48)<.001,model+' wheel lift');
      assert.ok(Math.abs(new Vector3(x,0,z).applyMatrix4(contact).y-48.027)<.001,model+' tilted shadow');
    }
  }
}
console.log('Checked '+count+' exterior meshes, wheel clearance, glazing and contact under braking.');
