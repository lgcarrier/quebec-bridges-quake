import * as THREE from 'three';
import { driverSleeve } from './driverSleeve.js';
import gripUrl from './grip.bin?url';
import { group, V } from './trim.js';

export const gripAngle=.29, rimRadius=.179;
const axis=V(0,0,1), tangent=V(0,1,0), arcStep=.18;
const joint=V(.018,-.050,.076), forearm=V(0,-.7,Math.sqrt(.51));

// Packed, shared grip geometry authored in tools/bake_hand.py. Five digits,
// webbing and wrist form one surface, including the folds against the rim.
export async function loadGrip() {
  const response=await fetch(gripUrl);
  if(!response.ok) throw new Error('Driver mesh '+response.status);
  const data=await response.arrayBuffer(), [n,count]=new Uint32Array(data,0,2);
  const positions=new Int16Array(data,8,n*3);
  const normal=new Int8Array(data,8+6*n,n*3);
  const pigment=new Uint8Array(data,8+9*n,n*3);
  const tags=new Uint8Array(data,8+12*n+2*count,n);
  const colors=new Float32Array(n*3), uv=new Float32Array(n*2);
  const p=Float32Array.from(positions,x=>x*1e-5), c=new THREE.Color();
  const indices=new Uint8Array(n*4), weights=new Float32Array(n*4);
  for(let i=0;i<n;i++){
    const j=i*3;
    c.setRGB(pigment[j]/255,pigment[j+1]/255,pigment[j+2]/255,THREE.SRGBColorSpace);
    c.toArray(colors,j);
    // Low three bits identify the digit, high bits the UV projection
    // shared by this panel's triangles in the undeformed glove.
    const projection=tags[i]>>3;
    uv[2*i]=p[j+(projection+1)%3]/.113;
    uv[2*i+1]=p[j+(projection+2)%3]/.113;
    // Keep wrist flexion away from the pads. Spread the bend across
    // the carpus with quadratic weights and a half-angle joint.
    const l=(p[j+1]-joint.y)*forearm.y+(p[j+2]-joint.z)*forearm.z;
    const b=THREE.MathUtils.smoothstep(l,-.032,.029);
    indices[4*i+1]=1; indices[4*i+2]=2;
    // The rim curves away from the centre of the palm. Blend the two
    // neighbouring tangent frames into the pads, fading before the wrist.
    const arc=Math.atan2(p[j+1],rimRadius+p[j]);
    const radius=Math.hypot(Math.hypot(rimRadius+p[j],p[j+1])-rimRadius,p[j+2]);
    const side=Math.min(1,Math.abs(arc)/arcStep)*(1-THREE.MathUtils.smoothstep(radius,.021,.048));
    indices[4*i+3]=arc<0 ? 3 : 4;
    weights[4*i]=(1-b)**2*(1-side); weights[4*i+1]=2*b*(1-b);
    weights[4*i+2]=b*b; weights[4*i+3]=(1-b)**2*side;
  }
  const geometry=new THREE.BufferGeometry();
  geometry.userData.digits=tags.map(tag=>tag&7);
  geometry.setAttribute('skinIndex',new THREE.BufferAttribute(indices,4));
  geometry.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
  geometry.setAttribute('position',new THREE.BufferAttribute(p,3));
  geometry.setAttribute('normal',new THREE.BufferAttribute(normal,3,true));
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(data,8+12*n,count),1));
  return geometry;
}

// Short suede nap with subtle variation in the lay of the fibres. The
// panels, welts and contact shadows are baked into the same draw call.
export function gloveMaterial() {
  const n=512, data=new Uint8Array(n*n*4);
  let seed=631;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const flecks=Float32Array.from({length:128*128},rnd);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++){
    const i=4*(y*n+x);
    const grain=175+98*(rnd()-.5)+46*(flecks[(y>>2)*128+(x>>2)]-.5);
    data[i]=data[i+1]=data[i+2]=grain;
    data[i+3]=255;
  }
  const map=new THREE.DataTexture(data,n,n);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.needsUpdate=true;
  return new THREE.MeshStandardMaterial({map,vertexColors:true,
    bumpMap:map,bumpScale:.00026,roughness:.83,envMapIntensity:.38});
}

// The glove is attached to the rim. Its cuff follows the same forearm
// bone as the coat, with a gradual bend through the carpal joint.
export function driverHand(wheel,m,s,geometry,glove){
  const anchor=group(wheel,0,0,0,0,0,s*gripAngle);
  anchor.position.set(s*rimRadius,0,0).applyQuaternion(anchor.quaternion);
  anchor.scale.x=s;
  const hand=new THREE.SkinnedMesh(geometry,glove);
  hand.name=s<0?'Left hand':'Right hand';
  const palm=new THREE.Bone(), wrist=new THREE.Bone(), arm=new THREE.Bone();
  arm.name='Forearm';
  wrist.position.copy(joint);
  arm.position.copy(joint);
  palm.add(wrist,arm);
  // Roll the grip around the local tangents of the torus. Rotating around
  // one straight axis would peel the index and little finger off the rim.
  const sides=[-arcStep,arcStep].map(a=>{
    const bone=new THREE.Bone();
    bone.position.set(rimRadius*(Math.cos(a)-1),rimRadius*Math.sin(a),0);
    hand.add(bone);
    return {bone,axis:V(-Math.sin(a),Math.cos(a),0)};
  });
  hand.add(palm);
  hand.bind(new THREE.Skeleton([palm,wrist,arm,...sides.map(side=>side.bone)]));
  hand.receiveShadow=true;
  anchor.add(hand);

  // Local -Y runs down the arm, into the turned edge of the knit.
  const frame=group(arm,0,0,0,-Math.acos(.7),.15);
  const sleeve=driverSleeve(frame,m,s);
  const direction=V();
  return (angle,cabin)=>{
    // The elbow rises and moves out as this hand pushes up the rim.
    // Aim a constant-length forearm in column space, then bring that
    // direction back into the mirrored hand's bind pose.
    const lift=angle*s;
    const roll=-.237*lift-.044*lift*lift;
    palm.rotation.y=roll;
    for(const side of sides) side.bone.quaternion.setFromAxisAngle(side.axis,roll);
    const x=.215+.19*lift+.031*lift*lift, y=-.72+.065*lift*lift;
    direction.set(x,y,Math.sqrt(1-x*x-y*y)).applyAxisAngle(axis,-gripAngle-lift)
      .applyAxisAngle(tangent,-roll);
    arm.quaternion.setFromUnitVectors(forearm,direction);
    wrist.quaternion.identity().slerp(arm.quaternion,.5);
    sleeve(cabin,lift);
  };
}
