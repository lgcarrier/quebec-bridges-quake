// Small parts in metres. Batch immobile pieces within a moving parent by material.
import * as THREE from 'three';
import { gpu } from './backend.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const V=(...p)=>new THREE.Vector3(...p);
export function group(parent,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  const g=new THREE.Group(); parent.add(g); g.position.set(x,y,z); g.rotation.set(rx,ry,rz); return g;
}
export function mesh(parent,material,geometry,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  const m=new THREE.Mesh(geometry,material);
  m.position.set(x,y,z); m.rotation.set(rx,ry,rz); parent.add(m); return m;
}
export function box(g,m,w,h,d,x,y,z,r=0,rx=0,ry=0,rz=0){
  const geo=r? new RoundedBoxGeometry(w,h,d,r>.008?3:1,r):new THREE.BoxGeometry(w,h,d);
  return mesh(g,m,geo,x,y,z,rx,ry,rz);
}
export function oval(g,m,x,y,z,a,b,c,rx=0,ry=0,rz=0) {
  const geo=new THREE.SphereGeometry(1,28,18).scale(a,b,c);
  return mesh(g,m,geo,x,y,z,rx,ry,rz);
}
export function tube(g,m,path,r,n=16,sides=8) {
  return mesh(g,m,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(p=>V(...p))),n,r,sides));
}
export function roundedPath(sh,w,h,r) {
  const a=w/2,b=h/2;
  sh.moveTo(-a+r,-b); sh.lineTo(a-r,-b); sh.quadraticCurveTo(a,-b,a,-b+r);
  sh.lineTo(a,b-r); sh.quadraticCurveTo(a,b,a-r,b);
  sh.lineTo(-a+r,b); sh.quadraticCurveTo(-a,b,-a,b-r);
  sh.lineTo(-a,-b+r); sh.quadraticCurveTo(-a,-b,-a+r,-b);
  return sh;
}
export function panel(g,m,w,h,r,x,y,z,rx=0,ry=0,crop) {
  const sh=roundedPath(new THREE.Shape(),w,h,r);
  const geo=new THREE.ShapeGeometry(sh,8),{uv,position:p}=geo.attributes;
  for(let i=0;i<p.count;i++){
    const u=.5+p.getX(i)/w, v=.5+p.getY(i)/h;
    uv.setXY(i,...(crop?crop(u,v):[u,v]));
  }
  return mesh(g,m,geo,x,y,z,rx,ry);
}
export function batch(root) {
  const parts=new Map();
  root.updateWorldMatrix(true,true);
  const inv=root.matrixWorld.clone().invert();
  root.traverse(o=>{
    if(!o.isMesh) return;
    const geo=o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld));
    if(o.material.userData.tile) {
      // Physical fabric density on each triangle. UVs remain attached under steering.
      const {position:p,normal:n,uv}=geo.attributes;
      const scale=1/o.material.userData.tile;
      for(let i=0;i<p.count;i+=3) {
        const ax=Math.abs(n.getX(i)), ay=Math.abs(n.getY(i)), az=Math.abs(n.getZ(i));
        for(let j=i;j<i+3;j++) uv.setXY(j, (ax>ay&&ax>az?p.getZ(j):p.getX(j))*scale,(ay>ax&&ay>az?p.getZ(j):p.getY(j))*scale);
      }
    }
    if(!parts.has(o.material)) parts.set(o.material,[]);
    parts.get(o.material).push(geo);
  });
  root.clear();
  for(const [material,geos] of parts) {
    const geo=mergeGeometries(geos);
    const item=mesh(root,material,geo); item.receiveShadow=material.isMeshStandardMaterial;
  }
}
// Single-channel sheets carry microrelief, colour variation and the pattern
// of perforations. Each material has a draw scale independent of mesh UVs.
function relief(style) {
  const n=512, data=new Uint8Array(n*n);
  let state=17;
  const noise=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  const pits=Array.from({length:128*128},()=>noise());
  // Wrapped cells produce irregular leather islands with thin crevices.
  function leather(u,v) {
    const i=u|0, j=v|0;
    let d1=8,d2=9;
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
      const k=((a&63)+64*(b&63))*2;
      const dx=a+pits[k]-u,dy=b+pits[k+1]-v;
      const d=dx*dx+dy*dy;
      if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;
    }
    return Math.min(1,(d2-d1)*7);
  }
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    let v=178+noise()*53;
    if(style==='weave') v+= 19*Math.cos((x+y)*Math.PI/2)+17*Math.cos((x-y)*Math.PI/4);
    else if(style==='vent') v=Math.hypot((x+8*(y>>4))%16-8,y%16-8)<6 ? 4 : v*.95;
    else if(style==='ash') {
      const grain=y+1.8*Math.sin(x*Math.PI/128)*Math.sin(y*Math.PI/64);
      v=163+19*Math.sin(grain*Math.PI/28)+25*Math.sin(grain*Math.PI/6)+noise()*32;
    }
    else {
      v+=40*(pits[(y>>2)*128+(x>>2)]-.55);
      v+=89*(leather(x/8,y/8)-.70);
      if(style==='grip' && Math.hypot((x+8*(y>>4))%16-8,y%16-8)<3.4) v*=.115;
    }
    data[y*n+x]=Math.max(0,Math.min(255,v));
  }
  const tex=new THREE.DataTexture(data,n,n,THREE.RedFormat);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping; tex.generateMipmaps=true;
  tex.minFilter=THREE.LinearMipmapLinearFilter; tex.magFilter=THREE.LinearFilter; tex.anisotropy=4; tex.needsUpdate=true;
  return tex;
}
export function finishes(){
  const sheets={};
  function trim(color,roughness,metalness=0,style,tile,depth=.00018){
    const Standard=gpu && style ? gpu.MeshStandardNodeMaterial : THREE.MeshStandardMaterial;
    const m=new Standard({color,roughness,metalness,envMapIntensity:.31});
    if(style) {
      m.bumpMap=sheets[style]??=relief(style); m.bumpScale=depth; m.userData.tile=tile;
      if(gpu){
        m.colorNode=gpu.materialColor.rgb.mul(gpu.texture(m.bumpMap).r.mul(1.12).add(.04));
        return m;
      }
      m.onBeforeCompile=sh=>{
        sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          diffuseColor.rgb *= 0.04 + 1.12 * texture2D(bumpMap,vBumpMapUv).r;`);
      };
      m.customProgramCacheKey=()=>'cabin-grain';
    }
    return m;
  }
  return {
    shadow:trim(0x090b10,.85), plastic:trim(0x191a1e,.35), lacquer:trim(0x101116,.18,.34),
    alloy:trim(0xadb1b3,.28,.83), darkMetal:trim(0x525559,.32,.7), copper:trim(0xc68851,.29,.69),
    black:trim(0x27262b,.51,0,'leather',.155,.00032), grip:trim(0x2b2929,.49,0,'grip',.115,.00040),
    hide:trim(0x594737,.57,0,'leather',.246,.00059), cloth:trim(0x82796d,.78,0,'weave',.182),
    wood:trim(0x623e2a,.48,.09,'ash',.188), vent:trim(0x625d56,.47,.32,'vent',.122),
    hemp:trim(0x806746,.75),
    thread:trim(0xdb9b5a,.73),
    glow:new THREE.MeshBasicMaterial({color:0x8b6440}),
    led:new THREE.MeshBasicMaterial({color:0x80c5d3}), lettering:new THREE.MeshBasicMaterial({color:0xb6bdc7}),
    warning:new THREE.MeshBasicMaterial({color:0xf45833}), paint:new THREE.MeshPhysicalMaterial({ color:0x952629, roughness:.24, metalness:.57, clearcoat:1 })
  };
}
