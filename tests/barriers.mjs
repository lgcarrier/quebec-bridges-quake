// Inspect the generated triangles, including the service walk and the
// reverse of each overhead sign. No renderer is needed for these checks.
import assert from 'node:assert/strict';
import { Group, Texture } from 'three';
import { roadBarriers, railSockets } from '../src/render/guardrails.js';
import { rampMouths } from '../src/render/approaches.js';
import { plSigns } from '../src/render/plSigns.js';
import { buildShoreSigns } from '../src/render/shoreSigns.js';
import { markers, shorePortals, railAxis } from '../src/render/bridgeStations.js';
import { S_MIN, S_MAX, COLS_E, cableY } from '../src/render/pl.js';
import { BARRIER_OUT, LANES_N, QB_ROAD, roadHeight } from '../src/sim/constants.js';
import { REGIONS, leftEdge } from '../src/sim/regions.js';

const eps=.0001, near=(a,b)=>Math.abs(a-b)<eps;
const texture=new Texture(),tex=new Proxy({},{get:()=>texture});
const bridges=[new Group(),new Group()];
const ink=new Proxy({},{get:()=>()=>{}});
globalThis.document={createElement:()=>({getContext:()=>ink})};
plSigns(bridges[0]);
buildShoreSigns(...bridges);
delete globalThis.document;
let sockets=0,faces=0;
for(const qb of [false,true]){
  const route=qb?'qb':'pl', group=bridges[Number(qb)];
  roadBarriers(group,tex,qb,S_MIN,S_MAX);
  const edges=qb?[.05,...COLS_E.slice(1,-1),13.74]:COLS_E;
  const outer=(edges.at(-2)+edges.at(-1))*.5, inner=(edges[0]+edges[1])*.5;
  const targets=new Set([qb?inner:-outer,outer,...(qb?[]:[-inner])].map(Math.fround));
  const railEnds=new Set(), key=(x,y,s)=>[x,y,s].map(v=>Math.round(v*1000)).join(',');
  for(const mesh of group.children){
    const {position:p,aPanel:panel,aHeight:h,normal:n}=mesh.geometry.attributes;
    assert(n.array.every(Number.isFinite));
    if(!panel)continue; // Shore portals lie beyond the last falling slab.
    assert(mesh.customDepthMaterial);
    const index=mesh.geometry.index.array;
    for(let j=0;j<index.length;j+=3){
      const first=index[j],last=index[j+2],mid=index[j+1];
      for(const k of [mid,last]){
        assert.equal(panel.getX(first),panel.getX(k));
        assert.equal(panel.getY(first),panel.getY(k));
      }
      faces++;
    }
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),s=-p.getZ(i),a=panel.getX(i)-2,col=panel.getY(i);
      assert(targets.has(col));
      assert(a%4===0 && s>=a-eps && s<=a+4+eps);
      const y0=roadHeight(route,a),y1=roadHeight(route,a+4);
      assert(near(p.getY(i)-h.getX(i),y0+(y1-y0)*(s-a)/4));
      const side=col===Math.fround(outer)?1:-1;
      if(qb || Math.abs(col)>2) {
        for(const [lo,hi] of rampMouths(qb,side))assert(s<=lo+eps || s>=hi-eps);
      }
      if(mesh.name!=='Guardrails')continue;
      if(Math.abs(x)>14)assert(Math.abs(x)<14.49);
      // The crown of each round tube must meet both sides of its socket.
      if(near(x,railAxis(qb,side)))for(const level of [1.08,1.42])
        if(near(h.getX(i),level+.057))railEnds.add(key(x,level,s));
    }
  }
  for(const side of [-1,1])for(const [s,w] of railSockets(qb,side)){
    for(const dir of [-1,1])for(const h of [1.08,1.42]){
      const end=key(railAxis(qb,side),h,s+dir*w);
      assert(railEnds.has(end),route+' rail end at '+end);
    }
    sockets++;
  }
  for(const {s} of shorePortals.filter(portal=>portal.qb===qb)){
    const mesh=group.children.find(m=>m.name.startsWith('Portique') && m.name.endsWith(s>0?'nord':'sud'));
    const p=mesh.geometry.attributes.position;
    assert.equal(mesh.position.x,qb?QB_ROAD.offset:0);
    for(const x of [qb?railAxis(true,-1):0,railAxis(qb,qb?1:Math.sign(s))]){
      const y=roadHeight(route,s)+(x===0?.81:.86);
      assert(Array.from({length:p.count},(_,i)=>i).some(i=>near(p.getX(i),x+.1675) &&
        near(Math.abs(p.getZ(i)+s),.67) && p.getY(i)<=y && p.getY(i)>y-.01));
    }
  }
}
// Compare collision limits to an actual four-metre section of every regional roadway.
for(const spec of Object.values(REGIONS)){
  const section=new Group();
  roadBarriers(section,tex,spec.narrow,0,4,spec);
  const p=section.getObjectByName('Concrete barriers').geometry.attributes.position;
  let left=-Infinity,right=Infinity;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i);
    if(x<LANES_N[1])left=Math.max(left,x);
    else right=Math.min(right,x);
  }
  assert(near(left,leftEdge(spec.id)) && near(right,BARRIER_OUT),spec.id+' concrete faces');
}
const plates=bridges[0].getObjectByName('A-73 signs').geometry.attributes.position;
assert.equal(plates.count,4*markers.length);
for(let i=0;i<plates.count;i++){
  const y=plates.getY(i),s=-plates.getZ(i);
  assert(y-roadHeight('pl',s)>4.5 && y+.36<cableY(s));
}
console.log('Guardrails and signs passed', {faces,sockets});
