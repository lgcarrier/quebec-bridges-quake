import * as T from 'three';
import { CAR, TYPES, rng, surfaceY } from '../sim/sim.js';
import { quakeIntensity, roadDisp } from '../sim/constants.js';
import { trafficModel } from './coachwork.js';

// One filtered mask for the whole fleet. Tempered glass breaks into small
// cells. Remove whole grains at the impact, leaving bright, irregular seams.
let pattern;
export function fractureMap() {
  if (pattern) return pattern;
  const size=384, tiles=40, stride=tiles+2, rand=rng(16241);
  const data=new Uint8Array(size*size*2);
  const cells=Array.from({length:stride*stride},(_,i)=>{
    const x=i%stride-1+.09+.82*rand(), y=Math.floor(i/stride)-1+.09+.82*rand();
    const r=Math.hypot(x-tiles/2,y-tiles/2)*4.8/tiles;
    const angle=Math.atan2(y-tiles/2,x-tiles/2);
    const edge=r-.64-.12*Math.cos(3*angle)-.061*Math.sin(7*angle)+.13*(rand()-.5);
    return {x,y,edge,light:.21+.71*rand()};
  });
  const smooth=T.MathUtils.smoothstep;
  for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
    const x=(i+.5)*tiles/size,y=(j+.5)*tiles/size;
    const start=Math.floor(x)+Math.floor(y)*stride;
    let grain, first=9, second=9;
    for (let k=0;k<9;k++) {
      const cell=cells[start+k%3+Math.floor(k/3)*stride];
      const d=(cell.x-x)**2+(cell.y-y)**2;
      if (d<first) { second=first; first=d; grain=cell; }
      else second=Math.min(d,second);
    }
    if (grain.edge<0) continue;
    const p=(j*size+i)*2;
    data[p]=255;
    if (grain.edge>1.74) continue;
    const seam=1-smooth(second-first,.007,.154);
    const rim=(1-smooth(grain.edge,0,.32))*.41;
    const web=(1-smooth(grain.edge,.06,1.21))*(seam+.066);
    const a=Math.atan2(y-tiles/2,x-tiles/2), r=Math.hypot(x-tiles/2,y-tiles/2);
    const line=Math.abs(Math.sin(a*6+.83*Math.cos(4*a)+.09*Math.sin(1.4*r)+.021*r));
    const splits=(1-smooth(line,.006,.063))*(1-smooth(grain.edge,.3,1.5));
    data[p+1]=255*Math.min(1,grain.light*(rim+web)+splits*.58);
  }
  pattern=new T.DataTexture(data,size,size,T.RGFormat);
  pattern.magFilter=T.LinearFilter; pattern.minFilter=T.LinearMipmapLinearFilter;
  pattern.generateMipmaps=pattern.needsUpdate=true;
  return pattern;
}

// Per-vehicle render state, never fed into the solver. Keep two independent
// crush zones and the first broken pane. No state survives a route reset.
function record() {
  return { dent:new T.Vector4(0,0,0,0), fold:new T.Vector4(0,0,0,0), pane:new T.Vector4(0,0,0,0) };
}

function strike(body,dx,dz,force,dims) {
  const w=dims.wid*.5, l=dims.len*.5;
  const end=Math.abs(dz)/l>Math.abs(dx)/w;
  const x=end?T.MathUtils.clamp(dx,-w,w):Math.sign(dx)*w;
  const z=end?Math.sign(dz)*l:T.MathUtils.clamp(dz,-l,l);
  const d=body.dent, f=body.fold;
  const near=p=>p.z>0 && Math.hypot(p.x-x,p.y-z)<.63;
  if(near(d)||near(f)) {
    const p=near(d)?d:f;
    p.z=Math.min(1,Math.max(p.z,force)+Math.min(p.z,force)*.36);
  } else {
    const slot=d.z<=f.z?d:f;
    if(slot.z<force) slot.set(x,z,force,end?1:0);
  }
  return {x,z,end};
}

// Pick an actual triangle on the animated car's near glazing. This keeps the
// break on the sloped rear glass of a coupe and off the bodywork of trailers.
function breakPane(body,contact,geo,strength) {
  if (body.pane.w>0 || !geo || strength<.49) return false;
  const a=geo.attributes.position, idx=geo.index.array;
  const v=new T.Vector3(), centre=new T.Vector3();
  let best=1.76;
  for(let i=0;i<idx.length;i+=3) {
    centre.set(0,0,0);
    for(let j=0;j<3;j++) centre.add(v.fromBufferAttribute(a,idx[i+j]));
    centre.multiplyScalar(1/3);
    const d=(centre.x-contact.x)**2+(centre.z-contact.z)**2+(centre.y-1.32)**2;
    if (d<best) {
      best=d;
      body.pane.set(centre.x,centre.y,centre.z, .096+.228*strength);
    }
  }
  return body.pane.w>0;
}

function fragments(parent) {
  const count=240;
  const mesh=new T.InstancedMesh(new T.OctahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:.14,metalness:.54,envMapIntensity:1.93}),count);
  mesh.name='Tempered glass'; mesh.frustumCulled=false; mesh.count=0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  parent.add(mesh);
  const shards=[], matrix=new T.Matrix4(), position=new T.Vector3();
  const rotation=new T.Quaternion(), angles=new T.Euler(), scale=new T.Vector3();
  const color=new T.Color(), disp={};
  function burst(S,a,pane,h,contact) {
    const c=Math.cos(h),s=Math.sin(h);
    const rand=rng(Math.round(S.time*120)+4011+(a.id??-1));
    const speed=a.v??a.vx;
    const y=a.y??surfaceY(S,a.s,a.t);
    roadDisp(S.route,a.s,a.t,S.time,quakeIntensity(S.time,S.limitAt),disp);
    const originX=a.t+disp.dl+pane.x*c-pane.z*s;
    const originZ=-a.s+pane.z*c+pane.x*s;
    const xDir=contact.end?0:Math.sign(contact.x), zDir=contact.end?Math.sign(contact.z):0;
    const n=Math.ceil(25+pane.w*92);
    for(let j=0;j<n;j++) {
      const kick=1+rand()*3.2;
      const dx=xDir*kick+rand()*4-2, dz=zDir*kick+rand()*4-2-speed*.83;
      shards.push({
        time:S.time, floor:y, x:originX+rand()*.21-.105, y:y+pane.y+rand()*.124-.062, z:originZ+rand()*.18-.09,
        vx:c*dx-s*dz, vy:rand()*4.3-.61, vz:s*dx+c*dz,
        size:.008+rand()**2*.036, spin:rand()*31-15, gleam:.16+.95*rand(),
      });
    }
    if(shards.length>count) shards.splice(0,shards.length-count);
  }
  function update(now) {
    let n=0;
    for(const p of shards) {
      const t=now-p.time, y=p.y+t*(p.vy-4.905*t);
      if(t<0 || t>1.14 || y<p.floor) continue;
      shards[n]=p;
      const spin=p.spin*t, size=p.size*(1-T.MathUtils.smoothstep(t,.66,1.14));
      position.set(p.x+t*p.vx,y,p.z+t*p.vz);
      rotation.setFromEuler(angles.set(spin*1.32+p.vy,spin+p.spin,spin*.73));
      scale.set(size,size*.18,size*.67);
      mesh.setMatrixAt(n,matrix.compose(position,rotation,scale));
      mesh.setColorAt(n++,color.setRGB(.54,.84,.94).multiplyScalar(p.gleam));
    }
    shards.length=mesh.count=n;
    mesh.visible=n>0;
    if(n) mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
  }
  return { burst, update, reset(){ shards.length=0; update(0); } };
}

export function fleetDamage(parent,types) {
  const glass=fragments(parent), hero=record(), others=new Map();
  function reset() {
    others.clear(); glass.reset();
    for (const v of Object.values(hero)) v.set(0,0,0,0);
  }
  function impact(e,S) {
    if (e.kind!=='car' && e.kind!=='barrier') return;
    const strength=Math.min(1,e.amt*.022+e.k*.38);
    function hit(a,body,type,dims) {
      const h=a.dir<0?Math.PI+a.psi:a.psi;
      const ds=e.s-a.s, dt=e.t-a.t;
      let x=dt*Math.cos(h)-ds*Math.sin(h), z=-dt*Math.sin(h)-ds*Math.cos(h);
      // Barrier events mark the transverse side at the centre of mass.
      // Steering into it moves first contact towards the leading corner.
      if(e.kind==='barrier') z-=T.MathUtils.clamp(a.psi*6*Math.sign(x),-1,1)*dims.len*.4;
      const force=strength*(dims.mass>6000 ? .44 : 1);
      const contact=strike(body,x,z,force,dims);
      const geo=types[type][0].glass?.geometry;
      if(breakPane(body,contact,geo,force)) glass.burst(S,a,body.pane,h,contact);
    }
    hit(S.car,hero,'suv',CAR);
    if(e.kind==='car') {
      const a=S.ai.find(v=>v.id===e.id);
      if(!a) return;
      if(!others.has(a.id)) others.set(a.id,record());
      hit(a,others.get(a.id),trafficModel(a.type,a.id),TYPES[a.type]);
    }
  }
  function forTraffic(type,id,crashed,h) {
    if(crashed&&!others.has(id)) {
      const dims=TYPES[type], body=record();
      strike(body,Math.sign(Math.sin(h))*dims.wid*.35,-dims.len*.5,.57,dims);
      others.set(id,body);
    }
    return others.get(id);
  }
  return {hero, reset, impact, forTraffic, update:glass.update};
}
