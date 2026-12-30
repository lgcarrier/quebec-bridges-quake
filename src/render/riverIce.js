// Snow caps and wet, chipped rims give the channel ice a raised silhouette.
import * as THREE from 'three';
import { bridgeFrame, WORLD } from './frame.js';
import { waterline } from './trainModels.js';
import { gpu } from './backend.js';

function slab(rand, sides) {
  const coords = [], colors = [], indices = [];
  const inner = [], rim = [], lip = [], base = [];
  function push(x,y,z,r,g,b) {
    coords.push(x,y,z);
    colors.push(r,g,b);
    return colors.length/3-1;
  }
  const peak = push(.03,1.11,-.08,.90,.95,1);
  for (let k = 0; k < sides; k++) {
    const a = (k + .42*rand())*Math.PI*2/sides;
    const radius = .71 + .29*rand(), x = radius*Math.cos(a), z = radius*Math.sin(a);
    const y = .71+.32*rand(), tint = .74+.23*rand();
    const m = sides===6 ? .86 : .43+.29*rand();
    inner.push(push(x*m,y+.13,z*m,tint,tint*1.04,tint*1.12));
    if (sides>6) {
      rim.push(push(x*.94,y,z*.94,.72,.82,.90));
      lip.push(push(x,.34+.34*rand(),z,.33,.53,.65));
    }
    base.push(push(x*1.05,-.85,z*1.05,.066,.15,.22));
  }
  const bands = sides===6 ? [[inner,base]] : [[inner,rim],[rim,lip],[lip,base]];
  for (let i = 0; i < sides; i++) {
    const j = (i+1)%sides;
    indices.push(peak,inner[j],inner[i]);
    for(const [a,b] of bands) {
      indices.push(a[i],a[j],b[i],b[i],a[j],b[j]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function riverIce(coarse) {
  let seed = 8643;
  const rand = () => (seed = Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
  const field = bridgeFrame(WORLD.qb.c,WORLD.qb.u);
  field.name = 'Saint-Laurent / glaces à la dérive';
  const Material = gpu ? gpu.MeshStandardNodeMaterial : THREE.MeshStandardMaterial;
  const mat = new Material({vertexColors:true, roughness:.72, metalness:.025, flatShading:true});
  waterline(mat);
  const batches = [[],[],[]];
  function add(x,z,size) {
    const kind = size > 2 ? 0 : size > .8 ? 1 : 2;
    const angle = (rand()-.5)*2;
    batches[kind].push({x,z,angle, phase:rand()*6.28,size,
      w:size*(.36+.52*rand()), depth:Math.min(.65,.065+Math.sqrt(size)*(.09+.16*rand()))});
  }
  // Clusters follow the current between the piers, away from the inclined banks.
  // Leave the train's impact corridor open for the expanding bow waves.
  for (let j=0; j<34; j++) for (let i=0; i<55; i++) {
    const x = (i+rand()*.68)*19-630, z = (j+rand()*.75)*14-237;
    const lane = Math.sin(z*.074+.85*Math.sin(x*.024))+Math.sin(z*.14+x*.017)*.6;
    if (rand() > .26 + .18*lane || (coarse && rand() < .41)) continue;
    if (x > -106 && x < -38 && z > -34 && z < 94) continue;
    const r=1+rand()**1.3*6;
    add(x,z,r);
    const chipCount=coarse?2:5;
    for(let k=0;k<chipCount;k++){
      const a=rand()*Math.PI*2, reach=r*(.97+.56*rand());
      add(x+Math.cos(a)*reach,z+Math.sin(a)*reach*.83,.24+rand()**2*r*.3);
    }
  }
  // Loose brash in the foreground can be lifted by the train's wave field.
  for(let i=0;i<(coarse?36:90);i++){
    const s=rand()>.5 ? 1 : -1;
    add(-68+s*(8+rand()*24),rand()*144-33,.20+rand()**2*1.35);
  }
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const m = new THREE.Matrix4(), scale = new THREE.Vector3();
  const near = [];
  function write(mesh,i,f,height,age) {
    p.set(f.x,height,f.z);
    const roll = Math.sin(f.phase+age*.93)*.033 + height*.18;
    q.setFromEuler(e.set(roll,f.angle,roll*.42,'YXZ'));
    mesh.setMatrixAt(i,m.compose(p,q,scale.set(f.size,f.depth,f.w)));
  }
  const meshes = batches.map((items,k)=>{
    const inst = new THREE.InstancedMesh(slab(rand,[14,9,6][k]),mat,items.length);
    const color = new THREE.Color();
    for (let i=0;i<items.length;i++) {
      const f = items[i], l=.62+.48*rand();
      write(inst,i,f,0,0);
      inst.setColorAt(i,color.setRGB(l*.94,l*.98,l*1.05));
      if (f.x>-156 && f.x<32 && f.z>-85 && f.z<140) near.push({inst,i,f});
    }
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    return inst;
  });
  const drift = new THREE.Group();
  field.add(drift);
  for (const mesh of meshes) drift.add(mesh);
  let previous;
  return {field,update(t,height) {
    const offset = 1.35*t;
    drift.position.x=offset;
    if (!height && !previous) return;
    for (const {inst,i,f} of near) write(inst,i,f,height ? height(f.x+offset,f.z) : 0,height ? t : 0);
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    previous=height;
  }};
}
